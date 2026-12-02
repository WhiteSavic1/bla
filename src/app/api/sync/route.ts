import { NextResponse } from "next/server";
import {
  isRedisConfigured,
  kvGetJson,
  kvSetJson,
  mergeById,
  SHARED_KEYS,
} from "@/lib/kvStore";
import { emitRealtimeEvent } from "@/lib/realtimeBus";
import { checkRateLimit, rateLimitResponse } from "@/lib/security";

type AnyItem = { id?: string; [k: string]: unknown };

function getCanonicalConvId(c: AnyItem): string {
  if (c?.isGroup) return String(c?.id || "");
  const members = Array.isArray(c?.memberIds)
    ? (c.memberIds as string[]).filter(Boolean)
    : [];
  const pair =
    members.length === 2
      ? members
      : c?.initiatorId && c?.peerId && c.initiatorId !== c.peerId
      ? [String(c.initiatorId), String(c.peerId)]
      : [];
  if (pair.length === 2) {
    return `dm_${[pair[0], pair[1]].sort().join("__")}`;
  }
  return String(c?.id || "");
}

function mergeConversations(
  existing: AnyItem[],
  incoming: AnyItem[],
  deletedSet: Set<string>
): AnyItem[] {
  const map = new Map<string, AnyItem>();
  const upsert = (c: AnyItem) => {
    if (!c?.id || deletedSet.has(c.id)) return;
    const key = getCanonicalConvId(c);
    if (!key || deletedSet.has(key)) return;
    const prev = map.get(key);
    if (!prev) {
      const msgs = Array.isArray(c.messages)
        ? (c.messages as AnyItem[]).filter((m) => m?.id && !deletedSet.has(m.id))
        : [];
      map.set(key, { ...c, id: key, messages: msgs });
    } else {
      const prevMsgs = Array.isArray(prev.messages)
        ? (prev.messages as AnyItem[])
        : [];
      const incMsgs = Array.isArray(c.messages)
        ? (c.messages as AnyItem[])
        : [];
      const msgMap = new Map<string, AnyItem>();
      for (const m of prevMsgs) {
        if (m?.id && !deletedSet.has(m.id)) msgMap.set(m.id, m);
      }
      for (const m of incMsgs) {
        if (!m?.id || deletedSet.has(m.id)) continue;
        const pm = msgMap.get(m.id);
        msgMap.set(m.id, pm ? { ...pm, ...m } : m);
      }
      const mergedMsgs = Array.from(msgMap.values());
      map.set(key, {
        ...prev,
        ...c,
        id: key,
        status:
          prev.status === "ACTIVE" || c.status === "ACTIVE"
            ? "ACTIVE"
            : c.status || prev.status,
        pinnedMessage:
          c.pinnedMessage !== undefined ? c.pinnedMessage : prev.pinnedMessage,
        lastReadMsgIdByUser: {
          ...((prev.lastReadMsgIdByUser as Record<string, string>) || {}),
          ...((c.lastReadMsgIdByUser as Record<string, string>) || {}),
        },
        messages: mergedMsgs,
      });
    }
  };
  for (const c of existing) upsert(c);
  for (const c of incoming) upsert(c);
  return Array.from(map.values());
}

