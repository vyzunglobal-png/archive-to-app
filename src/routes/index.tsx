import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Heart, Sparkles, Wand2 } from "lucide-react";
import { AppHeader } from "@/components/vyzun/AppHeader";
import { AuraCardModal } from "@/components/vyzun/AuraCardModal";
import { DailyAuraBanner } from "@/components/vyzun/DailyAuraBanner";
import { CrushMatcher } from "@/components/vyzun/CrushMatcher";
import { useT, useVyzun, type AuraCard } from "@/lib/vyzun-store";
import { cn } from "@/lib/utils";
import { getLiveVibe } from "@/lib/aura-daily";
import { analyzePortraitPalette, DEFAULT_PALETTE, type AuraColor } from "@/lib/aura-palette";
import { useAuraDaily, useMorningAuraRitual } from "@/lib/use-aura-daily";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { scanAura } from "@/lib/aura-scan.functions";
import { rarityFor } from "@/lib/aura-rarity";
import { useVyzunSession } from "@/hooks/use-vyzun-session";

/** Starter card until the first face scan; the daily engine still varies it by day and activity. */
function baseCard(username: string): AuraCard {
  return {
    id: `daily-${username}`,
    mode: "future",
    score: 80,
    rarity: "Epic",
    percentile: 20,
    headline: "Neon Main Character",
    lines: ["Main-character lighting is on. Use it."],
    photo: null,
    createdAt: 0,
  };
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "VYZUN Scan — AI Aura Scanner" },
      {
        name: "description",
        content:
          "Scan your vibe with the VYZUN AI scanner, generate an Aura Card and share it. Watch. Create. Vibe. Earn.",
      },
      { property: "og:title", content: "VYZUN Scan — AI Aura Scanner" },
       { property: "og:type", content: "website" },
       { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:description",
        content: "Generate your AI Aura Card on VYZUN and share your vibe with the world.",
      },
    ],
  }),
  component: ScanPage,
});

const MODES = [
  { key: "secrets", label: "scan.mode.secrets", icon: Sparkles, blurb: "scan.blurb.secrets" },
  { key: "love", label: "scan.mode.love", icon: Heart, blurb: "scan.blurb.love" },
  { key: "future", label: "scan.mode.future", icon: Wand2, blurb: "scan.blurb.future" },
] as const;

function generateAura(mode: AuraCard["mode"], photo?: string | null): AuraCard {
  const score = 40 + Math.floor(Math.random() * 60);
  const rarity = rarityFor(score);
  const copy: Record<AuraCard["mode"], { headline: string; lines: string[] }> = {
    secrets: {
      headline: "Quiet Storm Aura",
      lines: [
        "You keep more than you say — and people feel it.",
        "Someone has been meaning to tell you something.",
        "Your calm is read as confidence.",
      ],
    },
    love: {
      headline: "Magnetic Heart Aura",
      lines: [
        "You attract people who like depth over noise.",
        "A slow start suits you better than a spark.",
        "Someone rereads your messages.",
      ],
    },
    future: {
      headline: "Neon Momentum Aura",
      lines: [
        "The next 90 days reward consistency, not intensity.",
        "Your creative streak is early, not late.",
        "You do best when you build in public.",
      ],
    },
  };
  return {
    id: crypto.randomUUID(),
    mode,
    score,
    rarity,
    percentile: Math.max(1, 100 - score),
    createdAt: Date.now(),
    photo: photo ?? null,
    ...copy[mode],
  };
}

