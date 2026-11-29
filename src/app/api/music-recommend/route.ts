import { NextRequest, NextResponse } from "next/server";

interface RecommendTrack {
  id: string;
  title: string;
  artist?: string;
  artworkUrl?: string;
  previewUrl?: string;
  url?: string;
  provider: "YOUTUBE" | "ITUNES";
}

interface DeezerTrack {
  id: number;
  title?: string;
  artist?: { id?: number; name?: string };
  album?: { cover_medium?: string; cover_small?: string };
  preview?: string;
  link?: string;
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const JUNK_WORDS_RE =
  /\b(edit|fan\s*edit|cover|slowed|reverb|sped\s*up|nightcore|karaoke|instrumental|8d|1\s*hour|saatlik|sahne|kesit|fragman|trailer|teaser|react|reaction|tiktok|shorts)\b/i;

function normalize(s?: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\((official|lyrics?|audio|video|hd|4k|visualizer|prod\.?[^)]*)\)/gi, "")
    .replace(/\[(official|lyrics?|audio|video|hd|4k|visualizer|prod\.?[^\]]*)\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isSameSongOrJunk(
  candTitle: string,
  curTitle: string
): boolean {
  if (!candTitle) return true;
  if (JUNK_WORDS_RE.test(candTitle)) return true;
  const ct = normalize(candTitle);
  const qt = normalize(curTitle);
  if (!ct || !qt) return false;
  if (ct === qt) return true;
  // Aynı şarkının farklı yüklemelerini / remixlerini / "(YGA)" versiyonlarını ele
  if (qt.length >= 4 && (ct.includes(qt) || qt.includes(ct))) return true;
  const qWords = qt.split(" ").filter((w) => w.length >= 3);
  if (qWords.length > 0 && qWords.every((w) => ct.includes(w))) return true;
  return false;
}

async function getYouTubeMixRecommendations(
  videoId: string
): Promise<RecommendTrack[]> {
  try {
    const url = `https://www.youtube.com/watch?v=${encodeURIComponent(
      videoId
    )}&list=RD${encodeURIComponent(videoId)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
      },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const html = await res.text();
    const marker = "var ytInitialData = ";
    const startIdx = html.indexOf(marker);
    if (startIdx === -1) return [];
    const jsonStart = startIdx + marker.length;
    const endIdx = html.indexOf(";</script>", jsonStart);
    if (endIdx === -1) return [];
    const data = JSON.parse(html.slice(jsonStart, endIdx)) as Record<
      string,
      unknown
    >;

    const items: RecommendTrack[] = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const el of node) walk(el);
        return;
      }
      const obj = node as Record<string, unknown>;
      const pv = obj.playlistPanelVideoRenderer as
        | {
            videoId?: string;
            title?: { simpleText?: string; runs?: { text?: string }[] };
            shortBylineText?: { runs?: { text?: string }[] };
            thumbnail?: { thumbnails?: { url?: string }[] };
          }
        | undefined;
      if (pv?.videoId && pv.videoId !== videoId) {
        const rawTitle =
          pv.title?.simpleText ||
          pv.title?.runs?.map((r) => r.text || "").join("") ||
          "";
        const artist =
          pv.shortBylineText?.runs?.map((r) => r.text || "").join("") || "";
        const thumbs = pv.thumbnail?.thumbnails || [];
        const artworkUrl =
          thumbs[thumbs.length - 1]?.url ||
          `https://i.ytimg.com/vi/${pv.videoId}/hqdefault.jpg`;
        const title = cleanTitle(rawTitle);
        if (title && !JUNK_WORDS_RE.test(rawTitle)) {
          items.push({
            id: `yt_${pv.videoId}`,
            title,
            artist: artist.replace(/\s*-\s*Topic$/i, "").trim() || undefined,
            artworkUrl,
            url: `https://www.youtube.com/watch?v=${pv.videoId}`,
            provider: "YOUTUBE",
          });
        }
      }
      for (const val of Object.values(obj)) {
        if (val && typeof val === "object") walk(val);
      }
    };
    walk(data);
    return items;
  } catch {
    return [];
  }
}

