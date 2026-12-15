import { Bell, Crown, Gift, Ghost, LocateFixed, Megaphone, MapPin, Radio, Search, Sparkles, Store, Swords, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { PaidAction } from "./PaidActionSheet";
import { ActionDialog } from "./ActionDialog";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { supabase } from "@/integrations/supabase/client";
import { campusPinsKey, filterPins, findPinByUsername, formatHintPrice, HINT_TIERS, normalizePinLocation, parseMapSearch, PIN_EMOJIS, SEARCH_DEBOUNCE_MS, searchPlaces, useCampusPins, useFriendIds, type CampusPin, type LatLng, type MapFilter, type PlaceResult } from "@/lib/campus-pins";
import { VibeMap, type VibeMapHandle } from "./VibeMap";
import { cn } from "@/lib/utils";

function hoursLeft(expires: string) {
  const h = Math.max(0, (new Date(expires).getTime() - Date.now()) / 3_600_000);
  return h >= 1 ? `${Math.floor(h)}h left` : `${Math.max(1, Math.round(h * 60))}m left`;
}

const FILTERS: ReadonlyArray<readonly [MapFilter, string]> = [["all", "All"], ["friends", "Friends"], ["near", "Near Me"]];
const VIP_GLOW: PaidAction = { title: "VIP Halo", price: "$4.99/mo", description: "A glowing VIP highlight around your pin on the Vibe Map. It switches on only after a verified payment." };
const chip = "absolute z-10 flex items-center gap-1 rounded-xl border bg-background px-2 py-1.5 text-left text-[10px] font-semibold tap active:tap-active";

export function CampusRadar({ onPay }: { onPay: (a: PaidAction) => void }) {
  const { session, profile } = useVyzunSession();
  const myId = session?.user.id;
  const cache = useQueryClient();
  const pins = useCampusPins();
  const friends = useFriendIds(myId);
  const map = useRef<VibeMapHandle>(null);
  const [filter, setFilter] = useState<MapFilter>("all");
  const [near, setNear] = useState<LatLng | null>(null);
  const [filterNote, setFilterNote] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [searchState, setSearchState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [spot, setSpot] = useState<LatLng | null>(null);
  const [emoji, setEmoji] = useState<string>(PIN_EMOJIS[0]);
  const [note, setNote] = useState("");
  const [tier, setTier] = useState<number | null>(null);
  const [hint, setHint] = useState("");
  const [wantGlow, setWantGlow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<CampusPin | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const all = pins.data;
  const mine = all?.find(p => p.user_id === myId);
  const myHint = useQuery({
    queryKey: ["my-pin-hint", mine?.id],
    enabled: !!mine && !mine.pending,
    staleTime: 60_000,
    queryFn: async () => (await supabase.from("campus_pin_hints").select("hint").eq("pin_id", mine?.id ?? "").maybeSingle()).data?.hint ?? "",
  });
  const visible = useMemo(() => filterPins(all ?? [], filter, { ...(friends.data ? { friendIds: friends.data } : {}), near }), [all, filter, friends.data, near]);
  const parsed = useMemo(() => parseMapSearch(query), [query]);
  const placeQuery = parsed?.kind === "place" ? parsed.query : null;

  // Debounced worldwide place search; each new keystroke cancels the request before it.
  useEffect(() => {
    if (!placeQuery) { setPlaces([]); setSearchState("idle"); return; }
    const controller = new AbortController();
    setSearchState("loading");
    const timer = setTimeout(() => {
      searchPlaces(placeQuery, controller.signal)
        .then(found => { if (!controller.signal.aborted) { setPlaces(found); setSearchState("done"); } })
        .catch(() => { if (!controller.signal.aborted) { setPlaces([]); setSearchState("error"); } });
    }, SEARCH_DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [placeQuery]);

  function goToPlace(place: PlaceResult) {
    setOpen(false);
    setQuery(place.name);
    map.current?.flyTo(place);
  }

  async function goToUser(username: string) {
    setOpen(false);
    setSearchNote(null);
    const pin = all?.find(p => p.username?.toLowerCase() === username) ?? await findPinByUsername(username).catch(() => null);
    if (!pin) { setSearchNote(`@${username} isn't sharing a pin right now.`); return; }
    setFilter("all");
    map.current?.flyTo({ lat: pin.lat, lng: pin.lng, zoom: 17 });
    setSelected(pin);
  }

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    if (parsed?.kind === "user") void goToUser(parsed.username);
    else if (places[0]) goToPlace(places[0]);
  }

  function chooseFilter(next: MapFilter) {
    setFilterNote(null);
    if (next === "friends" && !session) { setFilter("friends"); setFilterNote("Sign in to see pins from people you vibe with."); return; }
    if (next !== "near") { setFilter(next); return; }
    if (typeof navigator === "undefined" || !navigator.geolocation) { setFilterNote("This device can't share its location. Search for your school or town instead."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Rounded to about 1 km and kept on this device only; it is never saved or shown to others.
        const here = { lat: Math.round(pos.coords.latitude * 100) / 100, lng: Math.round(pos.coords.longitude * 100) / 100 };
        setLocating(false); setNear(here); setFilter("near");
        map.current?.flyTo({ ...here, zoom: 13 });
      },
      () => { setLocating(false); setFilter("all"); setFilterNote("Location is off, so Near Me can't center the map. Allow location for this site, or search for your school or town."); },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  function startPinning() {
    if (!session) { setNotice("Sign in to drop your pin on the Campus Map."); return; }
    setPlacing(true);
    setNotice(null);
  }

  function pickSpot(at: LatLng) {
    setSpot(normalizePinLocation(at.lat, at.lng));
    setEmoji(mine?.emoji ?? PIN_EMOJIS[0]);
    setNote(mine?.note ?? "");
    setTier(mine?.hint_price_cents ?? null);
    setHint(myHint.data ?? "");
    setWantGlow(false);
    setPlacing(false);
  }

  async function savePin() {
    if (!session || !spot) return;
    const price = tier && hint.trim() ? tier : null;
    const glowAfter = wantGlow && !mine?.glow;
    setSaving(true);
    const previous = cache.getQueryData<CampusPin[]>(campusPinsKey);
    const optimistic: CampusPin = { id: mine?.id ?? crypto.randomUUID(), user_id: session.user.id, emoji, note: note.trim(), lat: spot.lat, lng: spot.lng, hint_price_cents: price, glow: mine?.glow ?? false, expires_at: new Date(Date.now() + 86_400_000).toISOString(), username: profile?.username, avatar_url: profile?.avatar_url ?? null, pending: true };
    cache.setQueryData<CampusPin[]>(campusPinsKey, prev => [optimistic, ...(prev ?? []).filter(p => p.user_id !== session.user.id)]);
    setSpot(null);
    const { error } = await supabase.rpc("save_campus_pin", { _emoji: emoji, _note: note.trim().slice(0, 80), _lat: spot.lat, _lng: spot.lng, ...(price ? { _hint_price_cents: price, _hint: hint.trim().slice(0, 120) } : {}) });
    setSaving(false);
    if (error) { cache.setQueryData(campusPinsKey, previous); setNotice("Your pin couldn't be saved. Try again."); return; }
    void cache.invalidateQueries({ queryKey: campusPinsKey });
    void cache.invalidateQueries({ queryKey: ["my-pin-hint"] });
    if (glowAfter) onPay(VIP_GLOW);
  }

  async function removePin(pin: CampusPin) {
    const previous = cache.getQueryData<CampusPin[]>(campusPinsKey);
    cache.setQueryData<CampusPin[]>(campusPinsKey, prev => (prev ?? []).filter(p => p.id !== pin.id));
    setSelected(null);
    const { error } = await supabase.from("campus_pins").delete().eq("id", pin.id);
    if (error) { cache.setQueryData(campusPinsKey, previous); setNotice("Couldn't remove your pin."); }
  }

  function pay(action: PaidAction) {
    setSelected(null);
    onPay(action);
  }

  const showResults = open && (parsed?.kind === "user" || searchState !== "idle");

  return (
    <section className="space-y-3">
      <button
        onClick={() =>
          onPay({
            title: "Inter-Campus Battle Pass",
            price: "$1.99",
            description: "Join an inter-campus Aura event. Participation activates only after verified payment; no global individual leaderboard.",
          })
        }
        className="glass-card flex w-full items-center gap-3 px-4 py-3 text-left tap active:tap-active"
      >
        <Swords className="h-5 w-5 shrink-0 text-magenta" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Inter-Campus Battle Pass</span>
          <span className="text-xs text-muted-foreground">Join your campus rivalry for $1.99</span>
        </span>
        <span className="rounded-full bg-gradient-vyzun px-2.5 py-1 text-[11px] font-bold text-primary-foreground">JOIN</span>
      </button>

      <button
        onClick={() =>
          onPay({
            title: "Daily Clout Crown Auction",
            price: "$10 – $500",
            description: "Bid for today's top spot on your campus map. Highest bid at midnight wins the crown for 24 hours.",
          })
        }
        className="glass-card flex w-full items-center gap-3 px-4 py-3 text-left tap active:tap-active"
      >
        <Crown className="h-5 w-5 shrink-0 text-gold" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Daily Clout Crown Auction</span>
          <span className="text-xs text-muted-foreground">Bid $10 – $500 for campus priority</span>
        </span>
        <span className="rounded-full bg-gradient-gold px-2.5 py-1 text-[11px] font-bold text-background">BID</span>
      </button>

      <div className="relative z-20">
        <form role="search" onSubmit={submitSearch} className="neon-search flex items-center gap-2 px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); setSearchNote(null); }}
            onFocus={() => setOpen(true)}
            type="search" enterKeyHint="search" autoComplete="off" maxLength={120}
            placeholder="Search any school, city or @username"
            aria-label="Search the map"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-hidden placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); setOpen(false); setSearchNote(null); }} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground"><X className="h-4 w-4" /></button>}
        </form>
        {showResults && (
          <div className="absolute inset-x-0 top-full mt-1 max-h-64 overflow-y-auto rounded-2xl border border-glass-border bg-background p-1 shadow-lg">
            {parsed?.kind === "user" && <button type="button" onClick={() => void goToUser(parsed.username)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-muted"><MapPin className="h-4 w-4 shrink-0 text-cyan" />Jump to @{parsed.username}'s pin</button>}
            {parsed?.kind === "place" && searchState === "loading" && <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">Searching…</p>}
            {parsed?.kind === "place" && searchState === "error" && <p role="alert" className="px-3 py-2.5 text-sm text-muted-foreground">Search isn't reachable right now. Try again in a moment.</p>}
            {parsed?.kind === "place" && searchState === "done" && places.length === 0 && <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">No places found. Try adding the city or country.</p>}
            {parsed?.kind === "place" && searchState === "done" && places.map(place => (
              <button key={place.id} type="button" onClick={() => goToPlace(place)} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-muted">
                <span className="block truncate text-sm font-semibold">{place.name}</span>
                {place.detail && <span className="block truncate text-xs text-muted-foreground">{place.detail}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      {searchNote && <p role="status" className="px-1 text-xs text-muted-foreground">{searchNote}</p>}

      <div className="flex gap-2" role="group" aria-label="Filter pins">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} disabled={value === "near" && locating} onClick={() => chooseFilter(value)}
            className={cn("glass-surface flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted-foreground", filter === value && "bg-gradient-vyzun text-primary-foreground")}>
            {value === "near" && <LocateFixed className="h-3.5 w-3.5" />}{value === "near" && locating ? "Locating…" : label}
          </button>
        ))}
      </div>
      {filterNote && <p role="status" className="px-1 text-xs text-muted-foreground">{filterNote}</p>}

      <div className={cn("relative isolate h-[65dvh] min-h-[460px] overflow-hidden rounded-3xl border border-glass-border bg-background", placing && "ring-2 ring-cyan")}>
        <VibeMap ref={map} pins={visible} myId={myId} placing={placing} onPick={pickSpot} onSelect={setSelected} />

        <div className="absolute right-3 top-14 z-10 flex flex-col gap-1">
          <Button variant="outline" size="icon" aria-label="Zoom in" onClick={() => map.current?.zoomIn()} className="h-9 w-9 bg-background"><Plus className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" aria-label="Zoom out" onClick={() => map.current?.zoomOut()} className="h-9 w-9 bg-background"><Minus className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" aria-label="Reset map" onClick={() => map.current?.reset()} className="h-9 w-9 bg-background"><RotateCcw className="h-4 w-4" /></Button>
        </div>

        <button
          onClick={() => onPay({ title: "Campus Takeover", price: "$199/hr", description: "Replace the campus banner and audio for one hour with your own message." })}
          className={cn(chip, "left-3 top-3 w-[calc(55%-1rem)] border-magenta/50")}
        >
          <Radio className="h-3.5 w-3.5 shrink-0 text-magenta" /> Campus Takeover · $199/hr
        </button>

        <button onClick={() => onPay(VIP_GLOW)} className={cn(chip, "right-3 top-3 w-[calc(45%-1rem)] border-gold/50")}>
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-gold" /> VIP Halo · $4.99/mo
        </button>

        <button
          onClick={() => onPay({ title: "Sponsored Café / Spot Pin", price: "$99/mo", description: "Claim a glowing sponsored pin for your café or local spot, with a deal for students nearby. Your business is verified before the pin goes live." })}
          className={cn(chip, "left-3 top-14 max-w-[62%] border-emerald/50")}
        >
          <Store className="h-3.5 w-3.5 shrink-0 text-emerald" /> <span>Advertise Your Café / Spot here · $99/mo</span>
        </button>

        {placing && <p role="status" className="absolute inset-x-6 top-28 z-10 rounded-xl bg-background px-3 py-2 text-center text-xs font-semibold">Tap any spot to drop your pin · <button className="text-cyan underline" onClick={() => setPlacing(false)}>Cancel</button></p>}
        {pins.isSuccess && <span className="absolute bottom-16 left-3 z-10 rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold">● Live · {visible.length} {visible.length === 1 ? "pin" : "pins"}</span>}
        {pins.isError && <span role="alert" className="absolute bottom-16 left-3 z-10 rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold">Pins couldn't load · <button className="text-cyan underline" onClick={() => void pins.refetch()}>Retry</button></span>}

        <div className="absolute inset-x-3 bottom-3 z-10 grid grid-cols-2 gap-2">
          <button
            onClick={startPinning}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-vyzun py-2.5 text-sm font-semibold text-primary-foreground tap active:tap-active"
          >
            <MapPin className="h-4 w-4" /> {mine ? "Move Pin" : "Pin Yours"} · Free
          </button>
          <button
            onClick={() =>
              onPay({ title: "Mystery Loot Box", price: "$1.99", description: "Spin for a random animated trinket. Exact odds are shown before you pay." })
            }
            className="flex items-center justify-center gap-1.5 rounded-xl border border-glass-border bg-background py-2.5 text-sm font-semibold tap active:tap-active"
          >
            <Gift className="h-4 w-4 text-magenta" /> Loot Box · $1.99
          </button>
        </div>
      </div>
      <ActionDialog title={spot ? (mine ? "Move your pin" : "Drop your pin") : null} description="Visible to everyone on the Campus Map for 24 hours." onClose={() => setSpot(null)}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pin emoji">
          {PIN_EMOJIS.map(e => <Button key={e} type="button" variant={emoji === e ? "default" : "outline"} size="icon" aria-pressed={emoji === e} onClick={() => setEmoji(e)}>{e}</Button>)}
        </div>
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={80} placeholder="Add a short note (optional)" aria-label="Pin note" className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden" />
        <div className="space-y-2">
          <p className="text-xs font-semibold">Paid hint (optional)</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Hint unlock price">
            <Button type="button" size="sm" variant={tier === null ? "default" : "outline"} aria-pressed={tier === null} onClick={() => setTier(null)}>No hint</Button>
            {HINT_TIERS.map(cents => <Button key={cents} type="button" size="sm" variant={tier === cents ? "default" : "outline"} aria-pressed={tier === cents} onClick={() => setTier(cents)}>{formatHintPrice(cents)}</Button>)}
          </div>
          {tier !== null && <input value={hint} onChange={e => setHint(e.target.value)} maxLength={120} placeholder="Secret hint people pay to unlock" aria-label="Secret hint" className="w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden" />}
          {tier !== null && <p className="text-xs text-muted-foreground">Others see only the price. Your hint stays hidden until someone unlocks it for {formatHintPrice(tier)}.</p>}
        </div>
        {mine?.glow
          ? <p className="flex items-center gap-1.5 text-xs font-semibold text-gold"><Sparkles className="h-3.5 w-3.5" />VIP Glow is active on your pin</p>
          : <label className="flex items-center gap-2 rounded-xl border border-gold/50 px-3 py-2 text-sm font-semibold"><input type="checkbox" checked={wantGlow} onChange={e => setWantGlow(e.target.checked)} className="h-4 w-4 accent-[var(--vz-gold)]" /><Sparkles className="h-4 w-4 text-gold" />Add VIP Glow · $4.99/mo</label>}
        <Button className="bg-gradient-vyzun" disabled={saving || (tier !== null && !hint.trim())} onClick={() => void savePin()}><MapPin />{saving ? "Pinning…" : "Drop pin"}</Button>
      </ActionDialog>
      <ActionDialog title={selected ? `${selected.emoji} @${selected.username ?? "viber"}` : null} description={selected ? `${selected.note || "Dropped a pin here."} · ${hoursLeft(selected.expires_at)}` : undefined} onClose={() => setSelected(null)}>
        {selected && (selected.user_id === myId
          ? <>
              {selected.hint_price_cents && <p className="text-sm text-muted-foreground">Your hint ({formatHintPrice(selected.hint_price_cents)} to unlock): <span className="font-semibold text-foreground">{myHint.data || "…"}</span></p>}
              {selected.glow ? <p className="flex items-center gap-1.5 text-xs font-semibold text-gold"><Sparkles className="h-3.5 w-3.5" />VIP Glow is active</p> : <Button variant="outline" className="border-gold/60" onClick={() => pay(VIP_GLOW)}><Sparkles className="text-gold" />Add VIP Glow · $4.99/mo</Button>}
              <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => { setSelected(null); startPinning(); }}>Move pin</Button><Button variant="outline" className="border-destructive/60 text-destructive" onClick={() => void removePin(selected)}>Remove pin</Button></div>
            </>
          : <>
              {selected.hint_price_cents && <Button className="bg-gradient-vyzun" onClick={() => pay({ title: "Unlock pin hint", price: formatHintPrice(selected.hint_price_cents ?? 0), description: `See the secret hint @${selected.username ?? "viber"} left on this pin. It unlocks only after a verified payment.` })}>Unlock hint · {formatHintPrice(selected.hint_price_cents)}</Button>}
              {selected.username && <div className="grid grid-cols-2 gap-2"><Button asChild variant="outline"><Link to="/profile" search={{ u: selected.username }}>View profile</Link></Button><Button asChild className="bg-gradient-secret"><Link to="/messages" search={{ to: selected.username }}>Message</Link></Button></div>}
            </>)}
      </ActionDialog>
      <ActionDialog title={notice ? "Campus Map" : null} description={notice ?? undefined} onClose={() => setNotice(null)} />
      <Button variant="outline" onClick={() => onPay({ title: "Drop a Ghost Vibe", price: "$0.10 – $0.99", description: "Choose a flower, flame, crown or crystal micro-drop. Placement requires verified payment and approximate-location consent." })} className="h-auto w-full border-magenta/50 py-3"><Ghost className="h-4 w-4 text-magenta" />Drop a Ghost Vibe</Button>

      <button
        onClick={() =>
          onPay({
            title: "Mega Blast",
            price: "$49.99",
            description: "Send one moderated message as a notification to up to 5,000 students on your campus who allow campus alerts.",
          })
        }
        className="glass-card flex w-full items-center gap-3 px-4 py-3 text-left tap active:tap-active"
      >
        <Megaphone className="h-5 w-5 shrink-0 text-cyan" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">Mega Blast</span>
          <span className="text-xs text-muted-foreground">Up to 5,000 opted-in campus alerts</span>
        </span>
        <span className="flex items-center gap-1 text-sm font-bold">
          <Bell className="h-3.5 w-3.5" /> $49.99
        </span>
      </button>
    </section>
  );
}
