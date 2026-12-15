/** Persistent "Recent Searches" kept on this device; newest first, no duplicates. */
export const SEARCH_HISTORY_KEY = "vyzun-recent-searches";
export const SEARCH_HISTORY_MAX = 20;

/** A finished search (Enter) or a tapped person, saved with their photo. */
export type RecentSearch = { label: string; username?: string; avatar?: string | null };

/** Only whole searches count: single keystrokes like "U" are never saved. */
export function isSavableTerm(term: string) {
  return term.trim().replace(/^[@#]/, "").length >= 2;
}

const keyOf = (e: RecentSearch) => (e.username ? `@${e.username}` : e.label).toLowerCase();

export function addSearch(list: RecentSearch[], entry: RecentSearch): RecentSearch[] {
  const label = entry.label.trim().slice(0, 40);
  if (!entry.username && !isSavableTerm(label)) return list;
  const next = { ...entry, label };
  return [next, ...list.filter(x => keyOf(x) !== keyOf(next))].slice(0, SEARCH_HISTORY_MAX);
}

export function readSearches(storage: Pick<Storage, "getItem"> | undefined): RecentSearch[] {
  try {
    const raw = storage?.getItem(SEARCH_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((x): RecentSearch[] => {
      if (typeof x === "string") return isSavableTerm(x) ? [{ label: x }] : [];
      if (x && typeof x === "object" && typeof (x as RecentSearch).label === "string") {
        const e = x as RecentSearch;
        if (!e.username && !isSavableTerm(e.label)) return [];
        return [{ label: e.label, ...(typeof e.username === "string" ? { username: e.username } : {}), ...(typeof e.avatar === "string" ? { avatar: e.avatar } : {}) }];
      }
      return [];
    }).slice(0, SEARCH_HISTORY_MAX);
  } catch { return []; }
}

export function writeSearches(storage: Pick<Storage, "setItem"> | undefined, list: RecentSearch[]) {
  try { storage?.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}
