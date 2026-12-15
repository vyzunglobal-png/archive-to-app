import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Disc3, Music2, Pause, Play, Video } from "lucide-react";
import { BackButton } from "@/components/vyzun/BackButton";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { signMedia } from "@/lib/reel-feed";
import { sanitizeText } from "@/lib/sanitize";

function safeHttps(raw: unknown): string | undefined {
  return typeof raw === "string" && /^https:\/\/.{4,500}$/i.test(raw.trim()) ? raw.trim() : undefined;
}

export const Route = createFileRoute("/audio")({
  validateSearch: (search: Record<string, unknown>) => {
    const song = typeof search["song"] === "string" ? sanitizeText(search["song"], 120) : "";
    const artist = typeof search["artist"] === "string" ? sanitizeText(search["artist"], 120) : undefined;
    const cover = safeHttps(search["cover"]);
    const preview = safeHttps(search["preview"]);
    return {
      song,
      ...(artist ? { artist } : {}),
      ...(cover ? { cover } : {}),
      ...(preview ? { preview } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Audio Track — VYZUN Reels" },
      { name: "description", content: "Listen to this track and watch every VYZUN Reel using this sound." },
      { property: "og:title", content: "Audio Track — VYZUN Reels" },
      { property: "og:description", content: "Listen to this track and watch every VYZUN Reel using this sound." },
      { property: "og:type", content: "music.song" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AudioTrackPage,
});

function AudioTrackPage() {
  const { song, artist, cover, preview } = Route.useSearch();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const trackReels = useQuery({
    queryKey: ["audio-reels", song.toLowerCase()],
    enabled: song.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const cleanSong = song.replace(/[%_]/g, "");
      const { data, error } = await supabase
        .from("reels")
        .select("id,caption,video_url,thumbnail_url,video_path,cover_path,media_bucket,cover_bucket,views_count,song_title,artist_name,cover_art,audio_preview_url")
        .eq("is_published", true)
        .eq("moderation_state", "approved")
        .eq("visibility", "public")
        .or(`song_title.ilike.${cleanSong},audio_label.ilike.%${cleanSong}%`)
        .order("views_count", { ascending: false })
        .limit(36);
      if (error) throw error;
      return signMedia(data ?? []);
    },
  });

  const first = trackReels.data?.[0];
  const resolvedArtist = artist ?? first?.artist_name ?? "VYZUN Audio";
  const resolvedCover = cover ?? first?.cover_art ?? undefined;
  const resolvedPreview = preview ?? first?.audio_preview_url ?? undefined;

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  function togglePreview() {
    if (!resolvedPreview) return;
    if (!audioRef.current) {
      const el = new Audio(resolvedPreview);
      el.ontimeupdate = () => {
        if (el.duration > 0) setProgress(el.currentTime / el.duration);
      };
      el.onended = () => { setPlaying(false); setProgress(0); };
      audioRef.current = el;
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      void audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 pb-28 pt-[max(12px,env(safe-area-inset-top))]">
      <header className="flex items-center gap-3 py-3">
        <BackButton />
        <h1 className="font-display truncate text-lg font-semibold">Audio</h1>
      </header>

      <section className="glass-card mt-2 flex items-center gap-4 p-4">
        <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-cyan bg-gradient-vyzun">
          {resolvedCover ? (
            <img src={resolvedCover} alt={song || "Track cover"} className={`h-full w-full object-cover ${playing ? "rv-vinyl-spin" : ""}`} />
          ) : (
            <Disc3 className={`h-10 w-10 text-primary-foreground ${playing ? "rv-vinyl-spin" : ""}`} />
          )}
          <span aria-hidden className="absolute h-4 w-4 rounded-full border-2 border-background bg-background/90" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="truncate font-display text-lg font-bold">{song || "Original Audio"}</h2>
          <p className="truncate text-sm text-muted-foreground">{resolvedArtist}</p>
          <p className="text-xs text-cyan">{trackReels.data ? `${trackReels.data.length} ${trackReels.data.length === 1 ? "Reel" : "Reels"}` : "Loading Reels…"}</p>
        </div>
        {resolvedPreview && (
          <Button onClick={togglePreview} aria-label={playing ? "Pause preview" : "Play 30 second preview"} className="bg-gradient-brand h-11 w-11 shrink-0 rounded-full p-0 text-primary-foreground">
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </Button>
        )}
      </section>

      {resolvedPreview && (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="bg-gradient-brand h-full transition-[width] duration-150" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      <section className="mt-6">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
          <Music2 className="h-4 w-4 text-cyan" />
          Reels with this audio
        </h3>
        {trackReels.isLoading && (
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="vz-shimmer aspect-[9/16] rounded-md" />)}
          </div>
        )}
        {trackReels.isError && <p className="py-8 text-center text-sm text-destructive">Couldn’t load Reels for this audio.</p>}
        {trackReels.isSuccess && trackReels.data.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
            <Video className="h-8 w-8 text-cyan" />
            <p className="text-sm">No public Reels use this track yet.</p>
            <Button asChild className="bg-gradient-vyzun"><Link to="/reels" search={{}}>Back to Reels</Link></Button>
          </div>
        )}
        {!!trackReels.data?.length && (
          <div className="grid grid-cols-3 gap-1">
            {trackReels.data.map(r => (
              <Link key={r.id} to="/reels" search={{ reel: r.id }} aria-label={r.caption || "Open Reel"} className="relative aspect-[9/16] overflow-hidden rounded-md bg-muted">
                {r.thumbnail_url ? (
                  <img src={r.thumbnail_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                ) : r.video_url ? (
                  <video src={r.video_url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : (
                  <span className="bg-gradient-brand grid h-full place-items-center text-primary-foreground"><Play className="h-5 w-5" /></span>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}