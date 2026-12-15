import { describe, expect, it, beforeEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  sanitizeSearchQuery,
  sanitizeText,
  validateImageFile,
  validateUploadPath,
  validateVideoFile,
} from "@/lib/sanitize";
import { attachLocalCachePersistence, hydrateLocalCache } from "@/lib/local-cache";

describe("Tier-1 input sanitization & media validation", () => {
  it("strips HTML tags, script payloads, and javascript: URIs from user text", () => {
    expect(sanitizeText('<script>alert(1)</script>Hello <b>world</b>')).toBe("alert(1)Hello world");
    expect(sanitizeText("Click javascript:alert(1) now")).toBe("Click alert(1) now");
    expect(sanitizeText("a".repeat(20), 10)).toBe("a".repeat(10));
  });

  it("strips PostgREST wildcard & filter injection characters from search queries", () => {
    expect(sanitizeSearchQuery("alex%_(),*\\<img onerror=1>")).toBe("alex");
  });

  it("enforces strict video MIME types and 100MB limit", () => {
    expect(validateVideoFile({ type: "video/mp4", size: 50 * 1024 * 1024 })).toBeNull();
    expect(validateVideoFile({ type: "video/webm", size: MAX_VIDEO_BYTES })).toBeNull();
    expect(validateVideoFile({ type: "video/quicktime", size: 1024 })).toBeNull();
    expect(validateVideoFile({ type: "video/mp4", size: MAX_VIDEO_BYTES + 1 })).toContain("100 MB");
    expect(validateVideoFile({ type: "video/x-msvideo", size: 1024 })).not.toBeNull();
    expect(validateVideoFile({ type: "text/html", size: 1024 })).not.toBeNull();
  });

  it("enforces strict image MIME types and 10MB limit", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 2 * 1024 * 1024 })).toBeNull();
    expect(validateImageFile({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull();
    expect(validateImageFile({ type: "image/webp", size: 512 })).toBeNull();
    expect(validateImageFile({ type: "image/jpeg", size: MAX_IMAGE_BYTES + 1 })).toContain("10 MB");
    expect(validateImageFile({ type: "image/svg+xml", size: 512 })).not.toBeNull();
  });

  it("enforces user-scoped storage upload paths and blocks traversal", () => {
    const uid = "11111111-2222-3333-4444-555555555555";
    expect(validateUploadPath(uid, `${uid}/reel-123.mp4`)).toBe(true);
    expect(validateUploadPath(uid, `other-user/reel-123.mp4`)).toBe(false);
    expect(validateUploadPath(uid, `${uid}/../other/reel.mp4`)).toBe(false);
    expect(validateUploadPath(uid, `/${uid}/reel.mp4`)).toBe(false);
  });
});

describe("Tier-1 local-first SWR cache", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("does not persist infinite feeds or private messages across browser sessions", async () => {
    const qc1 = new QueryClient();
    const detach = attachLocalCachePersistence(qc1);
    await qc1.fetchQuery({
      queryKey: ["reel-feed", "For You", undefined, false, undefined],
      queryFn: async () => [{ id: "r1", caption: "hello" }],
    });
    await qc1.fetchQuery({ queryKey: ["chat-messages", "private-thread"], queryFn: async () => [{ body: "private text" }] });
    // Wait for debounced localStorage flush
    await new Promise((r) => setTimeout(r, 420));
    detach();

    const qc2 = new QueryClient();
    hydrateLocalCache(qc2);
    const hydrated = qc2.getQueryData<{ id: string; caption: string }[]>([
      "reel-feed",
      "For You",
      undefined,
      false,
      undefined,
    ]);
    expect(hydrated).toBeUndefined();
    expect(qc2.getQueryData(["chat-messages", "private-thread"])).toBeUndefined();
  });
});