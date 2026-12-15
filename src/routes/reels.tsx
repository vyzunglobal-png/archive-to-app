import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Flame, Megaphone, Plus, Search, Video } from "lucide-react";
import { ReelComments } from "@/components/vyzun/ReelComments";
import { ReelSlide, type SlideAction, type SlideMedia, type SlideReel } from "@/components/vyzun/ReelSlide";
import { useMyBlocks } from "@/lib/safety-actions";
import { Button } from "@/components/ui/button";
import { ReelStudio } from "@/components/vyzun/ReelStudio";
import { ReelCommerce } from "@/components/vyzun/ReelCommerce";
import { PaidActionSheet, type PaidAction } from "@/components/vyzun/PaidActionSheet";
import { ReelCreatorMenu } from "@/components/vyzun/ReelCreatorMenu";
import { ReelShareSheet } from "@/components/vyzun/ReelShareSheet";
import { ActionDialog } from "@/components/vyzun/ActionDialog";
import { withSponsoredSlots } from "@/lib/reel-ad-engine";
import { useReelFeed, type ReelCategory } from "@/lib/reel-feed";
import { prefetchNextVideos, prefetchReelFeed } from "@/lib/prefetch";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { supabase } from "@/integrations/supabase/client";
import { shouldPrefetchFeed, videoWindow } from "@/lib/feed-pagination";

export const Route = createFileRoute("/reels")({
  validateSearch: (search: Record<string, unknown>): { reel?: string } => typeof search['reel'] === "string" && /^[a-f0-9-]{36}$/i.test(search['reel']) ? { reel: search['reel'] } : {},
  head: () => ({
    meta: [
      { title: "VYZUN Reels — Vertical Video Feed" },
      {
        name: "description",
        content:
          "Watch full-screen vertical reels on VYZUN, vibe with creators and build your audience. Comedy, trending and more.",
      },
      { property: "og:title", content: "VYZUN Reels — Vertical Video Feed" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Full-screen vertical video, VYZUN reactions and creator discovery.",
      },
    ],
  }),
  component: ReelsPage,
});

const TABS: { key: ReelCategory; label: string; flame?: boolean }[] = [
  { key: "For You", label: "For You", flame: true },
  { key: "Vibe With", label: "Vibe With" },
  { key: "Trending", label: "Trending" },
];

/** Real like counts per reel; only totals are exposed, never who liked. */
function useReelLikeCounts(ids: string[]) {
  const key = ids.slice().sort().join(",");
  return useQuery({
    queryKey: ["reel-like-counts", key],
    enabled: ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reel_like_counts", { _reel_ids: ids });
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data ?? []) counts[row.reel_id] = Number(row.likes);
      return counts;
    },
  });
}

/** Comment totals per reel (respecting who can see each Reel). */
function useReelCommentCounts(ids: string[]) {
  const key = ids.slice().sort().join(",");
  return useQuery({
    queryKey: ["reel-comment-counts", key],
    enabled: ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reel_comment_counts", { _reel_ids: ids });
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data ?? []) counts[row.reel_id] = Number(row.comments);
      return counts;
    },
  });
}

/** Which of these reels I already liked (my own reaction rows only). */
function useMyLikes(ids: string[], userId?: string) {
  const key = ids.slice().sort().join(",");
  return useQuery({
    queryKey: ["my-reel-likes", userId, key],
    enabled: ids.length > 0 && !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("reel_reactions").select("reel_id").eq("user_id", userId ?? "").in("reel_id", ids);
      if (error) throw error;
      return new Set((data ?? []).map(r => r.reel_id));
    },
  });
}

/** Fire and Share totals per Reel; only totals are exposed. */
function useReelEngagement(ids: string[]) {
  const key = ids.slice().sort().join(",");
  return useQuery({
    queryKey: ["reel-engagement", key], enabled: ids.length > 0, staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reel_engagement_counts", { _reel_ids: ids });
      if (error) throw error;
      const out: Record<string, { fires: number; shares: number }> = {};
      for (const r of data ?? []) out[r.reel_id] = { fires: Number(r.fires), shares: Number(r.shares) };
      return out;
    },
  });
}

/** Which of these Reels I already fired. */
function useMyFires(ids: string[], userId?: string) {
  const key = ids.slice().sort().join(",");
  return useQuery({
    queryKey: ["my-reel-fires", userId, key], enabled: ids.length > 0 && !!userId, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("reel_fires").select("reel_id").eq("user_id", userId ?? "").in("reel_id", ids);
      if (error) throw error;
      return new Set((data ?? []).map(r => r.reel_id));
    },
  });
}

function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return n.toLocaleString("en-US");
  return String(n);
}

