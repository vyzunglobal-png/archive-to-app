import { describe, expect, it } from "vitest";
import { cursorFilter, FEED_PAGE_SIZE, nextFeedCursor, shouldPrefetchFeed, videoWindow } from "@/lib/feed-pagination";

const rows = Array.from({ length: 10 }, (_, i) => ({ id: `00000000-0000-0000-0000-${String(10 - i).padStart(12, "0")}`, created_at: "2026-12-02T12:00:00+00:00" }));
describe("production feed rules", () => {
  it("loads exactly ten items and terminates a short page", () => {
    expect(FEED_PAGE_SIZE).toBe(10);
    expect(nextFeedCursor(rows)).toEqual(rows[9]);
    expect(nextFeedCursor(rows.slice(0, 9))).toBeUndefined();
  });
  it("prefetches at item seven, not six, of each ten-item batch", () => {
    expect(shouldPrefetchFeed(5, 10)).toBe(false);
    expect(shouldPrefetchFeed(6, 10)).toBe(true);
    expect(shouldPrefetchFeed(15, 20)).toBe(false);
    expect(shouldPrefetchFeed(16, 20)).toBe(true);
  });
  it("keeps only the previous, current and next video mounted", () => {
    const window = Array.from({ length: 100 }, (_, i) => videoWindow(i, 50));
    expect(window.filter(v => v !== "poster")).toHaveLength(3);
    expect(window[50]).toBe("play");
    expect(window[49]).toBe("prev");
    expect(window[51]).toBe("preload");
  });
  it("uses the UUID tie-breaker so concurrent timestamps cannot skip rows", () => {
    const cursor = nextFeedCursor(rows);
    if (!cursor) throw new Error("Missing cursor");
    expect(cursorFilter(cursor)).toBe(`created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`);
    expect(() => cursorFilter({ ...cursor, id: "invalid),id.gt.0" })).toThrow();
  });
});