function ScanPage() {
  const { state, update } = useVyzun();
  const t = useT();
  const { session } = useVyzunSession();
  const aiScan = useServerFn(scanAura);
  const cache = useQueryClient();
  const [mode, setMode] = useState<AuraCard["mode"]>("secrets");
  const [scanning, setScanning] = useState(false);
  const [card, setCard] = useState<AuraCard | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const mountedRef = useRef(true);
  const scanTimerRef = useRef<number | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      streamRef.current?.getTracks().forEach(t => t.stop());
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    };
  }, []);
  const daily = useAuraDaily(state.profile.username, session?.user.id);
  const dailyCard = card ?? state.auraCards[0] ?? baseCard(state.profile.username);
  const [palette, setPalette] = useState<AuraColor[]>(DEFAULT_PALETTE);
  useEffect(() => {
    let alive = true;
    analyzePortraitPalette(dailyCard.photo).then((p) => alive && setPalette(p));
    return () => { alive = false; };
  }, [dailyCard.photo]);
  const activity = useMemo(() => {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    return {
      scans: state.scans.filter((x) => x.createdAt >= since).length,
      secrets: state.secrets.filter((x) => x.createdAt >= since).length,
      posts: state.feed.filter((x) => !x.anonymous && x.author === state.profile.username && x.createdAt >= since).length,
      sharedToday: daily.sharedToday,
    };
    // re-evaluated when the local day flips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.scans, state.secrets, state.feed, state.profile.username, daily.sharedToday, daily.day]);
  const live = useMemo(() => getLiveVibe(dailyCard.id, dailyCard.score, daily.day ?? "", activity), [dailyCard.id, dailyCard.score, daily.day, activity]);
  const openDaily = useCallback(() => { setResultOpen(true); daily.markOpened(); }, [daily]);
  useMorningAuraRitual(state.hydrated && state.settings.push.vibes, openDaily);

  async function requestCamera() {
    setCameraError(null);
    setScanning(true);
    try {
      streamRef.current?.getTracks().forEach(t => t.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      if (!mountedRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Camera preview unavailable");
      video.srcObject = stream;
      await video.play();
      await new Promise(resolve => window.setTimeout(resolve, 1400));
      if (!mountedRef.current) return;
      const canvas = document.createElement("canvas");
      const size = Math.min(video.videoWidth, video.videoHeight);
      if (!size) throw new Error("No camera frame");
      const out = Math.min(size, 640); // small, fast upload for the AI reading
      canvas.width = out; canvas.height = out;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No image context");
      ctx.drawImage(video, (video.videoWidth - size) / 2, (video.videoHeight - size) / 2, size, size, 0, 0, out, out);
      const shot = canvas.toDataURL("image/jpeg", 0.85);
      setPhoto(shot);
      runScan(shot);
    } catch (error) {
      if (!mountedRef.current) return;
      setScanning(false);
      setCameraError(error instanceof DOMException && error.name === "NotAllowedError" ? t("scan.errDenied") : t("scan.errUnavailable"));
    } finally {
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  }

  function showCard(next: AuraCard) {
    setCard(next);
    setResultOpen(true);
    daily.markOpened();
    daily.recordShare();
    setScanning(false);
    update((s) => ({
      auraCards: [next, ...s.auraCards].slice(0, 30),
      scans: [{ id: next.id, mode: next.mode, createdAt: next.createdAt }, ...s.scans].slice(0, 50),
    }));
  }

  function runScan(nextPhoto?: string | null) {
    const usePhoto = nextPhoto === undefined ? photo : nextPhoto;
    setScanning(true);
    // Signed in: real AI reading of the selfie, saved to the account (the photo itself is never stored).
    if (session && usePhoto) {
      const scanMode = mode;
      void aiScan({ data: { mode: scanMode, photo: usePhoto } })
        .then((res) => {
          if (!mountedRef.current) return;
          if (!res.ok) { setScanning(false); setCameraError(t("scan.aiFailed")); return; }
          void cache.invalidateQueries({ queryKey: ["my-aura-cards"] });
          showCard({ ...res.card, photo: usePhoto });
        })
        .catch(() => { if (mountedRef.current) { setScanning(false); setCameraError(t("scan.aiFailed")); } });
      return;
    }
    scanTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      const next = generateAura(mode, usePhoto);
      setCard(next);
      setResultOpen(true);
      daily.markOpened();
      daily.recordShare();
      setScanning(false);
      update((s) => ({
        auraCards: [next, ...s.auraCards].slice(0, 30),
        scans: [{ id: next.id, mode, createdAt: next.createdAt }, ...s.scans].slice(0, 50),
      }));
    }, 1400);
  }

  return (
    <div className="pb-28">
      <AppHeader />

      <main className="mx-auto max-w-lg px-5">
        <h1 className="sr-only">VYZUN AI Scanner</h1>
        {daily.day && <DailyAuraBanner streak={daily.streakCount} prompt={live.prompt} fresh={!daily.openedToday} onOpen={openDaily} />}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {MODES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setMode(key)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full border border-glass-border px-4 py-2 text-sm tap active:tap-active",
                mode === key && "bg-gradient-vyzun text-primary-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
              {t(label)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t(MODES.find((m) => m.key === mode)?.blurb ?? "scan.blurb.secrets")} · {t("scan.disclaimer")}
        </p>

         <div className="glass-card relative mt-5 aspect-[3/4] overflow-hidden">
          <div className="absolute inset-0 bg-gradient-vyzun opacity-10" />
          <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
          <div className="absolute inset-6 rounded-3xl border border-glass-border" />
          {["left-4 top-4", "right-4 top-4", "left-4 bottom-4", "right-4 bottom-4"].map((pos) => (
            <span
              key={pos}
              className={cn("absolute h-8 w-8 rounded-lg border-2 border-cyan/70", pos)}
              aria-hidden
            />
          ))}
          <div className="absolute left-1/2 top-1/2 h-40 w-32 -translate-x-1/2 -translate-y-1/2">
            <div className="h-40 w-32 rounded-[50%] border border-magenta/50 neon-ring" />
          </div>
          {scanning && (
            <div className="anim-scanline absolute inset-x-6 top-1/2 h-16 bg-gradient-vyzun opacity-40 blur-md" />
          )}
          <p className="absolute inset-x-0 bottom-6 text-center text-xs text-muted-foreground">
            {scanning ? t("scan.reading") : t("scan.align")}
          </p>
        </div>

        {cameraError && (
          <p className="mt-3 rounded-xl border border-destructive/40 px-4 py-3 text-sm text-muted-foreground">
            {cameraError}
          </p>
        )}

        <Button
          onClick={requestCamera}
          disabled={scanning}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-vyzun py-3.5 font-semibold text-primary-foreground shadow-[var(--glow-cyan)] tap active:tap-active disabled:opacity-60"
        >
          {scanning ? t("scan.scanning") : `📸 ${t("scan.start")}`}
        </Button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          ⚡ {t("scan.cameraOnly")}
        </p>

        {resultOpen && daily.day && (
          <AuraCardModal
            card={dailyCard}
            live={live}
            palette={palette}
            streak={daily.streakCount}
            activity={activity}
            onClose={() => setResultOpen(false)}
            onShared={daily.recordShare}
          />
        )}
        {card && !resultOpen && <Button variant="outline" className="mt-4 w-full" onClick={() => setResultOpen(true)}><Sparkles />{t("scan.viewCard")}</Button>}

        <CrushMatcher />
      </main>
    </div>
  );
}
