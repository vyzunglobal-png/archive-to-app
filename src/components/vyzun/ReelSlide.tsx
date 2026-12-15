import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SafetyMenu } from "./SafetyMenu";
import { Link } from "@tanstack/react-router";
import { BadgeCheck, Disc3, Flame, Heart, MessageCircle, MoreHorizontal, Pause, Play, Send, ShoppingBag, Swords, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useVibeState } from "@/lib/social";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { useT } from "@/lib/vyzun-store";
import { prefetchProfile } from "@/lib/prefetch";

export type SlideReel = {
  id: string;
  creator_id: string;
  caption: string;
  hashtags: string[];
  video_url: string | null;
  thumbnail_url: string | null;
  audio_label: string | null;
  song_title?: string | null;
  artist_name?: string | null;
  cover_art?: string | null;
  audio_preview_url?: string | null;
  creator?: { username: string; avatar_url: string | null; is_verified: boolean } | undefined;
};

export type SlideAction = "mute" | "unmute" | "forceMute" | "like" | "fire" | "comments" | "share" | "battle" | "vibe" | "products" | "active" | "manage";
/** Strict 3-video DOM window: play = currentIndex, preload = currentIndex + 1, prev = currentIndex - 1, poster = unmounted. */
export type SlideMedia = "play" | "preload" | "prev" | "poster";

type Props = {
  reel: SlideReel;
  liked: boolean;
  likeCount: string;
  commentCount: string;
  fireCount: string;
  shareCount: string;
  fired: boolean;
  vibing: boolean;
  muted: boolean;
  media: SlideMedia;
  isOwn: boolean;
  onAction: (action: SlideAction, reel: SlideReel, force?: boolean) => void;
};

const DOUBLE_TAP_MS = 260;

/** Pause every other <video> in the DOM so only the active viewport Reel plays. */
function pauseOtherVideos(except: HTMLVideoElement | null): void {
  if (typeof document === "undefined") return;
  document.querySelectorAll("video").forEach((el) => {
    if (el !== except && !el.paused) el.pause();
  });
}

/**
 * Dedicated mounted video element for the 3-video virtualized window.
 * Calls load() cleanly on mount/src change and releases decoder RAM ONLY on true unmount
 * (when leaving the 3-video window), never during preload -> play transitions.
 */
