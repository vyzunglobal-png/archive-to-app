import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { sharedVibePostKey, vibeFeedKey, type VibeFeedItem, type VibePage } from "@/lib/vibe-feed";

export type FeedPostAction = "share" | "save" | "hide" | "report" | "block" | "delete";

/** Authors manage their own post; everyone else gets the moderation actions instead. */
export function feedPostActions(own: boolean): FeedPostAction[] {
  return own ? ["share", "save", "delete"] : ["share", "save", "hide", "report", "block"];
}

const POST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isRealPostId(id: string) { return POST_ID.test(id); }

/** Links always work on the running origin and open the post at the top of the Vibe Feed. */
export function feedPostLink(origin: string, postId: string) {
  const url = new URL("/secrets", origin);
  url.searchParams.set("tab", "feed");
  url.searchParams.set("post", postId);
  return url.href;
}

export type FeedSnapshot = { feed: InfiniteData<VibePage> | undefined; shared: VibeFeedItem | null | undefined };

/** Applies a change to one post in both the feed pages and the opened shared post; `null` removes it. Returns the state to restore on failure or undo. */
export function patchFeedPost(cache: QueryClient, userId: string | undefined, postId: string, change: (post: VibeFeedItem) => VibeFeedItem | null): FeedSnapshot {
  const feedKey = vibeFeedKey(userId);
  const sharedKey = sharedVibePostKey(postId, userId);
  const snapshot: FeedSnapshot = { feed: cache.getQueryData<InfiniteData<VibePage>>(feedKey), shared: cache.getQueryData<VibeFeedItem | null>(sharedKey) };
  cache.setQueryData<InfiniteData<VibePage>>(feedKey, data => data ? { ...data, pages: data.pages.map(page => ({ ...page, items: page.items.flatMap(item => { if (item.id !== postId) return [item]; const next = change(item); return next ? [next] : []; }) })) } : data);
  if (snapshot.shared) cache.setQueryData<VibeFeedItem | null>(sharedKey, change(snapshot.shared));
  return snapshot;
}

export function restoreFeedPost(cache: QueryClient, userId: string | undefined, postId: string, snapshot: FeedSnapshot) {
  cache.setQueryData(vibeFeedKey(userId), snapshot.feed);
  if (snapshot.shared !== undefined) cache.setQueryData(sharedVibePostKey(postId, userId), snapshot.shared);
}
