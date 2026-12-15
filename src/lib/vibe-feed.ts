import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { cursorFilter, FEED_PAGE_SIZE, nextFeedCursor, type FeedCursor } from "@/lib/feed-pagination";
import type { ReactionKey, VibePost } from "@/lib/vyzun-store";

/** A feed post plus what the signed-in viewer did with it; `own` also covers their anonymous posts. */
export type VibeFeedItem = VibePost & { saved: boolean; own: boolean };
export type VibePage = { items: VibeFeedItem[]; nextCursor: FeedCursor | undefined };
export const vibeFeedKey = (userId?: string) => ["vibe-feed", userId] as const;
export const sharedVibePostKey = (postId: string, userId?: string) => ["vibe-post", postId, userId] as const;
const POST_COLUMNS = "id,public_author_id,body,image_url,video_url,media_path,media_bucket,is_anonymous,created_at";
type PostRow = { id: string; public_author_id: string | null; body: string; image_url: string | null; video_url: string | null; media_path: string | null; media_bucket: string | null; is_anonymous: boolean; created_at: string };

/** Adds authors, reactions, signed media links and the viewer's saved/own flags; drops posts the viewer hid. */
async function hydratePosts(rows: PostRow[], userId: string | undefined, keepHidden = false): Promise<VibeFeedItem[]> {
  const ids = [...new Set(rows.flatMap(row => row.public_author_id ? [row.public_author_id] : []))];
  const postIds = rows.map(row => row.id);
  const none = Promise.resolve({ data: [], error: null });
  const [{ data: profiles, error: profileError }, totals, mine, saved, hidden, owned] = await Promise.all([
    ids.length ? supabase.from("profiles").select("id,username").in("id", ids) : Promise.resolve({ data: [], error: null }),
    postIds.length ? supabase.rpc("feed_reaction_counts", { _post_ids: postIds }) : Promise.resolve({ data: [], error: null }),
    userId && postIds.length ? supabase.from("feed_reactions").select("post_id,reaction").eq("user_id", userId).in("post_id", postIds) : Promise.resolve({ data: [], error: null }),
    userId && postIds.length ? supabase.from("saved_feed_posts").select("post_id").in("post_id", postIds) : none,
    userId && postIds.length ? supabase.from("hidden_feed_posts").select("post_id").in("post_id", postIds) : none,
    userId && postIds.length ? supabase.rpc("my_feed_post_ids", { _post_ids: postIds }) : none,
  ]);
  if (profileError) throw profileError;
  const failed = totals.error ?? mine.error ?? saved.error ?? hidden.error ?? owned.error;
  if (failed) throw failed;
  const savedIds = new Set((saved.data ?? []).map(row => row.post_id));
  const hiddenIds = new Set((hidden.data ?? []).map(row => row.post_id));
  const ownIds = new Set<string>(owned.data ?? []);
  const authors = new Map((profiles ?? []).map(profile => [profile.id, profile.username]));
  const myReactions = new Map((mine.data ?? []).map(row => [row.post_id, row.reaction]));
  const counts = new Map<string, Record<ReactionKey, number>>();
  for (const row of totals.data ?? []) {
    const reactions = counts.get(row.post_id) ?? { vibe: 0, curious: 0, savage: 0, lol: 0 };
    reactions[row.reaction] = Number(row.total); counts.set(row.post_id, reactions);
  }
  const buckets = [...new Set(rows.flatMap(row => row.media_path && row.media_bucket ? [row.media_bucket] : []))];
  const urls = new Map<string, string>();
  await Promise.all(buckets.map(async bucket => {
    const paths = rows.flatMap(row => row.media_bucket === bucket && row.media_path ? [row.media_path] : []);
    const { data: signed, error: signError } = await supabase.storage.from(bucket).createSignedUrls(paths, 300);
    if (signError) throw signError;
    for (const item of signed ?? []) if (item.path && item.signedUrl) urls.set(`${bucket}/${item.path}`, item.signedUrl);
  }));
  return rows.filter(row => keepHidden || !hiddenIds.has(row.id)).map(row => {
    const media = row.media_path && row.media_bucket ? urls.get(`${row.media_bucket}/${row.media_path}`) ?? null : null;
    return {
      id: row.id, author: row.is_anonymous ? "anon" : (row.public_author_id && authors.get(row.public_author_id)) || "creator", anonymous: row.is_anonymous,
      body: row.body, image: row.image_url ? media ?? row.image_url : null, video: row.video_url ? media ?? row.video_url : null,
      createdAt: new Date(row.created_at).getTime(), reactions: counts.get(row.id) ?? { vibe: 0, curious: 0, savage: 0, lol: 0 }, mine: myReactions.get(row.id) ?? null,
      saved: savedIds.has(row.id), own: ownIds.has(row.id),
    } satisfies VibeFeedItem;
  });
}

/** One post opened from a shared link; null when it was removed or is not visible to the viewer. */
export async function fetchVibePost(postId: string, userId?: string): Promise<VibeFeedItem | null> {
  const { data, error } = await supabase.from("vibe_feed").select(POST_COLUMNS).eq("id", postId).neq("moderation_state", "removed").maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return (await hydratePosts([data], userId, true))[0] ?? null;
}

export function vibeFeedOptions(userId?: string) {
  return infiniteQueryOptions({
    queryKey: vibeFeedKey(userId), initialPageParam: null as FeedCursor | null,
    staleTime: 60_000, refetchInterval: 4 * 60_000,
    getNextPageParam: (last: VibePage) => last.nextCursor,
    queryFn: async ({ pageParam }): Promise<VibePage> => {
      let query = supabase.from("vibe_feed").select(POST_COLUMNS).neq("moderation_state", "removed");
      if (pageParam) query = query.or(cursorFilter(pageParam));
      const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, FEED_PAGE_SIZE - 1);
      if (error) throw error;
      const rows = data ?? [];
      return { items: await hydratePosts(rows, userId), nextCursor: nextFeedCursor(rows) };
    },
  });
}

export function useVibeFeed(userId?: string) { return useInfiniteQuery(vibeFeedOptions(userId)); }