function ReelVideo({
  videoRef,
  src,
  poster,
  muted,
  preload,
  shouldPlay,
  onBuffering,
  onPlaying,
  onError,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  src: string | null;
  poster: string | null;
  muted: boolean;
  preload: "auto" | "metadata";
  shouldPlay: boolean;
  onBuffering: (buffering: boolean) => void;
  onPlaying: () => void;
  onError: () => void;
}) {
  // Always (re)attach the source here: the cleanup strips it to free the decoder, and React
  // will not re-add an unchanged src prop when the same element is re-attached.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playsInline = true;
    v.setAttribute("webkit-playsinline", "true");
    if (src) {
      if (v.getAttribute("src") !== src) v.setAttribute("src", src);
      v.load();
    }
    return () => {
      v.pause();
      v.removeAttribute("src");
      v.load();
    };
  }, [src, videoRef]);

  return (
    <video
      ref={videoRef}
      src={src ?? undefined}
      poster={poster ?? undefined}
      muted={muted}
      loop
      autoPlay={shouldPlay}
      playsInline
      preload={preload}
      disablePictureInPicture
      onWaiting={() => { if (shouldPlay) onBuffering(true); }}
      onStalled={() => { if (shouldPlay) onBuffering(true); }}
      onCanPlay={() => {
        onBuffering(false);
        const v = videoRef.current;
        if (shouldPlay && v?.paused) {
          void v.play().catch(() => {
            if (!v.muted) {
              v.muted = true;
              void v.play().catch(() => undefined);
            }
          });
        }
      }}
      onPlaying={() => { onBuffering(false); onPlaying(); }}
      onError={() => { onBuffering(false); onError(); }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/** One full-screen 9:16 reel: tap to play/pause, double-tap for a neon heart burst. */
export const ReelSlide = memo(function ReelSlide({ reel, liked, likeCount, commentCount, fireCount, shareCount, fired, vibing, muted, media, isOwn, onAction }: Props) {
  const { session, profile } = useVyzunSession();
  const queryClient = useQueryClient();
  const connection = useVibeState(session?.user.id, reel.creator_id, media !== "poster");
  const t = useT();
  const avatar = isOwn ? profile?.avatar_url ?? reel.creator?.avatar_url : reel.creator?.avatar_url;
  const onToggleMute = () => onAction("mute", reel);
  const onLike = (force?: boolean) => onAction("like", reel, force);
  const onFire = () => onAction("fire", reel);
  const onComments = () => onAction("comments", reel);
  const onShare = () => onAction("share", reel);
  const onBattle = () => onAction("battle", reel);
  const onVibeWith = () => {
    if (!session) { onAction("vibe", reel); return; }
    if (!connection.toggle.isPending) connection.toggle.mutate(!connection.vibing);
  };
  const onProducts = () => onAction("products", reel);
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const songAudio = useRef<HTMLAudioElement>(null);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [paused, setPaused] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  useEffect(() => setMediaError(false), [reel.video_url]);
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const [hearts, setHearts] = useState<{ id: number; x: number; y: number }[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [fire, setFire] = useState(false);
  const [bloom, setBloom] = useState<Record<string, number>>({});
  const pop = (k: string) => setBloom(b => ({ ...b, [k]: (b[k] ?? 0) + 1 }));

  // Dedicated IntersectionObserver (threshold: 0.65) to detect active viewport Reel cleanly.
  const [inView, setInView] = useState(false);
  const wasInView = useRef(false);
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      const visible = !!entry?.isIntersecting && entry.intersectionRatio >= 0.65;
      setInView(visible);
      if (visible) onAction("active", reel);
    }, { threshold: 0.65 });
    io.observe(el);
    return () => io.disconnect();
  }, [onAction, reel]);

  // Play only the on-screen Reel; the buffered next one waits at frame 0.
  const shouldPlay = media === "play" && inView;
  const hasSongTrack = !!reel.audio_preview_url;
  useEffect(() => {
    const v = video.current;
    if (!v) {
      if (!shouldPlay) wasInView.current = false;
      return;
    }
    if (shouldPlay) {
      pauseOtherVideos(v);
      if (!wasInView.current) {
        try { v.currentTime = 0; } catch { /* ignore unready seek */ }
        wasInView.current = true;
      }
      v.playsInline = true;
      v.setAttribute("webkit-playsinline", "true");
      v.muted = muted || hasSongTrack;
      void v.play().then(() => setPaused(false)).catch(() => {
        // Browser blocked unmuted autoplay: fall back to muted autoplay and show unmute cue.
        v.muted = true;
        if (!muted) onAction("forceMute", reel);
        void v.play().then(() => setPaused(false)).catch(() => setPaused(true));
      });
    } else {
      wasInView.current = false;
      v.pause();
      setBuffering(false);
    }
  }, [shouldPlay, media, muted, hasSongTrack, onAction, reel]);

  // Keep selected song track synced with Reel playback and mute toggle.
  useEffect(() => {
    const a = songAudio.current;
    if (!a || !hasSongTrack) return;
    a.muted = muted;
    if (shouldPlay && !paused) {
      void a.play().catch(() => undefined);
    } else {
      a.pause();
      if (!shouldPlay) a.currentTime = 0;
    }
  }, [shouldPlay, paused, muted, hasSongTrack, media]);

  useEffect(() => () => { if (tapTimer.current) clearTimeout(tapTimer.current); }, []);

  function togglePlay() {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      void v.play().then(() => { setPaused(false); setFlash("play"); }).catch(() => undefined);
      if (songAudio.current && hasSongTrack) void songAudio.current.play().catch(() => undefined);
    } else {
      v.pause();
      songAudio.current?.pause();
      setPaused(true);
      setFlash("pause");
    }
    window.setTimeout(() => setFlash(null), 400);
  }

  function onStageTap(e: PointerEvent<HTMLDivElement>) {
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      lastTap.current = 0;
      const heart = { id: now, x: e.clientX - rect.left, y: e.clientY - rect.top };
      setHearts(items => [...items, heart]);
      window.setTimeout(() => setHearts(items => items.filter(item => item.id !== heart.id)), 850);
      onLike(true);
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(togglePlay, DOUBLE_TAP_MS);
  }

  const trackTitle = reel.song_title?.trim() || reel.audio_label?.trim() || `Original audio · @${reel.creator?.username ?? "creator"}`;
  const audio = reel.song_title?.trim()
    ? `${reel.song_title.trim()}${reel.artist_name?.trim() ? ` · ${reel.artist_name.trim()}` : ""}`
    : trackTitle;
  const preloadAttr = media === "play" || media === "preload" ? "auto" : "metadata";

  return (
    <section ref={section} id={`reel-${reel.id}`} className="rv-slide-gpu relative h-[100dvh] w-full snap-start snap-always overflow-hidden">
      {media !== "poster"
        ? <ReelVideo
            videoRef={video}
            src={reel.video_url}
            poster={reel.thumbnail_url}
            muted={muted || hasSongTrack}
            preload={preloadAttr}
            shouldPlay={shouldPlay}
            onBuffering={setBuffering}
            onPlaying={() => setPaused(false)}
            onError={() => setMediaError(true)}
          />
        : reel.thumbnail_url ? <img src={reel.thumbnail_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" /> : null}
      {media !== "poster" && hasSongTrack && (
        <audio ref={songAudio} src={reel.audio_preview_url ?? undefined} loop muted={muted} preload={preloadAttr} />
      )}
      {buffering && media === "play" && <div aria-hidden className="rv-buffer-pulse pointer-events-none absolute inset-0 z-[5]" />}
      <div className="rv-scrim pointer-events-none absolute inset-x-0 bottom-0 h-3/5" />

      <div className="absolute inset-0" onPointerUp={onStageTap} onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); togglePlay(); } }} role="button" aria-label={paused ? "Play Reel" : "Pause Reel"} tabIndex={0} />
      {mediaError && media === "play" && <div role="alert" className="absolute inset-0 z-10 m-auto flex h-fit max-w-sm flex-col items-center gap-3 bg-background/90 p-5 text-center"><p>This video cannot play in this browser. Try a compatible browser or an H.264 MP4 upload.</p><Button variant="outline" onClick={() => { setMediaError(false); video.current?.load(); }}>Retry video</Button></div>}
      {flash && <span key={flash + String(paused)} aria-hidden className={cn("rv-mini-play pointer-events-none absolute inset-0 m-auto", flash === "play" && "rv-mini-play-fade")}>{flash === "pause" ? <Pause /> : <Play />}</span>}
      {paused && !flash && <span aria-hidden className="rv-mini-play pointer-events-none absolute inset-0 m-auto"><Play /></span>}
      {hearts.map(h => <Heart key={h.id} aria-hidden className="rv-heart-burst pointer-events-none absolute h-28 w-28 fill-current" style={{ left: h.x - 56, top: h.y - 56 }} />)}
      {fire && <span aria-hidden className="fire-burst pointer-events-none absolute inset-0 m-auto grid h-28 w-28 place-items-center text-6xl">🔥</span>}

      {muted && shouldPlay && !paused && (
        <button
          type="button"
          onClick={() => onAction("unmute", reel)}
          aria-label="Tap to unmute"
          className="rv-audio absolute left-3 top-[calc(max(10px,env(safe-area-inset-top))+56px)] z-10 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold active:scale-95"
        >
          <VolumeX className="h-3.5 w-3.5" />
          <span>Tap to unmute</span>
        </button>
      )}

      <button onClick={onToggleMute} aria-label={muted ? "Turn sound on" : "Mute"} className="rv-audio absolute right-3 top-[calc(max(10px,env(safe-area-inset-top))+56px)] z-10 grid h-9 w-9 place-items-center rounded-full">
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>

      {isOwn
        ? <button onClick={() => onAction("manage", reel)} aria-label="Reel options" className="rv-audio absolute right-3 top-[calc(max(10px,env(safe-area-inset-top))+102px)] z-10 grid h-9 w-9 place-items-center rounded-full"><MoreHorizontal className="h-4 w-4" /></button>
        : <SafetyMenu userId={reel.creator_id} username={reel.creator?.username} reelId={reel.id} triggerClassName="rv-audio absolute right-3 top-[calc(max(10px,env(safe-area-inset-top))+102px)] z-10 h-9 w-9 rounded-full border-0" />}

      <svg width="0" height="0" className="absolute" aria-hidden><defs><linearGradient id="vz-brand-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" style={{ stopColor: "var(--vz-brand-cyan)" }} /><stop offset="50%" style={{ stopColor: "var(--vz-brand-purple)" }} /><stop offset="100%" style={{ stopColor: "var(--vz-brand-pink)" }} /></linearGradient></defs></svg>
      <aside className="absolute bottom-24 right-2 z-20 flex flex-col items-center gap-2" aria-label="Reel actions">
        <div className="flex flex-col items-center gap-0.5">
          <button className={cn("rv-pill", bloom["like"] && "vz-pop")} aria-label="Like" aria-pressed={liked} key={`like-${bloom["like"] ?? 0}`} onClick={() => { pop("like"); onLike(); }}><Heart /></button>
          <span className="rv-pill-count">{likeCount}</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button className={cn("rv-pill", bloom["fire"] && "vz-pop")} aria-label="Vibe fire reaction" aria-pressed={fired} key={`fire-${bloom["fire"] ?? 0}`} onClick={() => { pop("fire"); if (!fired) { setFire(true); window.setTimeout(() => setFire(false), 800); } onFire(); }}><Flame /></button>
          <span className="rv-pill-count">{fireCount}</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button className={cn("rv-pill", bloom["comments"] && "vz-pop")} aria-label="Comments" key={`comments-${bloom["comments"] ?? 0}`} onClick={() => { pop("comments"); onComments(); }}><MessageCircle /></button>
          <span className="rv-pill-count">{commentCount}</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button className={cn("rv-pill", bloom["share"] && "vz-pop")} aria-label="Share" key={`share-${bloom["share"] ?? 0}`} onClick={() => { pop("share"); onShare(); }}><Send /></button>
          <span className="rv-pill-count">{shareCount}</span>
        </div>
        {!isOwn && <button className={cn("rv-pill", bloom["battle"] && "vz-pop")} aria-label="Aura Battle" key={`battle-${bloom["battle"] ?? 0}`} onClick={() => { pop("battle"); onBattle(); }}><Swords /></button>}
      </aside>

      <div className="absolute inset-x-0 bottom-24 z-10 space-y-2 pl-4 pr-16">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link to="/profile" search={{ u: reel.creator?.username }} onPointerDown={() => prefetchProfile(queryClient, reel.creator?.username)} aria-label={`Open @${reel.creator?.username ?? "creator"}'s profile`} className="rv-avatar h-11 w-11 shrink-0 active:scale-95">
            <Avatar className="rv-avatar-inner">
              <AvatarImage src={avatar ?? undefined} alt={`@${reel.creator?.username ?? "creator"}`} className="object-cover" />
              <AvatarFallback className="rounded-none bg-gradient-vyzun text-base font-bold text-primary-foreground">{(reel.creator?.username ?? (isOwn ? profile?.username : undefined) ?? "creator").replace(/^@/, "").charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
          </Link>
          <Link to="/profile" search={{ u: reel.creator?.username }} onPointerDown={() => prefetchProfile(queryClient, reel.creator?.username)} className="rv-text flex min-w-0 items-center gap-1 text-sm font-bold">
            <span className="truncate">@{reel.creator?.username ?? "creator"}</span>
            {reel.creator?.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-cyan" />}
          </Link>
          {!isOwn && (
            <Button
              onClick={onVibeWith}
              disabled={connection.toggle.isPending}
              aria-pressed={connection.vibing}
              className="rv-vibe h-8 shrink-0 rounded-full px-3 text-xs font-bold"
            >
              {connection.vibing ? `✓ ${t("profile.vibing")}` : `+ ${t("social.vibeWith")}`}
            </Button>
          )}
        </div>
        {(reel.caption || reel.hashtags.length > 0) && (
          <button onClick={() => setExpanded(v => !v)} className="rv-text block w-full text-left text-sm" aria-expanded={expanded}>
            <span className={cn(!expanded && "line-clamp-2")}>
              {reel.caption}{" "}
              {reel.hashtags.map(tag => <span key={tag} className="rv-hashtag font-semibold">{tag.startsWith("#") ? tag : `#${tag}`} </span>)}
            </span>
            {!expanded && <span className="text-xs font-semibold opacity-80">more</span>}
          </button>
        )}
        <div className="flex items-center gap-2">
          <Link
            to="/audio"
            search={{
              song: trackTitle,
              ...(reel.artist_name ? { artist: reel.artist_name } : {}),
              ...(reel.cover_art ? { cover: reel.cover_art } : {}),
              ...(reel.audio_preview_url ? { preview: reel.audio_preview_url } : {}),
            }}
            aria-label={`Open audio ${audio}`}
            className="rv-audio flex min-w-0 max-w-[74%] items-center gap-2 overflow-hidden rounded-full py-1 pl-1.5 pr-3 text-xs active:scale-95"
          >
            <span className="relative grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded-full border border-cyan/70 bg-gradient-vyzun">
              {reel.cover_art ? (
                <img src={reel.cover_art} alt="" className={cn("h-full w-full object-cover", shouldPlay && !paused && "rv-vinyl-spin")} />
              ) : (
                <Disc3 className={cn("h-3.5 w-3.5 text-primary-foreground", shouldPlay && !paused && "rv-vinyl-spin")} />
              )}
            </span>
            <span className="min-w-0 overflow-hidden"><span className="rv-marquee"><span>{audio}</span><span aria-hidden>{audio}</span></span></span>
            <span aria-hidden className="rv-eq flex h-3 shrink-0 items-end gap-0.5"><span /><span /><span /><span /></span>
          </Link>
          <button onClick={onProducts} aria-label="Creator picks" className="rv-audio grid h-8 w-8 shrink-0 place-items-center rounded-full"><ShoppingBag className="h-4 w-4" /></button>
        </div>
      </div>
    </section>
  );
});
