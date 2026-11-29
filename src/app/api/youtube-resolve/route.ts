import { NextRequest, NextResponse } from "next/server";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

async function resolveViaYouTubeScrape(q: string): Promise<string[]> {
  try {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${q} audio`
    )}`;
    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": UA,
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = Array.from(
      html.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)
    ).map((m) => m[1]);
    return Array.from(new Set(matches)).slice(0, 6);
  } catch {
    return [];
  }
}

async function resolveViaPiped(q: string): Promise<string[]> {
  const hosts = [
    "https://pipedapi.kavin.rocks",
    "https://pipedapi.adminforge.de",
  ];
  for (const host of hosts) {
    try {
      const res = await fetch(
        `${host}/search?q=${encodeURIComponent(q)}&filter=music_songs`,
        { cache: "no-store", signal: AbortSignal.timeout(2500) }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        items?: { url?: string }[];
      };
      const ids = (data.items || [])
        .map((it) => {
          const m = String(it.url || "").match(/v=([a-zA-Z0-9_-]{11})/);
          return m?.[1] || null;
        })
        .filter((id): id is string => Boolean(id));
      if (ids.length > 0) return Array.from(new Set(ids)).slice(0, 6);
    } catch {
      // try next
    }
  }
  return [];
}

async function resolveViaInvidious(q: string): Promise<string[]> {
  const hosts = ["https://inv.nadeko.net", "https://iv.datura.network"];
  for (const host of hosts) {
    try {
      const res = await fetch(
        `${host}/api/v1/search?q=${encodeURIComponent(q)}&type=video`,
        { cache: "no-store", signal: AbortSignal.timeout(2500) }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { videoId?: string }[];
      if (!Array.isArray(data)) continue;
      const ids = data
        .map((it) => it.videoId)
        .filter((id): id is string => Boolean(id && /^[a-zA-Z0-9_-]{11}$/.test(id)));
      if (ids.length > 0) return Array.from(new Set(ids)).slice(0, 6);
    } catch {
      // try next
    }
  }
  return [];
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ videoId: null, videoIds: [] });
  }

  let videoIds = await resolveViaYouTubeScrape(q);
  if (videoIds.length === 0) {
    videoIds = await resolveViaPiped(q);
  }
  if (videoIds.length === 0) {
    videoIds = await resolveViaInvidious(q);
  }

  const videoId = videoIds[0] || null;
  return NextResponse.json({
    videoId,
    videoIds,
    youtubeUrl: videoId ? `https://www.youtube.com/watch?v=${videoId}` : null,
  });
}
