import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Film, Lock, Unlock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { hintKey, REWARD_SECONDS, useHints, type HintData, type HintKind } from "@/lib/hints";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { Logo } from "./Logo";
import type { PaidAction } from "./PaidActionSheet";

const TIERS = [
  { tier: 1, price: "$0.99", title: "Tier 1 Hint", unlocks: "Major & zodiac sign" },
  { tier: 2, price: "$2.99", title: "Tier 2 Hint", unlocks: "Mutual friends & Instagram teaser" },
  { tier: 3, price: "$9.99", title: "Tier 3 Hint", unlocks: "Campus zone & profile photo" },
] as const;

function Revealed({ tier, data }: { tier: number; data: HintData }) {
  const none = <span className="text-muted-foreground">Sender hasn't added this yet</span>;
  if (tier === 1) return <span className="block">🎓 {data.major ?? none} · ✨ {data.zodiac ?? none}</span>;
  if (tier === 2) return <span className="block">👥 {data.mutual_count ?? 0} mutual friend{data.mutual_count === 1 ? "" : "s"}{data.mutual_names?.length ? ` · ${data.mutual_names.map(n => `@${n}`).join(", ")}` : ""} · 📸 {data.instagram ?? none}</span>;
  return <span className="flex items-center gap-2">{data.avatar_url ? <img src={data.avatar_url} alt="Sender's profile photo" className="h-10 w-10 shrink-0 rounded-[30%] object-cover" /> : null}<span>📍 {data.zone ?? none}</span></span>;
}

function useSponsor() {
  return useQuery({ queryKey: ["sponsored-vibes"], staleTime: 10 * 60_000, queryFn: async () => {
    const { data, error } = await supabase.from("sponsored_vibes").select("id,brand_name,brand_avatar_url,body,image_url,cta_label,cta_url,starts_at,ends_at").eq("is_active", true).limit(10);
    if (error) throw error;
    const now = Date.now();
    return (data ?? []).filter(s => (!s.starts_at || Date.parse(s.starts_at) <= now) && (!s.ends_at || Date.parse(s.ends_at) > now));
  } });
}

/** 15-second reward video. The server checks the time itself before unlocking. */
function RewardPlayer({ kind, id, tier, onDone, onClose }: { kind: HintKind; id: string; tier: number; onDone: () => void; onClose: () => void }) {
  const [view, setView] = useState<string | null>(null);
  const [left, setLeft] = useState(REWARD_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const sponsor = useSponsor().data?.[0];
  useEffect(() => {
    let alive = true;
    void supabase.rpc("start_rewarded_ad", { _kind: kind, _target: id, _tier: tier }).then(({ data, error: e }) => {
      if (!alive) return;
      if (e || !data) { setError(e?.message ?? "The video couldn't start."); return; }
      setView(data);
    });
    return () => { alive = false; };
  }, [kind, id, tier]);
  useEffect(() => {
    if (!view || left <= 0) return;
    const t = window.setTimeout(() => setLeft(l => l - 1), 1000);
    return () => window.clearTimeout(t);
  }, [view, left]);
  useEffect(() => {
    if (!view || left > 0 || claiming) return;
    setClaiming(true);
    void supabase.rpc("claim_rewarded_ad", { _view: view }).then(({ error: e }) => {
      if (e) { setError(e.message); setClaiming(false); return; }
      onDone();
    });
  }, [view, left, claiming, onDone]);
  return <div role="dialog" aria-modal="true" aria-label="Reward video" className="fixed inset-0 z-[80] flex items-center justify-center bg-background/90 p-5">
    <div className="glass-card relative w-full max-w-sm overflow-hidden p-0">
      <div className="relative grid aspect-[9/14] place-items-center overflow-hidden bg-muted p-6 text-center">
        {sponsor?.image_url ? <img src={sponsor.image_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" /> : <div aria-hidden className="absolute inset-0 bg-gradient-vyzun opacity-40" />}
        <div className="relative space-y-3">
          {sponsor ? <p className="font-display text-xl font-bold">{sponsor.brand_name}</p> : <Logo className="mx-auto h-20 w-20 rounded-[24%]" />}
          <p className="text-sm">{sponsor?.body ?? "VYZUN — Watch. Create. Vibe. Earn. Share your secret link and see who's vibing with you."}</p>
          <span className="inline-block rounded-full bg-background/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Sponsored</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-background/40"><div className="h-full bg-gradient-vyzun transition-[width] duration-1000 ease-linear" style={{ width: `${((REWARD_SECONDS - left) / REWARD_SECONDS) * 100}%` }} /></div>
      </div>
      <div className="flex items-center justify-between gap-3 p-4">
        <p role="status" className="text-sm">{error ? <span className="text-destructive">{error}</span> : !view ? "Starting…" : left > 0 ? `Unlocks in ${left}s` : "Unlocking…"}</p>
        <Button variant="ghost" size="icon" aria-label="Close video" onClick={onClose}><X /></Button>
      </div>
    </div>
  </div>;
}

export function SuspenseReveals({ kind, targetId, onPay }: { kind: HintKind; targetId: string; onPay: (action: PaidAction) => void }) {
  const { session } = useVyzunSession();
  const hints = useHints(kind, targetId, !!session);
  const cache = useQueryClient();
  const [watching, setWatching] = useState<number | null>(null);
  const [tierPick, setTierPick] = useState<number | null>(null);
  if (session && hints.data && !hints.data.available) return null;
  const unlocked = new Set(hints.data?.tiers ?? []);
  return <div className="mt-4 border-t border-glass-border pt-3">
    <p className="text-[11px] font-semibold text-muted-foreground">Who sent it?</p>
    <div className="mt-2 grid gap-2">{TIERS.map(t => unlocked.has(t.tier) ? (
      <div key={t.tier} className="flex items-start gap-2 rounded-xl bg-background/40 px-3 py-2 text-xs">
        <Unlock className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
        <span className="min-w-0 flex-1"><span className="block font-semibold">{t.title}</span><Revealed tier={t.tier} data={hints.data?.data ?? {}} /></span>
      </div>
    ) : (
      <div key={t.tier} className="rounded-xl bg-background/40">
        <Button variant="ghost" onClick={() => setTierPick(p => p === t.tier ? null : t.tier)} aria-expanded={tierPick === t.tier}
          className="h-auto w-full justify-start whitespace-normal rounded-xl px-3 py-2 text-left">
          <Lock className="text-violet" /><span className="min-w-0 flex-1 text-xs"><span className="block font-semibold">{t.title}</span><span className="text-muted-foreground">{t.unlocks}</span></span>
          <span className="shrink-0 font-bold text-gradient">{t.price}</span>
        </Button>
        {tierPick === t.tier && <div className="grid gap-1.5 px-3 pb-3">
          <Button size="sm" className="bg-gradient-vyzun" onClick={() => onPay({ title: `Unlock ${t.title}`, price: t.price, description: `${t.unlocks}. Card payments are coming soon — watch a short video to unlock free today.` })}>Pay {t.price}</Button>
          <Button size="sm" variant="outline" disabled={!session} onClick={() => setWatching(t.tier)}><Film />🎬 Watch short video to unlock free</Button>
          {!session && <p className="text-[11px] text-muted-foreground">Sign in to unlock hints.</p>}
        </div>}
      </div>
    ))}</div>
    {watching && <RewardPlayer kind={kind} id={targetId} tier={watching} onClose={() => setWatching(null)} onDone={() => { setWatching(null); setTierPick(null); void cache.invalidateQueries({ queryKey: hintKey(kind, targetId) }); }} />}
  </div>;
}