function mergePosts(
  existing: AnyItem[],
  incoming: AnyItem[],
  deletedSet: Set<string>
): AnyItem[] {
  const map = new Map<string, AnyItem>();
  for (const p of existing) {
    if (p?.id && !deletedSet.has(p.id)) map.set(p.id, p);
  }
  for (const p of incoming) {
    if (!p?.id || deletedSet.has(p.id)) continue;
    const prev = map.get(p.id);
    if (!prev) {
      map.set(p.id, p);
    } else {
      const prevComments = Array.isArray(prev.comments)
        ? (prev.comments as AnyItem[])
        : [];
      const incComments = Array.isArray(p.comments)
        ? (p.comments as AnyItem[])
        : [];
      const mergedComments = mergeById(prevComments, incComments)
        .filter((c) => c?.id && !deletedSet.has(c.id))
        .map((c) => {
          const ic = incComments.find((x) => x?.id === c.id);
          return ic ? { ...c, ...ic } : c;
        });
      const prevHighlights = Array.isArray(prev.highlights)
        ? (prev.highlights as AnyItem[])
        : [];
      const incHighlights = Array.isArray(p.highlights)
        ? (p.highlights as AnyItem[])
        : [];
      const mergedHighlights = mergeById(prevHighlights, incHighlights).filter(
        (h) => h?.id && !deletedSet.has(h.id)
      );
      const prevRepostedBy = Array.isArray(prev.repostedBy)
        ? (prev.repostedBy as string[])
        : [];
      const incRepostedBy = Array.isArray(p.repostedBy)
        ? (p.repostedBy as string[])
        : [];
      const cleanedRepostedBy = Array.from(
        new Set([...prevRepostedBy, ...incRepostedBy])
      ).filter((uid) => !deletedSet.has(`unrepost:${p.id}:${uid}`));
      map.set(p.id, {
        ...prev,
        ...p,
        comments: mergedComments,
        highlights: mergedHighlights,
        repostedBy: cleanedRepostedBy,
      });
    }
  }
  return Array.from(map.values());
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "sync", 150);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  if (!isRedisConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Redis yapılandırılmamış." },
      { status: 503 }
    );
  }

  try {
    const rawBody = await req.text();
    if (rawBody.length > 3 * 1024 * 1024) {
      return NextResponse.json(
        { ok: false, error: "Veri boyutu sınırı aşıldı." },
        { status: 413 }
      );
    }
    const body = JSON.parse(rawBody) as Record<string, unknown>;
    const updatedKeys: string[] = [];
    const existingDeleted =
      (await kvGetJson<string[]>("shared:deletedIds")) ?? [];
    const incomingDeleted = Array.isArray(body.deletedIds)
      ? (body.deletedIds as string[])
      : [];
    const deletedList = Array.from(
      new Set([...existingDeleted, ...incomingDeleted])
    ).slice(-500);
    if (incomingDeleted.length > 0) {
      await kvSetJson("shared:deletedIds", deletedList);
    }
    const deletedSet = new Set(deletedList);

    await Promise.all(
      SHARED_KEYS.map(async (key) => {
        if (body[key] === undefined) return;
        const incoming = body[key];

        if (key === "conversations" && Array.isArray(incoming)) {
          const existing =
            (await kvGetJson<AnyItem[]>(`shared:${key}`)) ?? [];
          const merged = mergeConversations(
            existing,
            incoming as AnyItem[],
            deletedSet
          );
          await kvSetJson(`shared:${key}`, merged);
          return;
        }

        if (key === "posts" && Array.isArray(incoming)) {
          const existing =
            (await kvGetJson<AnyItem[]>(`shared:${key}`)) ?? [];
          const merged = mergePosts(
            existing,
            incoming as AnyItem[],
            deletedSet
          );
          await kvSetJson(`shared:${key}`, merged);
          return;
        }

        if (key === "communityRooms" && Array.isArray(incoming)) {
          const existing =
            (await kvGetJson<AnyItem[]>(`shared:${key}`)) ?? [];
          const map = new Map<string, AnyItem>();
          for (const r of existing) {
            if (r?.id && !deletedSet.has(r.id)) map.set(r.id, r);
          }
          for (const r of incoming as AnyItem[]) {
            if (!r?.id || deletedSet.has(r.id)) continue;
            const prev = map.get(r.id);
            if (!prev) {
              map.set(r.id, r);
            } else {
              const pMsgs = Array.isArray(prev.messages) ? (prev.messages as AnyItem[]) : [];
              const iMsgs = Array.isArray(r.messages) ? (r.messages as AnyItem[]) : [];
              const mergedMsgs = mergeById(pMsgs, iMsgs).filter(
                (m) => !m?.id || !deletedSet.has(m.id)
              );
              map.set(r.id, { ...prev, ...r, messages: mergedMsgs });
            }
          }
          await kvSetJson(`shared:${key}`, Array.from(map.values()));
          return;
        }

        if (key === "xpByUser" && incoming && typeof incoming === "object" && !Array.isArray(incoming)) {
          const existing =
            (await kvGetJson<Record<string, number>>(`shared:${key}`)) ?? {};
          const merged: Record<string, number> = { ...existing };
          for (const [uid, val] of Object.entries(incoming as Record<string, number>)) {
            if (typeof val === "number") {
              merged[uid] = Math.max(merged[uid] || 0, val);
            }
          }
          await kvSetJson(`shared:${key}`, merged);
          return;
        }

        if (
          (key === "registeredProfiles" ||
            key === "playlists" ||
            key === "friendRequests" ||
            key === "reports" ||
            key === "supportTickets" ||
            key === "adminRequests") &&
          Array.isArray(incoming)
        ) {
          const existing =
            (await kvGetJson<AnyItem[]>(`shared:${key}`)) ?? [];
          if (key === "registeredProfiles") {
            const removedProfiles = existing.filter(
              (x) => x?.id && deletedSet.has(x.id)
            );
            await Promise.all(
              removedProfiles.map((p) => {
                const em =
                  typeof p.email === "string" ? p.email.trim().toLowerCase() : "";
                return em ? kvSetJson(`accounts:${em}`, null) : Promise.resolve();
              })
            );
          }
          let merged = mergeById(existing, incoming as AnyItem[]).filter(
            (x) => !x?.id || !deletedSet.has(x.id)
          );
          if (key === "friendRequests") {
            const existingMap = new Map(
              existing.filter((x) => x?.id).map((x) => [x.id as string, x])
            );
            merged = merged.map((item) => {
              const prev = item?.id ? existingMap.get(item.id) : undefined;
              if (prev?.status === "ACCEPTED" && item.status === "PENDING") {
                return { ...item, status: "ACCEPTED" };
              }
              return item;
            });
          }
          await kvSetJson(`shared:${key}`, merged);
          return;
        }

        if (key === "xpByUser" && incoming && typeof incoming === "object" && !Array.isArray(incoming)) {
          const existing =
            (await kvGetJson<Record<string, number>>(`shared:${key}`)) ?? {};
          const merged: Record<string, number> = { ...existing };
          for (const [uid, val] of Object.entries(incoming as Record<string, unknown>)) {
            if (typeof val === "number" && Number.isFinite(val)) {
              merged[uid] = Math.max(merged[uid] || 0, val);
            }
          }
          await kvSetJson(`shared:${key}`, merged);
          return;
        }

        if (key === "communityRooms" && Array.isArray(incoming)) {
          const existing =
            (await kvGetJson<AnyItem[]>(`shared:${key}`)) ?? [];
          const map = new Map<string, AnyItem>();
          for (const r of existing) {
            if (r?.id && !deletedSet.has(r.id)) map.set(r.id, r);
          }
          for (const r of incoming as AnyItem[]) {
            if (!r?.id || deletedSet.has(r.id)) continue;
            const prev = map.get(r.id);
            if (!prev) {
              const msgs = Array.isArray(r.messages)
                ? (r.messages as AnyItem[]).filter((m) => m?.id && !deletedSet.has(m.id))
                : [];
              map.set(r.id, { ...r, messages: msgs });
            } else {
              const prevMsgs = Array.isArray(prev.messages) ? (prev.messages as AnyItem[]) : [];
              const incMsgs = Array.isArray(r.messages) ? (r.messages as AnyItem[]) : [];
              const mergedMsgs = mergeById(prevMsgs, incMsgs).filter(
                (m) => m?.id && !deletedSet.has(m.id)
              );
              map.set(r.id, {
                ...prev,
                ...r,
                messages: mergedMsgs,
              });
            }
          }
          await kvSetJson(`shared:${key}`, Array.from(map.values()));
          return;
        }

        await kvSetJson(`shared:${key}`, incoming);
      })
    );
    SHARED_KEYS.forEach((k) => {
      if (body[k] !== undefined) updatedKeys.push(k);
    });
    if (updatedKeys.length > 0) {
      emitRealtimeEvent({ type: "sync", keys: updatedKeys, ts: Date.now() });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Geçersiz JSON veya sunucu hatası" },
      { status: 400 }
    );
  }
}
