import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState } from "react";
import { SponsoredVibe, SPONSOR_EVERY, useSponsoredVibes } from "@/components/vyzun/SponsoredVibe";
import { ArrowLeft, ImagePlus, MessageCircle, X } from "lucide-react";
import { REACTIONS, useVyzun, type ReactionKey } from "@/lib/vyzun-store";
import { cn } from "@/lib/utils";
import { SecretCard } from "@/components/vyzun/SecretCard";
import { CampusRadar } from "@/components/vyzun/CampusRadar";
import { PaidActionSheet, type PaidAction } from "@/components/vyzun/PaidActionSheet";
import { SendSecretPanel } from "@/components/vyzun/SendSecretPanel";
import { SuspenseReveals } from "@/components/vyzun/SuspenseReveals";
import { FeedPostMenu } from "@/components/vyzun/FeedPostMenu";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { moderateMessage } from "@/lib/message-safety.functions";
import { BLOCKED_WORDS_MESSAGE, containsBlockedWords, safetyErrorMessage } from "@/lib/safety";
import { sanitizeText, validateImageFile, validateVideoFile, validateUploadPath } from "@/lib/sanitize";
import { isHttpMediaUrl, REEL_MEDIA_BUCKET, POST_MEDIA_BUCKET, resolvePermanentMediaUrl } from "@/lib/reel-feed";
import { invalidateLocalCache } from "@/lib/local-cache";
import { Button } from "@/components/ui/button";
import { fetchVibePost, sharedVibePostKey, useVibeFeed, vibeFeedKey, type VibePage } from "@/lib/vibe-feed";
import { isRealPostId } from "@/lib/feed-post-actions";
import { shouldPrefetchFeed, videoWindow } from "@/lib/feed-pagination";
import { uploadWithProgress } from "@/lib/upload";
import { PostVideo } from "@/components/vyzun/PostVideo";
import { readableVideoDuration } from "@/lib/video-compatibility";

export const Route = createFileRoute("/secrets/")({
  validateSearch: (search: Record<string, unknown>): { to?: string; tab?: "inbox" | "feed" | "map"; post?: string } => ({
    ...(typeof search['post'] === "string" && isRealPostId(search['post']) ? { post: search['post'] } : {}),
    ...(typeof search['to'] === "string" ? { to: search['to'].replace(/^@/, "").slice(0, 30) } : {}),
    ...(search['tab'] === "inbox" || search['tab'] === "feed" || search['tab'] === "map" ? { tab: search['tab'] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "VYZUN Secrets — Anonymous Inbox, Vibe Feed & Campus Map" },
      {
        name: "description",
        content: "Get anonymous secrets, reply privately, post to the Vibe Feed and explore your campus radar map on VYZUN.",
      },
      { property: "og:title", content: "VYZUN Secrets — Anonymous Inbox, Vibe Feed & Campus Map" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Anonymous secrets that burn in 24 hours, the Vibe Feed and a live campus radar.",
      },
    ],
  }),
  component: SecretsPage,
});

