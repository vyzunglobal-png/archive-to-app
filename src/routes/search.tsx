import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BadgeCheck, Clock, Hash, Play, Search, X } from "lucide-react";
import { BackButton } from "@/components/vyzun/BackButton";
import { ChatAvatar } from "@/components/vyzun/ChatAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useDebounced } from "@/hooks/use-debounced";
import { addSearch, readSearches, writeSearches, type RecentSearch } from "@/lib/search-history";
import { VibeWithButton } from "@/components/vyzun/VibeWithButton";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { useT } from "@/lib/vyzun-store";
import { sanitizeSearchQuery } from "@/lib/sanitize";
import { signMedia, resolvePermanentMediaUrl } from "@/lib/reel-feed";

export const Route = createFileRoute("/search")({
  head: () => ({ meta: [
    { title: "Search & Explore — VYZUN" },
    { name: "description", content: "Find people, trending Reels and tags on VYZUN." },
    { property: "og:title", content: "Search & Explore — VYZUN" },
    { property: "og:description", content: "Find people, trending Reels and tags on VYZUN." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SearchPage,
});

/** Strip characters that would act as wildcards or filter syntax. */
const clean = (q: string) => sanitizeSearchQuery(q.trim().replace(/^[@#]/, ""), 40);

function useTrending() {
  return useQuery({
    queryKey: ["explore-trending"], staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("reels").select("id,thumbnail_url,cover_path,cover_bucket,video_url,video_path,media_bucket,caption,hashtags,views_count").eq("is_published", true).eq("moderation_state", "approved").eq("visibility", "public").order("views_count", { ascending: false }).limit(30);
      if (error) throw error;
      const media = await signMedia(data ?? []);
      const counts: Record<string, number> = {};
      for (const r of data ?? []) for (const t of r.hashtags) { const k = t.replace(/^#/, "").toLowerCase(); counts[k] = (counts[k] ?? 0) + 1; }
      return {
        reels: media.map(r => ({ id: r.id, caption: r.caption, thumb: r.thumbnail_url, video: r.video_url, views: r.views_count })),
        tags: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t),
      };
    },
  });
}

const formatViews = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);

/** Real first frame of the Reel; a cover image when one exists. */
function ReelFrame({ thumb, video }: { thumb: string | null; video: string | null }) {
  if (thumb) return <img src={thumb} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />;
  if (video) return <video src={`${video}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />;
  return <span className="vz-shimmer block h-full w-full" />;
}

function SearchPage() {
  const { session } = useVyzunSession();
  const t = useT();
  const [q, setQ] = useState("");
  const term = clean(useDebounced(q, 180));
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  useEffect(() => { setRecent(readSearches(window.localStorage)); }, []);
  const remember = (value: string | RecentSearch) => setRecent(prev => { const next = addSearch(prev, typeof value === "string" ? { label: value } : value); writeSearches(window.localStorage, next); return next; });
  const forget = (value: RecentSearch) => setRecent(prev => { const next = prev.filter(x => x !== value); writeSearches(window.localStorage, next); return next; });
  // Saved only on Enter/Search or when a result is tapped — never per keystroke.
  const trending = useTrending();
  const results = useQuery({
    queryKey: ["global-search", term], enabled: term.length >= 1, staleTime: 30_000, placeholderData: keepPreviousData,
    queryFn: async () => {
      const like = `%${term}%`;
      const [people, reels] = await Promise.all([
        supabase.from("profiles").select("id,username,display_name,avatar_url,is_verified").or(`username.ilike.${like},display_name.ilike.${like}`).limit(10),
        supabase.from("reels").select("id,caption,hashtags,thumbnail_url,cover_path,cover_bucket,video_url,video_path,media_bucket").eq("is_published", true).eq("moderation_state", "approved").eq("visibility", "public").or(`caption.ilike.${like},hashtags.cs.{${term.toLowerCase()}}`).order("created_at", { ascending: false }).limit(30),
      ]);
      if (people.error || reels.error) throw people.error ?? reels.error;
      const media = await signMedia(reels.data ?? []);
      const posts = await supabase.from("vibe_feed").select("id,body,image_url,media_path,media_bucket,is_anonymous,public_author_id").neq("moderation_state", "removed").ilike("body", like).order("created_at", { ascending: false }).limit(18);
      if (posts.error) throw posts.error;
      const resolvedPosts = await Promise.all((posts.data ?? []).map(async post => ({ ...post, image_url: post.image_url && post.media_path && post.media_bucket ? await resolvePermanentMediaUrl(post.media_bucket, post.media_path) : post.image_url })));
      return { people: people.data ?? [], posts: resolvedPosts, reels: media.map(r => ({ ...r, thumb: r.thumbnail_url })) };
    },
  });
  const d = results.data;

  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 pb-28 pt-[max(12px,env(safe-area-inset-top))]">
      <header className="app-chrome sticky top-0 z-20 flex items-center gap-2 py-3">
        <BackButton />
        <label className="neon-search flex min-w-0 flex-1 items-center gap-2 px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-cyan" />
          <input autoFocus enterKeyHint="search" onKeyDown={e => { if (e.key === "Enter") remember(q); }} value={q} onChange={e => setQ(e.target.value)} placeholder="Search people, Reels, #tags" aria-label="Search" maxLength={40} className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </label>
      </header>

      {term ? (
        <div className="space-y-2" aria-live="polite">
          {results.isError && <p className="text-sm text-destructive">Search couldn't connect. Try again.</p>}
          {!d && results.isFetching && Array.from({ length: 4 }).map((_, i) => <div key={i} className="vz-shimmer h-14 rounded-xl" />)}
          {d && !d.people.length && !d.reels.length && !d.posts.length && <p className="py-10 text-center text-sm text-muted-foreground">No results for “{term}”.</p>}
          {!!d?.people.length && <section aria-label="Accounts" className="border-b border-glass-border pb-3"><h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Accounts</h2>{d.people.map(p => (
            <div key={p.id} className="glass-surface my-2 flex min-w-0 items-center gap-3 rounded-xl px-3 py-3">
              <Link to="/profile" search={{ u: p.username }} onClick={() => remember({ label: p.display_name || p.username, username: p.username, avatar: p.avatar_url })} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="vz-dp-ring shrink-0"><ChatAvatar username={p.username} avatarUrl={p.avatar_url} className="h-11 w-11 border-background" /></span>
                <span className="min-w-0 flex-1"><span className="flex items-center gap-1 truncate text-sm font-bold"><span className="truncate">{p.display_name}</span>{p.is_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-cyan" />}</span><span className="block truncate text-xs text-muted-foreground">@{p.username}</span></span>
              </Link>
              {p.id !== session?.user.id && <VibeWithButton username={p.username} className="h-8 max-w-28 shrink-0 flex-none rounded-full px-3 text-xs" />}
            </div>
          ))}</section>}
          {!!d?.reels.length && <section className="pt-4"><h2 className="mb-3 text-sm font-semibold">{t("profile.reels")}</h2><div className="grid grid-cols-3 gap-1">{d.reels.map(r => (
            <Link key={r.id} to="/reels" search={{ reel: r.id }} aria-label={r.caption || t("profile.reels")} onClick={() => remember(q)} className="relative aspect-[9/16] min-w-0 overflow-hidden rounded-md bg-muted">
              <ReelFrame thumb={r.thumb} video={r.video_url} />
            </Link>
          ))}</div></section>}
          {!!d?.posts.length && <section className="pt-4"><h2 className="mb-3 text-sm font-semibold">{t("profile.posts")}</h2><div className="grid grid-cols-2 gap-2">{d.posts.map(post => <Link key={post.id} to="/secrets" search={{}} onClick={() => remember(q)} className="flex aspect-square min-w-0 flex-col overflow-hidden rounded-md border border-glass-border bg-muted">{post.image_url && <img src={post.image_url} alt="" loading="lazy" className="h-2/3 w-full object-cover" />}<span className="line-clamp-4 break-words p-3 text-sm">{post.body}</span></Link>)}</div></section>}
        </div>
      ) : (
        <>
          {recent.length > 0 && <section className="mb-4" aria-label="Recent searches"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">Recent Searches</h2><button className="text-xs text-muted-foreground" onClick={() => { setRecent([]); writeSearches(window.localStorage, []); }}>Clear all</button></div>
            <ul>{recent.map(item => <li key={item.username ? `@${item.username}` : item.label} className="flex items-center gap-3 rounded-xl px-2 py-2 active:bg-muted">{item.username ? <Link to="/profile" search={{ u: item.username }} className="flex min-w-0 flex-1 items-center gap-3"><ChatAvatar username={item.username} avatarUrl={item.avatar} className="h-9 w-9" /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{item.label}</span><span className="block truncate text-xs text-muted-foreground">@{item.username}</span></span></Link> : <><Clock className="h-4 w-4 shrink-0 text-muted-foreground" /><button className="min-w-0 flex-1 truncate text-left text-sm" onClick={() => setQ(item.label)}>{item.label}</button></>}<button aria-label={`Remove ${item.username ? `@${item.username}` : item.label}`} onClick={() => forget(item)} className="text-muted-foreground"><X className="h-4 w-4" /></button></li>)}</ul></section>}
          {!!trending.data?.tags.length && <section className="mb-4"><h2 className="mb-2 text-sm font-semibold">Trending tags</h2>
            <div className="flex flex-wrap gap-2">{trending.data.tags.map(t => <button key={t} onClick={() => setQ(`#${t}`)} className="flex items-center gap-1 rounded-full border border-glass-border px-3 py-1.5 text-xs"><Hash className="h-3 w-3" />{t}</button>)}</div></section>}
          <h2 className="mb-2 text-sm font-semibold">Trending Reels</h2>
          <div className="grid grid-cols-3 gap-0.5">
            {trending.isLoading && Array.from({ length: 9 }).map((_, i) => <div key={i} className="vz-shimmer aspect-[9/16]" />)}
            {trending.data?.reels.map(r => (
              <Link key={r.id} to="/reels" search={{ reel: r.id }} aria-label={r.caption || "Open Reel"} className="relative aspect-[9/16] overflow-hidden bg-muted">
                <ReelFrame thumb={r.thumb} video={r.video} />
                <span className="absolute bottom-1 left-1 flex items-center gap-0.5 text-[11px] font-semibold text-primary-foreground drop-shadow"><Play className="h-3 w-3 fill-current" />{formatViews(r.views)}</span>
              </Link>
            ))}
          </div>
          {trending.isSuccess && !trending.data.reels.length && <p className="py-10 text-center text-sm text-muted-foreground">No trending Reels yet — be the first to post.</p>}
        </>
      )}
    </div>
  );
}
