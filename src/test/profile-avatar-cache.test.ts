import { expect, it } from "vitest";
import { patchAvatar } from "@/lib/profile-avatar-cache";
it("updates my photo in profiles, reels, posts and chat actor maps without changing another account", () => {
  const result = patchAvatar({ posts: [{ author: { id: "me", avatar_url: "old" } }], reels: [{ creator: { username: "myhandle", avatar_url: "old" } }], actors: new Map([["me", { id: "me", avatar_url: "old" }]]), other: { id: "other", avatar_url: "other-photo" } }, "me", "myhandle", "new-photo");
  expect(result).toEqual({ posts: [{ author: { id: "me", avatar_url: "new-photo" } }], reels: [{ creator: { username: "myhandle", avatar_url: "new-photo" } }], actors: new Map([["me", { id: "me", avatar_url: "new-photo" }]]), other: { id: "other", avatar_url: "other-photo" } });
});