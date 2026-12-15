import { describe, expect, it } from "vitest";
import { parseAttachment } from "@/lib/chat-attachments";

describe("chat attachments", () => {
  it("keeps a shared Reel as a structured card", () => {
    const a = parseAttachment({ type: "reel", reel_id: "11111111-1111-1111-1111-111111111111", video_url: "https://cdn/v.mp4", caption: "hi", creator_username: "rhea", creator_avatar: null });
    expect(a).toMatchObject({ type: "reel", creator_username: "rhea", video_url: "https://cdn/v.mp4" });
  });
  it("rejects unsafe or malformed attachments", () => {
    expect(parseAttachment({ type: "reel", reel_id: "not-a-uuid" })).toBeNull();
    expect(parseAttachment({ type: "reel", reel_id: "11111111-1111-1111-1111-111111111111", video_url: "javascript:alert(1)" })).toMatchObject({ video_url: null });
    expect(parseAttachment({ type: "aura", score: 500, colors: ["url(x)"] })).toMatchObject({ score: 100, colors: ["#8b5cf6", "#8b5cf6"] });
  });
});
