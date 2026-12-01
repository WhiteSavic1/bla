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
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) {
    return { section: "FEED", subTab: null };
  }
  const section = SLUG_TO_SECTION[parts[0]] || "FEED";
  const subTab = parts[1] || null;
  return { section, subTab };
}

export function buildAppPath(
  section: ActiveSection,
  subTab?: string | null
): string {
  const base = `/${SECTION_TO_SLUG[section] || "home"}`;
  const cleanSub = (subTab || "").trim().toLowerCase();
  return cleanSub ? `${base}/${cleanSub}` : base;
}