function SecretsPage() {
  const { state, update } = useVyzun();
  const { to, tab: initialTab, post: sharedPostId } = Route.useSearch();
  const { session } = useVyzunSession();
  const queryClient = useQueryClient();
  const moderation = useServerFn(moderateMessage);
  const [posting, setPosting] = useState(false);
  const [creating, setCreating] = useState(false);
  const vibeFeedQuery = useVibeFeed(session?.user.id);
  const sponsors = useSponsoredVibes();
  const [activePost, setActivePost] = useState(0);
  const feedRoot = useRef<HTMLDivElement>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  // Secrets auto-expire 24h after arrival (enforced by the database); refresh each minute so expired ones drop off.
  const inbox = useQuery({ queryKey: ["secret-inbox", session?.user.id], enabled: !!session, refetchInterval: 60_000, queryFn: async () => {
    const { data, error } = await supabase.from("secret_messages").select("id,body,hint,created_at").eq("recipient_id", session?.user.id ?? "").eq("is_hidden", false).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return (data ?? []).map(m => ({ id: m.id, body: m.body, hint: m.hint, createdAt: new Date(m.created_at).getTime() }));
  } });
  const messages = session ? (inbox.data ?? []) : state.secrets;
  async function removeSecret(id: string) {
    if (session) { const { error } = await supabase.from("secret_messages").update({ is_hidden: true }).eq("id", id); if (error) { setMediaError("Could not hide this message."); return; } await inbox.refetch(); }
    else update(s => ({ secrets: s.secrets.filter(x => x.id !== id) }));
  }
  async function replySecret(id: string, text: string) {
    if (!session) { setMediaError("Sign in to send a private reply."); return; }
    if (containsBlockedWords(text)) { setMediaError(BLOCKED_WORDS_MESSAGE); return; }
    try { const safe = await moderation({ data: { body: text } }); if (!safe.allowed) { setMediaError("Please keep replies kind."); return; }
      const { error } = await supabase.from("secret_replies").insert({ message_id: id, author_id: session.user.id, body: text });
      setMediaError(error ? (safetyErrorMessage(error) ?? "Could not send reply.") : "Private reply sent.");
    } catch { setMediaError("Safety checks are unavailable. Reply was not sent."); }
  }
  const [tab, setTab] = useState<"inbox" | "feed" | "map">(initialTab ?? "inbox");
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);
  const [draft, setDraft] = useState("");
  const [anon, setAnon] = useState(true);
  const [paid, setPaid] = useState<PaidAction | null>(null);
  const [image, setImage] = useState<{ blob: File; previewUrl: string } | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (image?.previewUrl.startsWith("blob:")) URL.revokeObjectURL(image.previewUrl);
  }, [image]);

  const reacting = useRef(new Set<string>());
  async function react(id: string, key: ReactionKey) {
    if (!session) { setMediaError("Sign in to react to posts."); return; }
    if (reacting.current.has(id)) return;
    reacting.current.add(id);
    const cacheKey = vibeFeedKey(session.user.id);
    await queryClient.cancelQueries({ queryKey: cacheKey });
    const before = queryClient.getQueryData<InfiniteData<VibePage>>(cacheKey);
    const previous = before?.pages.flatMap(page => page.items).find(post => post.id === id)?.mine;
    const next = previous === key ? null : key;
    queryClient.setQueryData<InfiniteData<VibePage>>(cacheKey, data => data ? { ...data, pages: data.pages.map(page => ({ ...page, items: page.items.map(post => {
      if (post.id !== id) return post;
      const reactions = { ...post.reactions };
      if (previous) reactions[previous] = Math.max(0, reactions[previous] - 1);
      if (next) reactions[next] += 1;
      return { ...post, mine: next, reactions };
    }) })) } : data);
    try {
      const { error } = next ? await supabase.from("feed_reactions").upsert({ post_id: id, user_id: session.user.id, reaction: next }, { onConflict: "post_id,user_id" }) : await supabase.from("feed_reactions").delete().eq("post_id", id).eq("user_id", session.user.id);
      if (error) throw error;
    } catch { queryClient.setQueryData(cacheKey, before); setMediaError("Reaction could not be saved."); }
    finally { reacting.current.delete(id); }
  }

  async function pickImage(file: File | undefined) {
    setMediaError(null);
    if (!file) return;
    const problem = file.type.startsWith("video/") ? validateVideoFile(file) : validateImageFile(file);
    if (problem) { setMediaError(problem); return; }
    if (file.type.startsWith("video/")) {
      try { await readableVideoDuration(file); }
      catch (error) { setMediaError(error instanceof Error ? error.message : "That video cannot play."); return; }
    }
    setImage({ blob: file, previewUrl: URL.createObjectURL(file) });
  }

  async function post() {
    const body = sanitizeText(draft, 500);
    if (!body && !image) return;
    if (!session) { setMediaError("Sign in to publish a confession."); return; }
    if (body && containsBlockedWords(body)) { setMediaError(BLOCKED_WORDS_MESSAGE); return; }
    if (posting) return;
    setPosting(true);
    setUploadProgress(0);
    let uploadedPath: string | null = null;
    let uploadedBucket = POST_MEDIA_BUCKET;
    let postId = "";
    let uploadedImageUrl: string | null = null;
    let uploadedVideoUrl: string | null = null;
    try {
      if (body) {
        const safe = await moderation({ data: { body } });
        if (!safe.allowed) { setMediaError("Bullying or hate speech is prohibited."); return; }
      }
      const id = crypto.randomUUID();
      if (image) {
        const video = image.blob.type.startsWith("video/");
        uploadedBucket = video ? REEL_MEDIA_BUCKET : POST_MEDIA_BUCKET;
        const ext = image.blob.type.split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "") || "bin";
        // Anonymous media lives under anon/ with a random name, so its link never carries the uploader's id.
        const folder = anon ? "anon" : session.user.id;
        const path = `${folder}/${anon ? crypto.randomUUID() : id}.${ext}`;
        if (!validateUploadPath(folder, path)) throw new Error("Invalid upload path.");
        await uploadWithProgress(uploadedBucket, path, image.blob, setUploadProgress);
        uploadedPath = path;
        const resolved = await resolvePermanentMediaUrl(uploadedBucket, path);
        if (!isHttpMediaUrl(resolved)) throw new Error("Could not prepare the media link.");
        if (video) uploadedVideoUrl = resolved;
        else uploadedImageUrl = resolved;
      }
      const { data: saved, error } = await supabase
        .from("vibe_feed")
        .insert({ id, author_id: session.user.id, body, image_url: uploadedImageUrl, video_url: uploadedVideoUrl, media_path: uploadedPath, media_bucket: uploadedPath ? uploadedBucket : null, is_anonymous: anon, moderation_state: "clean" })
        .select("id")
        .single();
      if (error || !saved) { setMediaError(safetyErrorMessage(error) ?? "Post could not be published."); return; }
      postId = saved.id;
    }
    catch { setMediaError("Could not publish right now. Please try again."); return; }
    finally { if (!postId && uploadedPath) await supabase.storage.from(uploadedBucket).remove([uploadedPath]); setPosting(false); }
    const createdPost = {
      id: postId,
      author: anon ? "anon" : state.profile.username,
      anonymous: anon,
      body,
      image: uploadedImageUrl,
      video: uploadedVideoUrl,
      createdAt: Date.now(),
      reactions: { vibe: 0, curious: 0, savage: 0, lol: 0 },
      mine: null as ReactionKey | null,
      saved: false,
      own: true,
    };
    invalidateLocalCache("vibe-feed");
    void queryClient.invalidateQueries({ queryKey: ["profile-posts"] });
    queryClient.setQueryData<InfiniteData<VibePage>>(vibeFeedKey(session.user.id), data => data ? { ...data, pages: data.pages.map((page, i) => i === 0 ? { ...page, items: [createdPost, ...page.items.filter(p => p.id !== postId)] } : page) } : { pages: [{ items: [createdPost], nextCursor: undefined }], pageParams: [null] });
    void queryClient.invalidateQueries({ queryKey: vibeFeedKey(session.user.id), refetchType: "none" });
    setDraft("");
    setImage(null);
    setMediaError(null);
    setCreating(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  // A post opened from a shared link is shown first, once, above the regular feed.
  const sharedPost = useQuery({ queryKey: sharedVibePostKey(sharedPostId ?? "", session?.user.id), enabled: !!sharedPostId, staleTime: 60_000, queryFn: () => fetchVibePost(sharedPostId ?? "", session?.user.id) });
  const pagedFeed = vibeFeedQuery.data?.pages.flatMap(page => page.items) ?? [];
  const shared = sharedPostId ? sharedPost.data ?? null : null;
  const mergedFeed = shared ? [shared, ...pagedFeed.filter(post => post.id !== shared.id)] : pagedFeed;
  useEffect(() => {
    if (tab !== "feed") return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.65) continue;
        const index = Number((entry.target as HTMLElement).dataset['feedIndex']);
        setActivePost(index);
        if (shouldPrefetchFeed(index, mergedFeed.length) && vibeFeedQuery.hasNextPage && !vibeFeedQuery.isFetchingNextPage && !vibeFeedQuery.isFetchNextPageError) void vibeFeedQuery.fetchNextPage();
      }
    }, { threshold: 0.65 });
    feedRoot.current?.querySelectorAll("[data-feed-index]").forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [tab, mergedFeed.length, vibeFeedQuery.hasNextPage, vibeFeedQuery.isFetchingNextPage, vibeFeedQuery.isFetchNextPageError, vibeFeedQuery.fetchNextPage]);

  return (
      <div className="pb-28">
      <header className="app-chrome sticky top-0 z-30 px-5 py-4">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            <span aria-hidden>👻 </span>SECRETS
          </h1>
          <div className="flex items-center gap-2">
          <Link to="/messages" aria-label="Open messages" className="bg-gradient-vyzun grid h-11 w-11 place-items-center rounded-xl text-primary-foreground shadow-[var(--glow-neon)]"><MessageCircle className="h-5 w-5" /></Link>
          </div>
        </div>
        <div className="glass-surface mt-4 grid grid-cols-3 gap-1 rounded-2xl p-1">
          {(
            [
              ["inbox", "Anonymous Inbox"],
              ["feed", "Vibe Feed"],
              ["map", "Campus Map"],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={cn(
                "rounded-xl py-2 text-xs font-semibold text-muted-foreground transition-colors",
                tab === t && "bg-gradient-vyzun text-primary-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-lg px-5">
        {tab === "inbox" && (
          <section className="space-y-3">
            <SendSecretPanel username={state.profile.username} initialTo={to ?? ""} />
            {inbox.isLoading && session && <p role="status" className="text-sm text-muted-foreground">Loading inbox…</p>}
            {inbox.isError && <p role="alert" className="text-sm text-destructive">Inbox could not be loaded.</p>}
            {messages.length === 0 && !inbox.isLoading && (
              <div className="glass-card p-6 text-center">
                <p className="text-sm text-muted-foreground">No secrets yet. Share your link to get anonymous notes.</p>
              </div>
            )}
            {messages.map((m) => (
              <SecretCard
                key={m.id}
                message={m}
                onPay={setPaid}
                onReply={(text) => void replySecret(m.id, text)}
                onDelete={() => void removeSecret(m.id)}
              />
            ))}
          </section>
        )}

        {tab === "map" && <CampusRadar onPay={setPaid} />}


        {tab === "feed" && (
          <section>
            <div className={creating ? "vz-fullscreen vz-post-creator fixed inset-0 z-[65] flex h-dvh flex-col overflow-y-auto bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" : "glass-card p-4"}>
              {creating && <header className="mb-4 flex items-center gap-3"><Button variant="ghost" size="icon" aria-label="Back" onClick={() => setCreating(false)}><ArrowLeft /></Button><h2 className="font-display text-lg font-semibold">New Post</h2></header>}
              <p className="mb-3 text-xs leading-relaxed text-muted-foreground">🔒 Protected by AI moderation. Bullying or hate speech is strictly prohibited.</p>
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, 500))}
                rows={3}
                placeholder="Share a secret, confession or vibe…"
                onFocus={() => setCreating(true)}
                aria-label="New Vibe Feed post"
                className="block w-full resize-none bg-transparent px-4 py-3 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
              />

              {image && (
                <div className="relative mt-2 overflow-hidden rounded-xl border border-glass-border">
                  {image.blob.type.startsWith("video/") ? <video src={image.previewUrl} controls playsInline preload="metadata" className="max-h-56 w-full object-contain" /> : <img src={image.previewUrl} alt="Attached photo preview" className="max-h-56 w-full object-contain" />}
                  <button
                    onClick={() => {
                      setImage(null);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                    aria-label="Remove photo"
                    className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-glass-border bg-background/80 tap active:tap-active"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {mediaError && <p className="mt-2 text-xs text-destructive">{mediaError}</p>}

              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => pickImage(e.target.files?.[0])}
              />

              <div className={cn("flex min-w-0 items-center gap-2", creating ? "sticky bottom-0 mt-auto bg-background pt-4" : "mt-2")}>
                <button
                  onClick={() => setAnon((a) => !a)}
                  className={cn(
                    "min-w-0 truncate rounded-full border border-glass-border px-3 py-1.5 text-xs tap active:tap-active",
                    anon && "bg-gradient-vyzun text-primary-foreground",
                  )}
                >
                  {anon ? "Anonymous" : `@${state.profile.username}`}
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  aria-label="Attach photo or video"
                  title="Attach photo or video"
                  className="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-glass-border text-cyan tap active:tap-active"
                >
                  <ImagePlus className="h-5 w-5" />
                </button>
                <button
                  onClick={post}
                  disabled={posting || (!draft.trim() && !image)}
                  className="shrink-0 rounded-full bg-gradient-brand px-6 py-3 text-sm font-semibold text-primary-foreground tap active:tap-active disabled:opacity-50"
                >
                  {posting ? uploadProgress > 0 ? `Uploading ${Math.round(uploadProgress * 100)}%` : "Publishing…" : "Post"}
                </button>
              </div>
            </div>


            <div ref={feedRoot} className="mt-4 space-y-3">
              {vibeFeedQuery.isLoading && <p role="status">Loading posts…</p>}
              {sharedPostId && sharedPost.isSuccess && !sharedPost.data && <p role="status" className="text-sm text-muted-foreground">The shared post is no longer available.</p>}
              {vibeFeedQuery.isError && <Button onClick={() => void vibeFeedQuery.refetch()}>Retry loading posts</Button>}
              {mergedFeed.map((p, index) => (<Fragment key={p.id}>
                {index > 0 && index % SPONSOR_EVERY === 0 && sponsors.data?.length ? <SponsoredVibe vibe={sponsors.data[(index / SPONSOR_EVERY - 1) % sponsors.data.length]!} /> : null}
                <article data-feed-index={index} className="vibe-feed-item glass-card p-4">
                  <div className="flex min-w-0 items-center justify-between gap-2"><p className="min-w-0 truncate text-xs text-muted-foreground">
                    {p.anonymous ? "Anonymous" : `@${p.author}`}{p.id === shared?.id && " · Shared post"}
                  </p><FeedPostMenu post={p} /></div>
                  {p.body && <p className="mt-1.5 text-sm">{p.body}</p>}
                  {p.image && (
                    <img
                      src={p.image}
                      alt="Vibe Feed attachment"
                      loading="lazy"
                      className="mt-3 max-h-80 w-full rounded-xl border border-glass-border object-cover"
                    />
                  )}
                  {p.video && (videoWindow(index, activePost) !== "poster" && !creating && !image ? <PostVideo src={p.video} active={index === activePost} /> : <div className="mt-3 aspect-video bg-muted" aria-label="Video post" />)}
                  {p.anonymous && <SuspenseReveals kind="post" targetId={p.id} onPay={setPaid} />}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {REACTIONS.map((r) => (
                      <button
                        key={r.key}
                        onClick={() => void react(p.id, r.key)}
                        aria-label={r.label}
                        className={cn(
                          "flex items-center gap-1 rounded-full border border-glass-border px-2.5 py-1 text-xs tap active:tap-active",
                          p.mine === r.key && "bg-gradient-vyzun text-primary-foreground",
                        )}
                      >
                        <span aria-hidden>{r.emoji}</span>
                        {p.reactions[r.key]}
                      </button>
                    ))}
                  </div>
                </article>
              </Fragment>))}
              {vibeFeedQuery.isFetchingNextPage && <p role="status">Loading more posts…</p>}
              {vibeFeedQuery.isFetchNextPageError && <Button onClick={() => void vibeFeedQuery.fetchNextPage()}>Retry loading more posts</Button>}
            </div>
          </section>
        )}
      </main>
      {mediaError && tab === "inbox" && <p role="status" className="mx-auto max-w-lg px-5 pt-3 text-sm text-muted-foreground">{mediaError}</p>}

      <PaidActionSheet action={paid} onClose={() => setPaid(null)} />
    </div>
  );
}
