import { ActiveSection } from "@/types/persona";

const SECTION_TO_SLUG: Record<ActiveSection, string> = {
  FEED: "home",
  CHAT: "chat",
  COMMUNITIES: "communities",
  QUESTS: "quests",
  PLAYLISTS: "playlists",
  FRIENDS: "friends",
  DISCOVER: "discover",
  PROFILE: "profile",
  JOURNAL: "journal",
  THOUGHTS: "thoughts",
  READING_LIST: "reading-list",
  SETTINGS: "settings",
  ADMIN: "admin",
};

const SLUG_TO_SECTION: Record<string, ActiveSection> = Object.fromEntries(
  Object.entries(SECTION_TO_SLUG).map(([k, v]) => [v, k as ActiveSection])
) as Record<string, ActiveSection>;

export function parseAppPath(pathname: string): {
  section: ActiveSection;
  subTab: string | null;
} {
  const parts = pathname
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return { section: "FEED", subTab: null };
  }
  const section = SLUG_TO_SECTION[parts[0].toLowerCase()] || "FEED";
  if (
    parts.length >= 3 &&
    ["room", "join", "post"].includes(parts[1].toLowerCase())
  ) {
    return { section, subTab: `${parts[1].toLowerCase()}/${parts[2]}` };
  }
  const subTab = parts[1] ? parts[1].toLowerCase() : null;
  return { section, subTab };
}

export function buildAppPath(
  section: ActiveSection,
  subTab?: string | null
): string {
  const base = `/${SECTION_TO_SLUG[section] || "home"}`;
  const rawSub = (subTab || "").trim();
  const cleanSub =
    rawSub.startsWith("room/") ||
    rawSub.startsWith("join/") ||
    rawSub.startsWith("post/")
      ? rawSub
      : rawSub.toLowerCase();
  return cleanSub ? `${base}/${cleanSub}` : base;
}
