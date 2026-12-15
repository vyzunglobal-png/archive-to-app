import { describe, expect, it } from "vitest";
import { feedPostActions, feedPostLink, isRealPostId } from "@/lib/feed-post-actions";

describe("Vibe Feed post menu", () => {
  it("offers share, save, hide, report and block on someone else's post", () => {
    expect(feedPostActions(false)).toEqual(["share", "save", "hide", "report", "block"]);
  });
  it("offers delete to the author instead of the sender moderation actions", () => {
    const own = feedPostActions(true);
    expect(own).toContain("delete");
    expect(own).not.toContain("report");
    expect(own).not.toContain("block");
    expect(feedPostActions(false)).not.toContain("delete");
  });
  it("builds a share link that opens the post in the Vibe Feed on the current site", () => {
    const id = "3f2b8c1e-9a4d-4e7b-8c21-5d6f7a8b9c0d";
    expect(feedPostLink("https://example.test", id)).toBe(`https://example.test/secrets?tab=feed&post=${id}`);
    expect(isRealPostId(id)).toBe(true);
    expect(isRealPostId("seed-1")).toBe(false);
  });
});
