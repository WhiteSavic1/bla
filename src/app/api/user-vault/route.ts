import { NextResponse } from "next/server";
import { isRedisConfigured, kvGetJson, kvSetJson, mergeById } from "@/lib/kvStore";

interface UserVaultData {
  privateNotes?: Array<{ id?: string; [k: string]: unknown }>;
  deletedNoteIds?: string[];
  savedPostIds?: string[];
  friendIds?: string[];
  closeFriendIds?: string[];
  pinnedConvIds?: string[];
  mutedConvIds?: string[];
  journalLock?: unknown;
  updatedAt?: number;
}

export async function GET(req: Request) {
  if (!isRedisConfigured()) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  const { searchParams } = new URL(req.url);
  const email = searchParams.get("email")?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ ok: false, error: "email gerekli" }, { status: 400 });
  }
  try {
    const vault = (await kvGetJson<UserVaultData>(`vault:${email}`)) ?? null;
    return NextResponse.json(
      { ok: true, vault },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!isRedisConfigured()) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  try {
    const body = (await req.json()) as { email?: string; vault?: UserVaultData };
    const email = body.email?.trim().toLowerCase();
    if (!email || !body.vault) {
      return NextResponse.json({ ok: false, error: "Geçersiz istek" }, { status: 400 });
    }
    const existing = (await kvGetJson<UserVaultData>(`vault:${email}`)) ?? {};
    const deletedSet = new Set([
      ...(existing.deletedNoteIds || []),
      ...(body.vault.deletedNoteIds || []),
    ]);
    const mergedNotes = mergeById(
      existing.privateNotes || [],
      body.vault.privateNotes || []
    ).filter((n) => !n?.id || !deletedSet.has(n.id));

    const next: UserVaultData = {
      ...existing,
      ...body.vault,
      privateNotes: mergedNotes,
      deletedNoteIds: Array.from(deletedSet).slice(-300),
      savedPostIds: body.vault.savedPostIds ?? existing.savedPostIds ?? [],
      friendIds: Array.from(
        new Set([...(existing.friendIds || []), ...(body.vault.friendIds || [])])
      ),
      closeFriendIds: body.vault.closeFriendIds ?? existing.closeFriendIds ?? [],
      pinnedConvIds: body.vault.pinnedConvIds ?? existing.pinnedConvIds ?? [],
      mutedConvIds: body.vault.mutedConvIds ?? existing.mutedConvIds ?? [],
      journalLock: body.vault.journalLock ?? existing.journalLock,
      updatedAt: Date.now(),
    };
    await kvSetJson(`vault:${email}`, next);
    return NextResponse.json({ ok: true, vault: next });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
