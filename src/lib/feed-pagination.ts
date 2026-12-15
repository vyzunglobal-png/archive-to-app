export const FEED_PAGE_SIZE = 10;
export const FEED_PREFETCH_ITEM = 7;
export type FeedCursor = { created_at: string; id: string };

/** Stable keyset boundary; timestamps and UUIDs are validated before filter interpolation. */
export function cursorFilter(cursor: FeedCursor): string {
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.created_at) || !/^[a-f0-9-]{36}$/i.test(cursor.id)) {
    throw new Error("Invalid feed cursor");
  }
  return `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`;
}

export function nextFeedCursor(rows: FeedCursor[]): FeedCursor | undefined {
  const last = rows.at(-1);
  return rows.length === FEED_PAGE_SIZE && last ? { created_at: last.created_at, id: last.id } : undefined;
}

export function shouldPrefetchFeed(index: number, loaded: number): boolean {
  return loaded > 0 && index >= loaded - FEED_PAGE_SIZE + FEED_PREFETCH_ITEM - 1;
}

export function videoWindow(index: number, activeIndex: number): "play" | "preload" | "prev" | "poster" {
  if (index === activeIndex) return "play";
  if (index === activeIndex + 1) return "preload";
  if (index === activeIndex - 1) return "prev";
  return "poster";
}