async function getDeezerRadioRecommendations(
  title: string,
  artist: string
): Promise<RecommendTrack[]> {
  try {
    const cleanT = cleanTitle(title);
    const cleanA = artist.trim();
    let artistId: number | undefined;

    if (cleanA) {
      const aRes = await fetch(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanA)}&limit=5`,
        { cache: "no-store" }
      );
      if (aRes.ok) {
        const aData = (await aRes.json()) as {
          data?: { id?: number; name?: string }[];
        };
        const aNorm = normalize(cleanA);
        const exact = (aData.data || []).find((a) => {
          const n = normalize(a.name);
          return n === aNorm || n.includes(aNorm) || aNorm.includes(n);
        });
        artistId = exact?.id;
      }
    }

    if (!artistId && cleanT) {
      const q = cleanA ? `${cleanA} ${cleanT}` : cleanT;
      const searchRes = await fetch(
        `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=8`,
        { cache: "no-store" }
      );
      if (searchRes.ok) {
        const searchData = (await searchRes.json()) as { data?: DeezerTrack[] };
        const tNorm = normalize(cleanT);
        const aNorm = normalize(cleanA);
        const match = (searchData.data || []).find((tr) => {
          const trT = normalize(tr.title);
          const trA = normalize(tr.artist?.name);
          const titleOk = tNorm && (trT.includes(tNorm) || tNorm.includes(trT));
          const artistOk = !aNorm || (trA && (trA.includes(aNorm) || aNorm.includes(trA)));
          return titleOk && artistOk;
        });
        artistId = match?.artist?.id;
      }
    }

    if (!artistId) return [];

    const [radioRes, relatedRes] = await Promise.all([
      fetch(`https://api.deezer.com/artist/${artistId}/radio?limit=25`, {
        cache: "no-store",
      }).catch(() => null),
      fetch(`https://api.deezer.com/artist/${artistId}/related?limit=8`, {
        cache: "no-store",
      }).catch(() => null),
    ]);

    const pool: DeezerTrack[] = [];
    if (radioRes?.ok) {
      const rData = (await radioRes.json()) as { data?: DeezerTrack[] };
      if (Array.isArray(rData.data)) pool.push(...rData.data);
    }

    if (relatedRes?.ok) {
      const relData = (await relatedRes.json()) as {
        data?: { id?: number; name?: string }[];
      };
      const relIds = (relData.data || [])
        .map((a) => a.id)
        .filter((id): id is number => Boolean(id))
        .slice(0, 6);
      const topList = await Promise.all(
        relIds.map((id) =>
          fetch(`https://api.deezer.com/artist/${id}/top?limit=2`, {
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        )
      );
      for (const td of topList) {
        const arr = (td as { data?: DeezerTrack[] } | null)?.data;
        if (Array.isArray(arr)) pool.push(...arr);
      }
    }

    return pool
      .filter((r) => r.title && !JUNK_WORDS_RE.test(r.title))
      .map((r) => ({
        id: `deezer_${r.id}`,
        title: r.title!,
        artist: r.artist?.name,
        artworkUrl: r.album?.cover_medium || r.album?.cover_small,
        previewUrl: r.preview,
        url: r.link,
        provider: "ITUNES" as const,
      }));
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const title = req.nextUrl.searchParams.get("title")?.trim() || "";
  const artist = req.nextUrl.searchParams.get("artist")?.trim() || "";
  let videoId = req.nextUrl.searchParams.get("videoId")?.trim() || "";

  if (!videoId && title) {
    try {
      const q = `${artist} ${cleanTitle(title)} official audio`.trim();
      const ytRes = await fetch(
        `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
        {
          headers: { "User-Agent": UA, "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" },
          cache: "no-store",
        }
      );
      if (ytRes.ok) {
        const html = await ytRes.text();
        const m = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
        if (m?.[1]) videoId = m[1];
      }
    } catch {
      // ignore
    }
  }

  const [ytMix, deezerRadio] = await Promise.all([
    videoId ? getYouTubeMixRecommendations(videoId) : Promise.resolve([]),
    getDeezerRadioRecommendations(title, artist),
  ]);

  const combined = [...ytMix, ...deezerRadio];
  const curArtistNorm = normalize(artist);
  const seen = new Set<string>();
  const artistCounts = new Map<string, number>();
  const diverse: RecommendTrack[] = [];
  const sameArtistBackup: RecommendTrack[] = [];

  for (const t of combined) {
    if (isSameSongOrJunk(t.title, title)) continue;
    const tNorm = normalize(t.title);
    const aNorm = normalize(t.artist);
    const key = `${tNorm}|${aNorm}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (curArtistNorm && (aNorm === curArtistNorm || aNorm.includes(curArtistNorm))) {
      sameArtistBackup.push(t);
      continue;
    }
    const cnt = artistCounts.get(aNorm) || 0;
    if (aNorm && cnt >= 1) continue;
    if (aNorm) artistCounts.set(aNorm, cnt + 1);
    diverse.push(t);
    if (diverse.length >= 12) break;
  }

  const results =
    diverse.length >= 8
      ? diverse.slice(0, 10)
      : [...diverse, ...sameArtistBackup.slice(0, 2)].slice(0, 10);

  return NextResponse.json({ results });
}