function ReelsPage() {
  const { reel: targetReel } = Route.useSearch();
  const { session, profile } = useVyzunSession();
  const cache = useQueryClient();
  const mainRef = useRef<HTMLElement>(null);
  const [category, setCategory] = useState<ReelCategory>("For You");
  const feed = useReelFeed(category, session?.user.id, false, targetReel);
  useEffect(() => { if (targetReel && feed.data?.pages[0]?.items.length) document.getElementById(`reel-${targetReel}`)?.scrollIntoView({ block: "start" }); }, [targetReel, feed.data]);
  const blocks = useMyBlocks(session?.user.id);
  // Blocked creators disappear from the feed immediately.
  const [removed, setRemoved] = useState<Record<string, true>>({});
  const [edits, setEdits] = useState<Record<string, { caption: string }>>({});
  const [managing, setManaging] = useState<SlideReel | null>(null);
  const reels = useMemo(() => (feed.data?.pages.flatMap(page => page.items) ?? []).filter(r => !blocks.data?.has(r.creator_id) && !removed[r.id]).map(r => (edits[r.id] ? { ...r, ...edits[r.id] } : r)), [feed.data, blocks.data, removed, edits]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdx = Math.max(0, reels.findIndex(r => r.id === activeId));
  const ids = useMemo(() => reels.slice(Math.max(0, activeIdx - 1), activeIdx + 10).map(r => r.id), [reels, activeIdx]);
  const likeCounts = useReelLikeCounts(ids);
  const commentCounts = useReelCommentCounts(ids);
  const myLikes = useMyLikes(ids, session?.user.id);
  const engagement = useReelEngagement(ids);
  const myFires = useMyFires(ids, session?.user.id);
  const [fired, setFired] = useState<Record<string, boolean>>({});
  const [shareDelta, setShareDelta] = useState<Record<string, number>>({});
  const [commentDelta, setCommentDelta] = useState<Record<string, number>>({});
  useEffect(() => { setCommentDelta({}); }, [commentCounts.dataUpdatedAt]);
  const [studio, setStudio] = useState(false);
  const [products, setProducts] = useState(false);
  const [paid, setPaid] = useState<PaidAction | null>(null);
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [shareTarget, setShareTarget] = useState<{ id: string; videoUrl?: string | null } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [muted, setMuted] = useState(true);
  const [comments, setComments] = useState<string | null>(null);
  const status = (title: string, text: string) => setNotice({ title, text });

  const isLiked = (id: string) => liked[id] ?? myLikes.data?.has(id) ?? false;

  async function like(id: string, force?: boolean) {
    if (!session) { status("Sign in", "Sign in to react to a Reel."); return; }
    if (saving[id]) return;
    const previous = isLiked(id);
    if (force && previous) return;
    setLiked(value => ({ ...value, [id]: !previous })); setSaving(value => ({ ...value, [id]: true }));
    try {
      const { error } = previous ? await supabase.from("reel_reactions").delete().eq("reel_id", id).eq("user_id", session.user.id) : await supabase.from("reel_reactions").upsert({ reel_id: id, user_id: session.user.id, reaction: "vibe" }, { onConflict: "reel_id,user_id" });
      if (error) throw error;
    } catch { setLiked(value => ({ ...value, [id]: previous })); status("Reaction not saved", "The connection failed. Your reaction was rolled back."); }
    finally { setSaving(value => ({ ...value, [id]: false })); }
  }

  /** Optimistic follow from a Reel. */
  async function vibeWith(creatorId: string) {
    if (!session) { status("Sign in", "Sign in to Vibe With creators."); return; }
    if (creatorId === session.user.id) return;
  }

  const isFired = (id: string) => fired[id] ?? myFires.data?.has(id) ?? false;
  function fireTotal(id: string) {
    const server = engagement.data?.[id]?.fires ?? 0;
    return Math.max(0, server - (myFires.data?.has(id) ? 1 : 0) + (isFired(id) ? 1 : 0));
  }
  const firePending = useRef(new Set<string>());
  async function toggleFire(id: string) {
    if (!session) { status("Sign in", "Sign in to react to a Reel."); return; }
    if (firePending.current.has(id)) return;
    firePending.current.add(id);
    const previous = isFired(id);
    setFired(v => ({ ...v, [id]: !previous }));
    const { error } = previous ? await supabase.from("reel_fires").delete().eq("reel_id", id).eq("user_id", session.user.id) : await supabase.from("reel_fires").upsert({ reel_id: id, user_id: session.user.id }, { onConflict: "reel_id,user_id" });
    firePending.current.delete(id);
    if (error) { setFired(v => ({ ...v, [id]: previous })); status("Reaction not saved", "The connection failed. Your reaction was rolled back."); }
  }
  function recordShare(id: string, channel: string) {
    setShareDelta(v => ({ ...v, [id]: (v[id] ?? 0) + 1 }));
    if (session) void supabase.from("reel_shares").insert({ reel_id: id, user_id: session.user.id, channel });
  }

  function likeTotal(id: string) {
    const server = likeCounts.data?.[id] ?? 0;
    const mineOnServer = myLikes.data?.has(id) ? 1 : 0;
    return Math.max(0, server - mineOnServer + (isLiked(id) ? 1 : 0));
  }

  function reelLink(id: string) {
    const url = new URL("/reels", window.location.origin);
    url.searchParams.set("reel", id);
    return url.href;
  }

  async function downloadReel(id: string, videoUrl?: string | null) {
    if (!videoUrl || downloading) return;
    setDownloading(true);
    try {
      const response = await fetch(videoUrl);
      if (!response.ok) throw new Error("Download unavailable");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `vyzun-reel-${id}.mp4`;
      document.body.appendChild(a);
      a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
      setShareTarget(null);
      status("Download started", "Your browser will save the video to your device’s downloads.");
    } catch { status("Download unavailable", "The video could not be downloaded. You can still share or copy its link."); }
    finally { setDownloading(false); }
  }

  const mediaFor = (id: string): SlideMedia => videoWindow(reels.findIndex(r => r.id === id), activeIdx);
  useEffect(() => {
    if (shouldPrefetchFeed(activeIdx, reels.length) && feed.hasNextPage && !feed.isFetchingNextPage && !feed.isFetchNextPageError) void feed.fetchNextPage();
  }, [activeIdx, reels.length, feed.hasNextPage, feed.isFetchingNextPage, feed.isFetchNextPageError, feed.fetchNextPage]);

  // Predictively warm the next 2 video streams via HTTP Range requests for sub-100ms starts.
  useEffect(() => {
    prefetchNextVideos([reels[activeIdx + 1]?.video_url, reels[activeIdx + 2]?.video_url]);
  }, [activeIdx, reels]);

  // One stable handler for every slide, so memoized slides only re-render when their own data changes.
  const actionRef = useRef<(action: SlideAction, reel: SlideReel, force?: boolean) => void>(() => undefined);
  actionRef.current = (action, reel, force) => {
    switch (action) {
      case "active": setActiveId(reel.id); break;
      case "mute": setMuted(m => !m); break;
      case "unmute": setMuted(false); break;
      case "forceMute": setMuted(true); break;
      case "like": void like(reel.id, force); break;
      case "fire": void toggleFire(reel.id); break;
      case "comments": setComments(reel.id); break;
      case "share": setShareTarget({ id: reel.id, videoUrl: reel.video_url }); break;
      case "battle": status("Aura Battle", "A duel needs both creators’ shared Aura Cards and consent. No match was created."); break;
      case "vibe": void vibeWith(reel.creator_id); break;
      case "products": setProducts(true); break;
      case "manage": setManaging(reel); break;
    }
  };
  const onSlideAction = useCallback((action: SlideAction, reel: SlideReel, force?: boolean) => actionRef.current(action, reel, force), []);

  return (
    <div className="rv-stage fixed inset-0 flex flex-col">
      <div aria-hidden className="rv-beams" />
      <header className="rv-topbar absolute inset-x-0 top-0 z-20 flex items-center gap-2 px-3 pb-3">
        <Link to="/search" aria-label="Search Reels" title="Search Reels" className="rv-ring-btn grid h-10 w-10 shrink-0 place-items-center"><Search className="size-5" /></Link>
        <nav className="rv-tabs flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full p-1" aria-label="Reel categories">
          {TABS.map(tab => <button key={tab.key} aria-pressed={category === tab.key} onPointerDown={() => prefetchReelFeed(cache, tab.key, session?.user.id)} onClick={() => setCategory(tab.key)} className="rv-tab flex shrink-0 items-center gap-1 px-3 text-xs">
            {tab.flame && <Flame className="h-3.5 w-3.5 fill-gold text-gold" />}{tab.label}
          </button>)}
        </nav>
        <button onClick={() => setStudio(true)} aria-label="Create Reel" title="Create Reel" className="rv-ring-btn rv-create grid h-10 w-10 shrink-0 place-items-center"><Plus className="size-5" /></button>
      </header>

      <main ref={mainRef} className="relative h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {!reels.length && (
          <section className="relative flex h-[100dvh] w-full snap-start flex-col items-center justify-center gap-4 px-12 text-center">
            <span className="rv-play-ring grid h-24 w-24 place-items-center"><Video className="h-10 w-10" /></span>
            <h1 className="font-display text-lg font-semibold">{feed.isLoading ? "Loading Reels…" : feed.isError ? "Reels couldn’t load" : category === "Vibe With" && !session ? "Sign in to see Reels from people you vibe with" : "No published Reels yet"}</h1>
            {feed.isLoading ? <div role="status" className="h-2 w-40 animate-pulse rounded-full bg-muted" /> : feed.isError ? <button className="rv-refresh text-sm font-semibold" onClick={() => void feed.refetch()}>Try again</button> : <><p className="text-sm text-[var(--rv-muted)]">Be the first — record, edit and publish your Reel.</p><button onClick={() => setStudio(true)} className="rv-vibe h-11 rounded-full px-6 text-sm font-bold"><Plus className="mr-1 inline h-4 w-4" />Create Reel</button></>}
          </section>
        )}

        {withSponsoredSlots(reels).map(item => item.kind === "ad" ? (
          <section key={`ad-${item.slot}`} data-sponsored-slot={item.slot} className="relative flex h-[100dvh] snap-start flex-col items-center justify-center gap-4 px-6 pb-24 pt-28 text-center">
            <span className="text-xs text-gold">Sponsored · House promotion</span>
            <Megaphone className="h-12 w-12 text-cyan" />
            <h2 className="font-display text-xl">VYZUN for brands</h2>
            <Button onClick={() => setPaid({ title: "Native Reel Sponsorship", price: "Custom campaign quote", description: "External sponsored inventory and rewarded payouts are not connected. No cash reward is issued." })}>Explore sponsorship</Button>
          </section>
        ) : (
          <ReelSlide
            key={item.reel.id}
            reel={item.reel}
            liked={isLiked(item.reel.id)}
            likeCount={likeCounts.isSuccess ? formatCount(likeTotal(item.reel.id)) : "—"}
            commentCount={commentCounts.isSuccess ? formatCount(Math.max(0, (commentCounts.data[item.reel.id] ?? 0) + (commentDelta[item.reel.id] ?? 0))) : "—"}
            fireCount={engagement.isSuccess ? formatCount(fireTotal(item.reel.id)) : "—"}
            shareCount={engagement.isSuccess ? formatCount((engagement.data[item.reel.id]?.shares ?? 0) + (shareDelta[item.reel.id] ?? 0)) : "—"}
            fired={isFired(item.reel.id)}
            vibing={false}
            muted={muted}
            media={studio ? "poster" : mediaFor(item.reel.id)}
            isOwn={item.reel.creator_id === session?.user.id}
            onAction={onSlideAction}
          />
        ))}
        {feed.isFetchNextPageError && <section className="flex h-24 items-center justify-center"><Button onClick={() => void feed.fetchNextPage()}>Retry loading Reels</Button></section>}
      </main>

      <ReelComments
        reelId={comments}
        {...(session ? { userId: session.user.id } : {})}
        {...(profile ? { username: profile.username, avatarUrl: profile.avatar_url } : {})}
        {...(() => { const c = reels.find(r => r.id === comments)?.creator_id; return c ? { creatorId: c } : {}; })()}
        onClose={() => setComments(null)}
        onSignIn={() => status("Sign in", "Sign in to join the conversation.")}
        onDelta={(id, d) => setCommentDelta(v => ({ ...v, [id]: (v[id] ?? 0) + d }))}
      />

      <ReelShareSheet
        reelId={shareTarget?.id}
        open={!!shareTarget}
        link={shareTarget ? reelLink(shareTarget.id) : ""}
        userId={session?.user.id}
        canSave={!!shareTarget?.videoUrl}
        saving={downloading}
        onClose={() => setShareTarget(null)}
        onSave={() => { if (shareTarget) void downloadReel(shareTarget.id, shareTarget.videoUrl); }}
        onStatus={status}
        onShared={channel => { if (shareTarget) recordShare(shareTarget.id, channel); }}
      />
      <ReelCreatorMenu
        reel={managing}
        onClose={() => setManaging(null)}
        onChanged={(id, patch) => setEdits(v => ({ ...v, [id]: patch }))}
        onRemoved={id => setRemoved(v => ({ ...v, [id]: true }))}
        onSave={(id, url) => void downloadReel(id, url)}
        onStatus={status}
      />
      <ReelStudio
        open={studio}
        onClose={() => setStudio(false)}
        onPublished={(reel) => {
          setActiveId(reel.id);
          mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
      <ReelCommerce open={products} onClose={() => setProducts(false)} />
      <PaidActionSheet action={paid} onClose={() => setPaid(null)} />
      <ActionDialog title={notice?.title ?? null} description={notice?.text} onClose={() => setNotice(null)} />
    </div>
  );
}
