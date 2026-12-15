import { infiniteQueryOptions, useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { invalidateLocalCache } from "@/lib/local-cache";
import { cursorFilter, FEED_PAGE_SIZE, nextFeedCursor, type FeedCursor } from "@/lib/feed-pagination";

export const REEL_CATEGORIES = ["For You", "Vibe With", "Trending", "New", "Comedy"] as const;
export type ReelCategory = typeof REEL_CATEGORIES[number];

const REEL_FIELDS = "created_at,id,creator_id,caption,hashtags,video_url,thumbnail_url,video_path,cover_path,audio_label,song_title,artist_name,cover_art,audio_preview_url,views_count,category,duration_seconds,media_bucket,cover_bucket";
export const REEL_MEDIA_BUCKET = "reels";
export const POST_MEDIA_BUCKET = "posts";
const LONG_LIVED_MEDIA_SEC = 60 * 60; // Refresh private links on each feed read.

/** Strictly validates a permanent HTTP(S) CDN media URL (never temporary blob: or data: URLs). */
export function isHttpMediaUrl(url: string | null | undefined): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

/** Resolves an immediately playable HTTPS CDN URL for a newly uploaded storage object. */
export async function resolvePermanentMediaUrl(bucket: string, path: string): Promise<string | null> {
  const signed = await supabase.storage.from(bucket).createSignedUrl(path, LONG_LIVED_MEDIA_SEC);
  if (!signed.error && isHttpMediaUrl(signed.data?.signedUrl)) {
    return signed.data.signedUrl;
  }
  return null;
}

export type FeedReelItem = {
  created_at: string;
  id: string;
  creator_id: string;
  caption: string;
  hashtags: string[];
  video_url: string | null;
  thumbnail_url: string | null;
  media_bucket: string;
  cover_bucket: string;
  video_path: string | null;
  cover_path: string | null;
  audio_label: string | null;
  song_title: string | null;
  artist_name: string | null;
  cover_art: string | null;
  audio_preview_url: string | null;
  views_count: number;
  category: string;
  duration_seconds: number | null;
  creator?: { id?: string; username: string; bio?: string | null; avatar_url: string | null; is_verified: boolean } | undefined;
};

/** Prepends a freshly published Reel into active feed caches and invalidates stale local SWR caches. */
export function prependReelToFeedCache(queryClient: QueryClient, reel: FeedReelItem): void {
  invalidateLocalCache("reel-feed");
  invalidateLocalCache("creator-reels");
  const queries = queryClient.getQueriesData<InfiniteData<ReelPage>>({ queryKey: ["reel-feed"] });
  for (const [key, current] of queries) {
    if (!current?.pages?.length) continue;
    const category = key[1];
    if (category === "Vibe With" || category === "Comedy") continue;
    queryClient.setQueryData(key, {
      ...current,
      pages: current.pages.map((page, index) => ({ ...page, items: index === 0 ? [reel, ...page.items.filter(item => item.id !== reel.id)] : page.items.filter(item => item.id !== reel.id) })),
    });
  }
  void queryClient.invalidateQueries({ queryKey: ["reel-feed"], refetchType: "none" });
  void queryClient.invalidateQueries({ queryKey: ["creator-reels"] });
}

/** Uploaded reels live in a private bucket; viewers get short-lived signed links the database allows them to see. */
export async function signMedia<T extends { video_path: string | null; cover_path: string | null; video_url: string | null; thumbnail_url: string | null; media_bucket?: string; cover_bucket?: string }>(rows: T[]): Promise<T[]> {
  const groups = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const [bucket, path] of [[row.media_bucket ?? "reel-media", row.video_path], [row.cover_bucket ?? "reel-media", row.cover_path]]) {
      if (!bucket || !path) continue;
      const paths = groups.get(bucket) ?? new Set<string>();
      paths.add(path); groups.set(bucket, paths);
    }
  }
  const signed = new Map<string, string>();
  await Promise.all([...groups].map(async ([bucket, paths]) => {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls([...paths], 60 * 5);
    if (error) throw error;
    for (const item of data ?? []) if (item.path && item.signedUrl) signed.set(`${bucket}/${item.path}`, item.signedUrl);
  }));
  return rows.map(row => ({
    ...row,
    video_url: row.video_path ? signed.get(`${row.media_bucket ?? "reel-media"}/${row.video_path}`) ?? null : (isHttpMediaUrl(row.video_url) ? row.video_url : null),
    thumbnail_url: row.cover_path ? signed.get(`${row.cover_bucket ?? "reel-media"}/${row.cover_path}`) ?? null : (isHttpMediaUrl(row.thumbnail_url) ? row.thumbnail_url : null),
  }));
}

export type ReelPage = { items: FeedReelItem[]; nextCursor: FeedCursor | undefined };

export function reelFeedOptions(category: ReelCategory, userId?: string, own = false, targetId?: string) {
  return infiniteQueryOptions({
    queryKey: ["reel-feed", category, userId, own, targetId],
    initialPageParam: null as FeedCursor | null,
    enabled: category !== "Vibe With" || !!userId,
    retry: 1, staleTime: 60_000, refetchInterval: 4 * 60_000,
    getNextPageParam: (last: ReelPage) => last.nextCursor,
    queryFn: async ({ pageParam }): Promise<ReelPage> => {
      let query = (category === "Vibe With" ? supabase.from("vibing_reels") : supabase.from("reels")).select(REEL_FIELDS).eq("is_published", true).eq("moderation_state", "approved");
      if (own && userId) query = query.eq("creator_id", userId);
      if (category === "Comedy") query = query.eq("category", "comedy");
      if (pageParam) query = query.or(cursorFilter(pageParam));
      const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(0, FEED_PAGE_SIZE - 1);
      if (error) throw error;
      const pageRows = (data ?? []);
      let rows = pageRows;
      if (!pageParam && targetId && !rows.some(row => row.id === targetId)) {
        const { data: target, error: targetError } = await supabase.from("reels").select(REEL_FIELDS).eq("id", targetId).eq("is_published", true).eq("moderation_state", "approved").maybeSingle();
        if (targetError) throw targetError;
        if (target) rows = [target, ...rows];
      }
      const signed = await signMedia(rows);
      const ids = [...new Set(signed.map(row => row.creator_id))];
      const { data: profiles, error: profileError } = ids.length ? await supabase.from("profiles").select("id,username,bio,avatar_url,is_verified").in("id", ids) : { data: [], error: null };
      if (profileError) throw profileError;
      const byId = new Map((profiles ?? []).map(profile => [profile.id, profile]));
      return { items: signed.filter(row => row.video_url).map(row => ({ ...row, creator: byId.get(row.creator_id) })), nextCursor: nextFeedCursor(pageRows) };
    },
  });
}

export function useReelFeed(category: ReelCategory, userId?: string, own = false, targetId?: string) {
  return useInfiniteQuery(reelFeedOptions(category, userId, own, targetId));
}

/** A creator's Reels for their profile grid. Owners also see their own pending Reels. */
export function useCreatorReels(creatorId?: string, own = false) {
  return useQuery({ queryKey: ["creator-reels", creatorId, own], enabled: !!creatorId, staleTime: 30_000,
    queryFn: async () => {
      let query = supabase.from("reels").select(`${REEL_FIELDS},moderation_state`).eq("creator_id", creatorId ?? "");
      if (!own) query = query.eq("is_published", true).eq("moderation_state", "approved");
      const { data, error } = await query.neq("moderation_state", "removed").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return signMedia(data ?? []);
    },
  });
}
