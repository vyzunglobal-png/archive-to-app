import { Bell, Crown, Gift, Ghost, LocateFixed, Megaphone, MapPin, Navigation, Radio, Search, Sparkles, Store, Swords, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import type { PaidAction } from "./PaidActionSheet";
import { ActionDialog } from "./ActionDialog";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { supabase } from "@/integrations/supabase/client";
import { directionsUrl, isSpotLive, sponsoredSpotsKey, suggestUsernames, useSponsoredSpots, type SponsoredSpot, campusPinsKey, filterPins, findPinByUsername, formatHintPrice, HINT_TIERS, normalizePinLocation, parseMapSearch, PIN_EMOJIS, SEARCH_DEBOUNCE_MS, searchPlaces, useCampusPins, useFriendIds, type CampusPin, type LatLng, type MapFilter, type MapLayer, type PlaceResult } from "@/lib/campus-pins";
import { VibeMap, type VibeMapHandle } from "./VibeMap";
import { cn } from "@/lib/utils";

function hoursLeft(expires: string) {
  const h = Math.max(0, (new Date(expires).getTime() - Date.now()) / 3_600_000);
  return h >= 1 ? `${Math.floor(h)}h left` : `${Math.max(1, Math.round(h * 60))}m left`;
}

const FILTERS: ReadonlyArray<readonly [MapFilter, string]> = [["all", "All"], ["friends", "Friends"], ["near", "Near Me"]];
const VIEWS: ReadonlyArray<readonly [MapLayer, string]> = [["street", "Street"], ["satellite", "Satellite"], ["hybrid", "Hybrid"]];
const SPOT_PIN: PaidAction = { title: "Sponsored Café / Spot Pin", price: "$99/mo", description: "Make your glowing café or spot pin visible to everyone on the Vibe Map, with your offer for students nearby. It goes live only after a verified payment." };
const field = "w-full rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-hidden";
const spotWhere = (label: string, at: LatLng) => label || `${at.lat.toFixed(5)}, ${at.lng.toFixed(5)}`;
type CafeForm = { name: string; offer: string; label: string; at: LatLng | null };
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
  const [placeNote, setPlaceNote] = useState<string | null>(null);
  const [layer, setLayer] = useState<MapLayer>("street");
  const search = useRef<{ timer?: ReturnType<typeof setTimeout>; run?: AbortController; done?: string; chosen?: string }>({});
  const [searchState, setSearchState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [placing, setPlacing] = useState<"pin" | "spot" | null>(null);
  const [spot, setSpot] = useState<LatLng | null>(null);
  const [emoji, setEmoji] = useState<string>(PIN_EMOJIS[0]);
  const [note, setNote] = useState("");
  const [tier, setTier] = useState<number | null>(null);
  const [hint, setHint] = useState("");
  const [wantGlow, setWantGlow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<CampusPin | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const spots = useSponsoredSpots(myId);
  const mySpot = spots.data?.find(item => item.owner_id === myId);
  const [cafeOpen, setCafeOpen] = useState(false);
  const [cafe, setCafe] = useState<CafeForm>({ name: "", offer: "", label: "", at: null });
  const [cafeQuery, setCafeQuery] = useState("");
  const [cafePlaces, setCafePlaces] = useState<PlaceResult[]>([]);
  const [cafeSearch, setCafeSearch] = useState<"idle" | "loading" | "done" | "error">("idle");
  const cafeRun = useRef<AbortController | null>(null);
  const [cafeSaving, setCafeSaving] = useState(false);
  const [cafeError, setCafeError] = useState<string | null>(null);
  const [cafeId, setCafeId] = useState<string | null>(null);
  const shownCafe: SponsoredSpot | undefined = cafeId ? spots.data?.find(item => item.id === cafeId) : undefined;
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
  const typedUser = parsed?.kind === "user" ? parsed.username : null;
  const [userPrefix, setUserPrefix] = useState<string | null>(null);
  useEffect(() => { const timer = setTimeout(() => setUserPrefix(typedUser), SEARCH_DEBOUNCE_MS); return () => clearTimeout(timer); }, [typedUser]);
  const userHits = useQuery({ queryKey: ["map-user-suggest", userPrefix], enabled: !!userPrefix, staleTime: 60_000, queryFn: () => suggestUsernames(userPrefix ?? "") });

  function goToPlace(place: PlaceResult) {
    setOpen(false);
    // The name now in the box is a chosen result, not a new search; Enter again returns to this same place.
    search.current.chosen = place.name; search.current.done = place.name;
    setQuery(place.name); setPlaces([place]); setPlaceNote(null);
    map.current?.flyTo(place);
    map.current?.markPlace(place);
  }

  /** Looks a place up now; `fly` goes straight to the top match (Search button / Enter). */
  function lookUp(text: string, fly: boolean) {
    const state = search.current;
    clearTimeout(state.timer);
    state.run?.abort();
    const controller = new AbortController();
    state.run = controller;
    setSearchState("loading");
    searchPlaces(text, controller.signal)
      .then(found => {
        if (controller.signal.aborted) return;
        state.done = text;
        setPlaces(found.places); setPlaceNote(found.note ?? null); setSearchState("done");
        const top = found.places[0];
        if (fly && top) goToPlace(top);
      })
      .catch(() => { if (!controller.signal.aborted) { setPlaces([]); setPlaceNote(null); setSearchState("error"); } });
  }

  // Debounced worldwide place search; each new keystroke cancels the request before it.
  useEffect(() => {
    const state = search.current;
    if (placeQuery && placeQuery === state.chosen) return;
    delete state.chosen;
    state.run?.abort();
    if (!placeQuery) { setPlaces([]); setPlaceNote(null); setSearchState("idle"); return; }
    setSearchState("loading");
    state.timer = setTimeout(() => lookUp(placeQuery, false), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(state.timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeQuery]);
  useEffect(() => () => search.current.run?.abort(), []);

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
    if (parsed?.kind === "user") { void goToUser(parsed.username); return; }
    if (!placeQuery) { if (query.trim()) setSearchNote("Type at least 2 letters of a school, village, town or city."); return; }
    setOpen(true);
    const top = places[0];
    if (searchState === "done" && search.current.done === placeQuery) { if (top) goToPlace(top); }
    else lookUp(placeQuery, true);
  }

  function clearSearch() {
    setQuery(""); setOpen(false); setSearchNote(null);
    map.current?.markPlace(null);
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
    setPlacing("pin");
    setNotice(null);
  }

  function pickSpot(at: LatLng) {
    if (placing === "spot") {
      setCafe(form => ({ ...form, at: normalizePinLocation(at.lat, at.lng), label: "" }));
      setPlacing(null); setCafeOpen(true);
      return;
    }
    setSpot(normalizePinLocation(at.lat, at.lng));
    setEmoji(mine?.emoji ?? PIN_EMOJIS[0]);
    setNote(mine?.note ?? "");
    setTier(mine?.hint_price_cents ?? null);
    setHint(myHint.data ?? "");
    setWantGlow(false);
    setPlacing(null);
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

  function openCafe() {
    if (!session) { setNotice("Sign in to claim a café or spot pin on the map."); return; }
    setCafe(mySpot ? { name: mySpot.name, offer: mySpot.offer, label: mySpot.place_label, at: { lat: mySpot.lat, lng: mySpot.lng } } : { name: "", offer: "", label: "", at: null });
    setCafeQuery(""); setCafePlaces([]); setCafeSearch("idle"); setCafeError(null); setCafeOpen(true);
  }

  function findCafePlace(e: FormEvent) {
    e.preventDefault(); e.stopPropagation();
    const text = cafeQuery.trim();
    if (text.length < 2) return;
    cafeRun.current?.abort();
    const controller = new AbortController();
    cafeRun.current = controller;
    setCafeSearch("loading");
    searchPlaces(text, controller.signal)
      .then(found => { if (!controller.signal.aborted) { setCafePlaces(found.places.slice(0, 5)); setCafeSearch("done"); } })
      .catch(() => { if (!controller.signal.aborted) { setCafePlaces([]); setCafeSearch("error"); } });
  }

  function chooseCafePlace(place: PlaceResult) {
    setCafe(form => ({ ...form, at: normalizePinLocation(place.lat, place.lng), label: [place.name, place.detail].filter(Boolean).join(", ").slice(0, 160) }));
    setCafePlaces([]); setCafeSearch("idle");
  }

  async function saveCafe() {
    const at = cafe.at, name = cafe.name.trim();
    if (!session || !at || name.length < 2) return;
    setCafeSaving(true); setCafeError(null);
    const { data, error } = await supabase.rpc("save_sponsored_spot", { _name: name.slice(0, 60), _offer: cafe.offer.trim().slice(0, 120), _place_label: cafe.label.slice(0, 160), _lat: at.lat, _lng: at.lng });
    if (error || !data) { setCafeSaving(false); setCafeError("Your café pin couldn't be saved. Try again."); return; }
    await cache.refetchQueries({ queryKey: sponsoredSpotsKey });
    setCafeSaving(false); setCafeOpen(false);
    map.current?.flyTo({ ...at, zoom: 17 });
    setCafeId(data);
  }

  async function removeCafe(spotPin: SponsoredSpot) {
    setCafeId(null);
    const { error } = await supabase.from("sponsored_spots").delete().eq("id", spotPin.id);
    if (error) setNotice("Couldn't remove your café pin.");
    void cache.invalidateQueries({ queryKey: sponsoredSpotsKey });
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
        <form role="search" onSubmit={submitSearch} className="neon-search flex items-center gap-2 pl-4 pr-1.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={e => { setQuery(e.target.value); setOpen(true); setSearchNote(null); }}
            onFocus={() => setOpen(true)}
            type="search" enterKeyHint="search" autoComplete="off" maxLength={120}
            placeholder="School, village, city or @username"
            aria-label="Search the map"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-hidden placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && <button type="button" aria-label="Clear search" onClick={clearSearch} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground"><X className="h-4 w-4" /></button>}
          <button type="submit" className="shrink-0 rounded-full bg-gradient-vyzun px-3.5 py-1.5 text-xs font-bold text-primary-foreground tap active:tap-active">Search</button>
        </form>
        {showResults && (
          <div className="absolute inset-x-0 top-full mt-1 max-h-64 overflow-y-auto rounded-2xl border border-glass-border bg-background p-1 shadow-lg">
            {parsed?.kind === "user" && <button type="button" onClick={() => void goToUser(parsed.username)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-muted"><MapPin className="h-4 w-4 shrink-0 text-cyan" />Jump to @{parsed.username}'s pin</button>}
            {parsed?.kind === "user" && (userHits.data ?? []).filter(name => name.toLowerCase() !== parsed.username).map(name => (
              <button key={name} type="button" onClick={() => { setQuery(`@${name}`); void goToUser(name.toLowerCase()); }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted"><span className="font-semibold">@{name}</span></button>
            ))}
            {parsed?.kind === "place" && searchState === "loading" && <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">Searching…</p>}
            {parsed?.kind === "place" && searchState === "error" && (
              <div role="alert" className="space-y-2 px-3 py-2.5 text-sm text-muted-foreground">
                <p>Search isn't reachable right now. Check your connection and try again.</p>
                <Button type="button" size="sm" variant="outline" onClick={() => lookUp(parsed.query, false)}>Try again</Button>
              </div>
            )}
            {parsed?.kind === "place" && searchState === "done" && places.length === 0 && (
              <div role="status" className="space-y-1.5 px-3 py-2.5 text-sm">
                <p className="font-semibold">No place found for "{parsed.query}".</p>
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                  <li>Try another spelling, such as "Munda" for "Mundha", or the English spelling.</li>
                  <li>Add the district or state, like "Mundha Pande Moradabad".</li>
                  <li>For a small school, search its village or town, then zoom in with Satellite on.</li>
                </ul>
                <Button type="button" size="sm" variant="outline" onClick={() => lookUp(parsed.query, false)}>Try again</Button>
              </div>
            )}
            {parsed?.kind === "place" && searchState === "done" && placeNote && <p role="status" className="px-3 py-2 text-xs text-muted-foreground">{placeNote}</p>}
            {parsed?.kind === "place" && searchState === "done" && places.map(place => (
              <button key={place.id} type="button" onClick={() => goToPlace(place)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl px-3 py-2 text-left hover:bg-muted">
                <span className="truncate text-sm font-semibold">{place.name}</span>
                <span className="rounded-full border border-glass-border px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{place.kind}</span>
                {place.detail && <span className="col-span-2 truncate text-xs text-muted-foreground">{place.detail}</span>}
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
        <VibeMap ref={map} pins={visible} spots={spots.data ?? []} layer={layer} myId={myId} placing={placing !== null} onPick={pickSpot} onSelect={setSelected} onSpot={item => setCafeId(item.id)} />

        <div className="absolute right-3 top-14 z-10 flex flex-col items-end gap-1">
          <Button variant="outline" size="icon" aria-label="Zoom in" onClick={() => map.current?.zoomIn()} className="h-9 w-9 bg-background"><Plus className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" aria-label="Zoom out" onClick={() => map.current?.zoomOut()} className="h-9 w-9 bg-background"><Minus className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" aria-label="Reset map" onClick={() => map.current?.reset()} className="h-9 w-9 bg-background"><RotateCcw className="h-4 w-4" /></Button>
          <div role="group" aria-label="Map view" className="mt-1 flex flex-col overflow-hidden rounded-xl border border-glass-border bg-background">
            {VIEWS.map(([value, label]) => (
              <button key={value} type="button" aria-pressed={layer === value} onClick={() => setLayer(value)} className={cn("px-2.5 py-1.5 text-[10px] font-bold text-muted-foreground", layer === value && "bg-gradient-vyzun text-primary-foreground")}>{label}</button>
            ))}
          </div>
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
          onClick={openCafe}
          className={cn(chip, "left-3 top-14 max-w-[62%] border-emerald/50")}
        >
          <Store className="h-3.5 w-3.5 shrink-0 text-emerald" /> <span>Advertise Your Café / Spot here · $99/mo</span>
        </button>

        {placing && <p role="status" className="absolute inset-x-6 top-28 z-10 rounded-xl bg-background px-3 py-2 text-center text-xs font-semibold">{placing === "spot" ? "Tap the map where your café or spot is" : "Tap any spot to drop your pin"} · <button className="text-cyan underline" onClick={() => { if (placing === "spot") setCafeOpen(true); setPlacing(null); }}>Cancel</button></p>}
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
      <ActionDialog title={cafeOpen ? "Claim Your Café / Spot Pin ($99/mo)" : null} description="Your pin shows to you as a preview first. It goes live for everyone after the $99/mo payment." onClose={() => setCafeOpen(false)}>
        <input value={cafe.name} onChange={e => setCafe(form => ({ ...form, name: e.target.value }))} maxLength={60} placeholder="Café / Spot name" aria-label="Café or spot name" className={field} />
        <input value={cafe.offer} onChange={e => setCafe(form => ({ ...form, offer: e.target.value }))} maxLength={120} placeholder="Tagline or student offer (optional)" aria-label="Tagline or student offer" className={field} />
        <div className="space-y-2">
          <p className="text-xs font-semibold">Location</p>
          <form onSubmit={findCafePlace} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <input value={cafeQuery} onChange={e => setCafeQuery(e.target.value)} type="search" autoComplete="off" maxLength={120} placeholder="Search street, area or town" aria-label="Search café location" className={field} />
            <Button type="submit" variant="outline" disabled={cafeQuery.trim().length < 2 || cafeSearch === "loading"}>{cafeSearch === "loading" ? "Finding…" : "Find"}</Button>
          </form>
          {cafeSearch === "error" && <p role="alert" className="text-xs text-muted-foreground">Search isn't reachable right now. Tap the spot on the map instead.</p>}
          {cafeSearch === "done" && cafePlaces.length === 0 && <p role="status" className="text-xs text-muted-foreground">No place found. Try another spelling, or tap the spot on the map.</p>}
          {cafePlaces.map(place => (
            <button key={place.id} type="button" onClick={() => chooseCafePlace(place)} className="block w-full rounded-xl border border-glass-border px-3 py-2 text-left hover:bg-muted">
              <span className="block truncate text-sm font-semibold">{place.name}</span>
              {place.detail && <span className="block truncate text-xs text-muted-foreground">{place.detail}</span>}
            </button>
          ))}
          <Button type="button" variant="outline" className="w-full" onClick={() => { setCafeOpen(false); setPlacing("spot"); }}><MapPin />Tap the spot on the map</Button>
          <p role="status" className="text-xs text-muted-foreground">{cafe.at ? <>Pin location: <span className="font-semibold text-foreground">{spotWhere(cafe.label, cafe.at)}</span></> : "No location chosen yet."}</p>
        </div>
        {cafeError && <p role="alert" className="text-xs font-semibold text-destructive">{cafeError}</p>}
        <Button className="bg-gradient-gold text-background" disabled={cafeSaving || !cafe.at || cafe.name.trim().length < 2} onClick={() => void saveCafe()}><Store />{cafeSaving ? "Saving…" : mySpot ? "Update preview pin" : "Place preview pin"}</Button>
      </ActionDialog>
      <ActionDialog title={shownCafe ? `☕ ${shownCafe.name}` : null} description={shownCafe ? (isSpotLive(shownCafe) ? "Sponsored café / spot" : "Preview · not visible to others until the $99/mo payment is made") : undefined} onClose={() => setCafeId(null)}>
        {shownCafe && <>
          {shownCafe.offer && <p className="rounded-xl border border-gold/50 px-3 py-2 text-sm font-semibold">{shownCafe.offer}</p>}
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" /><span className="min-w-0 break-words">{spotWhere(shownCafe.place_label, shownCafe)}</span></p>
          <Button asChild className="bg-gradient-gold text-background"><a href={directionsUrl(shownCafe)} target="_blank" rel="noreferrer"><Navigation />Claim Offer / Directions</a></Button>
          {shownCafe.owner_id === myId && <>
            {!isSpotLive(shownCafe) && <Button className="bg-gradient-vyzun" onClick={() => { setCafeId(null); onPay(SPOT_PIN); }}>Activate for everyone · $99/mo</Button>}
            <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => { setCafeId(null); openCafe(); }}>Edit</Button><Button variant="outline" className="border-destructive/60 text-destructive" onClick={() => void removeCafe(shownCafe)}>Remove</Button></div>
          </>}
        </>}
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
