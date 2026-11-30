import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { isRedisConfigured, kvGetJson, kvSetJson } from "@/lib/kvStore";
import { emitRealtimeEvent } from "@/lib/realtimeBus";
import { checkRateLimit, rateLimitResponse } from "@/lib/security";

export async function GET(req: Request) {
  if (!isRedisConfigured()) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const convId = searchParams.get("convId");
    const clientVersion = searchParams.get("v") || "";
    const key = convId ? `room:${convId}` : "shared:listeningRoom";
    const room = await kvGetJson(key);
    const serverNow = Date.now();
    if (room) {
      const v = createHash("sha1")
        .update(JSON.stringify(room))
        .digest("hex")
        .slice(0, 12);
      if (clientVersion && clientVersion === v) {
        return NextResponse.json(
          { ok: true, unchanged: true, serverNow, v },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json(
        { ok: true, serverNow, v, listeningRoom: room },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(
      {
        ok: true,
        serverNow,
        listeningRoom: null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "room", 150);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  if (!isRedisConfigured()) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  try {
    const body = await req.json();
    const serverNow = Date.now();
    if (
      body &&
      (body.action === "join" || body.action === "leave") &&
      body.userId
    ) {
      const convId = body.convId || body.listeningRoom?.roomConvId;
      const key = convId ? `room:${convId}` : "shared:listeningRoom";
      const existing = (await kvGetJson(key)) as Record<string, unknown> | null;
      const base = existing || body.listeningRoom || {};
      const prevParticipants = Array.isArray(base.participantIds)
        ? (base.participantIds as string[])
        : [];
      const nextParticipants =
        body.action === "join"
          ? Array.from(new Set([...prevParticipants, String(body.userId)]))
          : prevParticipants.filter((id) => id !== String(body.userId));
      const updated = {
        ...base,
        isOpen: true,
        conversationId: convId || base.conversationId,
        participantIds: nextParticipants,
      };
      await kvSetJson(key, updated);
      emitRealtimeEvent({
        type: "room",
        convId: String(convId || ""),
        ts: serverNow,
      });
      return NextResponse.json({
        ok: true,
        serverNow,
        listeningRoom: updated,
      });
    }
    if (body && body.listeningRoom && typeof body.listeningRoom === "object") {
      const convId = body.convId || body.listeningRoom.roomConvId;
      const key = convId ? `room:${convId}` : "shared:listeningRoom";
      const existing = (await kvGetJson(key)) as Record<string, unknown> | null;
      const existingParticipants = Array.isArray(existing?.participantIds)
        ? (existing!.participantIds as string[])
        : [];
      const incomingParticipants = Array.isArray(body.listeningRoom.participantIds)
        ? (body.listeningRoom.participantIds as string[])
        : [];
      const mergedParticipants =
        existingParticipants.length > incomingParticipants.length
          ? existingParticipants
          : incomingParticipants;
      const mergedRoom = {
        ...body.listeningRoom,
        participantIds: mergedParticipants,
      };
      const stamped = body.stampPosition
        ? { ...mergedRoom, positionUpdatedAt: serverNow }
        : mergedRoom;
      await kvSetJson(key, stamped);
      emitRealtimeEvent({
        type: "room",
        convId: String(convId || ""),
        ts: serverNow,
      });
      return NextResponse.json({
        ok: true,
        serverNow,
        listeningRoom: stamped,
      });
    }
    return NextResponse.json({ ok: true, serverNow });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
