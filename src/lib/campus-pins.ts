import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type CampusPin = {
  id: string; user_id: string; emoji: string; note: string; lat: number; lng: number; expires_at: string;
  hint_price_cents?: number | null | undefined; glow?: boolean | undefined;
  username?: string | undefined; avatar_url?: string | null | undefined; pending?: boolean | undefined;
};
export type MapFilter = "all" | "friends" | "near";
export type LatLng = { lat: number; lng: number };
/** Every kind of place the search returns, normalized so each is framed and labelled the same way anywhere in the world. */
export type PlaceType = "country" | "region" | "district" | "subdistrict" | "city" | "town" | "village" | "hamlet" | "neighbourhood" | "university" | "college" | "school" | "landmark" | "street" | "place";
/** South-west and north-east corners. */
export type Bounds = [[number, number], [number, number]];
/** `kind` is the readable label ("Village", "School"); `lat`/`lng` is the place's own point; `area` is true when `bounds` is its real outline rather than its usual size around that point. */
export type PlaceResult = { id: string; name: string; detail: string; kind: string; type: PlaceType; lat: number; lng: number; bounds: Bounds; area: boolean };
export type PlaceSearch = { places: PlaceResult[]; note?: string };
export type MapLayer = "street" | "satellite" | "hybrid";
/** A café or local spot pin. Only "active" spots inside their paid period are shown to everyone; a "preview" is visible to its owner alone. */
export type SponsoredSpot = { id: string; owner_id: string; name: string; offer: string; place_label: string; lat: number; lng: number; status: string; active_until: string | null };

export const PIN_EMOJIS = ["📍", "✨", "🔥", "💜", "👀", "🎧", "📚", "☕", "🏀", "🎉"] as const;
export const campusPinsKey = ["campus-pins"] as const;
/** Opening view: the whole world. No campus or region is built in. */
export const WORLD_VIEW = { lat: 20, lng: 0, zoom: 2 } as const;
/** Paid hint unlock tiers, in US cents. */
export const HINT_TIERS = [10, 25, 50, 99] as const;
export const NEAR_ME_KM = 25;
export const SEARCH_DEBOUNCE_MS = 350;
export const sponsoredSpotsKey = ["sponsored-spots"] as const;
const PIN_FIELDS = "id,user_id,emoji,note,lat,lng,expires_at,hint_price_cents,glow";

export function formatHintPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function liveCampusPins(pins: CampusPin[], now = Date.now()): CampusPin[] {
  return pins.filter(pin => Date.parse(pin.expires_at) > now);
}

/** Pins are stored to ~1 m precision and kept inside the mappable world. */
export function normalizePinLocation(lat: number, lng: number): LatLng {
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return { lat: Math.round(Math.min(85, Math.max(-85, lat)) * 1e5) / 1e5, lng: Math.round(wrapped * 1e5) / 1e5 };
}

export function distanceKm(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** "Friends" keeps pins by people I vibe with; "Near Me" keeps pins within NEAR_ME_KM of my area. */
export function filterPins(pins: CampusPin[], filter: MapFilter, opts: { friendIds?: ReadonlySet<string>; near?: LatLng | null } = {}): CampusPin[] {
  if (filter === "friends") return pins.filter(pin => opts.friendIds?.has(pin.user_id) ?? false);
  const near = opts.near;
  if (filter === "near" && near) return pins.filter(pin => distanceKm(near, pin) <= NEAR_ME_KM);
  return pins;
}

/** "@name" jumps to a friend's pin; anything else of 2+ characters is a place search. */
export function parseMapSearch(raw: string): { kind: "user"; username: string } | { kind: "place"; query: string } | null {
  const text = raw.trim();
  if (text.startsWith("@")) {
    const username = text.slice(1).replace(/[^a-zA-Z0-9._]/g, "").toLowerCase();
    return username.length >= 2 ? { kind: "user", username } : null;
  }
  return text.length >= 2 ? { kind: "place", query: text.slice(0, 120) } : null;
}

const placeCache = new Map<string, PlaceSearch>();
/** Campus short names that OpenStreetMap doesn't know, expanded before searching. */
const PLACE_ALIASES: Record<string, string> = { mjpru: "Mahatma Jyotiba Phule Rohilkhand University" };
/** Words that mean "a kind of place" (English and romanized Hindi) and the kind OpenStreetMap files them under. */
const PLACE_KINDS: Record<string, string> = {
  school: "school", schools: "school", skul: "school", vidyalay: "school", vidyalaya: "school", pathshala: "school",
  college: "college", colleges: "college", kolej: "college", university: "university", vishvavidyalay: "university",
  hospital: "hospital", aspatal: "hospital", clinic: "clinic", bank: "bank", cafe: "cafe", restaurant: "restaurant", hotel: "hotel", library: "library", pharmacy: "pharmacy",
};
const FILLER_WORDS = new Set(["in", "near", "at", "the", "of", "primary", "public", "govt", "government", "me"]);
const TYPE_OF: Record<string, PlaceType> = {
  continent: "country", country: "country", state: "region", region: "region", province: "region",
  state_district: "district", county: "district", district: "district",
  subdistrict: "subdistrict", tehsil: "subdistrict", block: "subdistrict", city_district: "subdistrict",
  city: "city", town: "town", municipality: "town", borough: "town", village: "village",
  hamlet: "hamlet", isolated_dwelling: "hamlet", locality: "hamlet", farm: "hamlet",
  suburb: "neighbourhood", neighbourhood: "neighbourhood", quarter: "neighbourhood", residential: "neighbourhood",
  university: "university", college: "college", school: "school", kindergarten: "school",
};

/** Normalizes OpenStreetMap's own category and kind into one PlaceType. */
export function placeType(category: string, kind: string): PlaceType {
  if (category === "highway") return "street";
  const known = TYPE_OF[kind];
  if (known) return known;
  return !category || category === "place" || category === "boundary" ? "place" : "landmark";
}

/** For each type: the widest and closest zoom it may be framed at, the zoom used when only its point is known, and its usual size in km. */
export const PLACE_FRAMES: Record<PlaceType, { min: number; max: number; point: number; km: number }> = {
  country: { min: 3, max: 7, point: 5, km: 1500 }, region: { min: 5, max: 9, point: 7, km: 300 },
  district: { min: 8, max: 11, point: 10, km: 60 }, subdistrict: { min: 10, max: 13, point: 12, km: 15 },
  city: { min: 11, max: 14, point: 13, km: 10 }, town: { min: 14, max: 16, point: 14, km: 4 },
  village: { min: 14, max: 16, point: 15, km: 2 }, hamlet: { min: 14, max: 16, point: 16, km: 1 }, neighbourhood: { min: 14, max: 16, point: 15, km: 1.5 },
  university: { min: 15, max: 17, point: 16, km: 0.8 }, college: { min: 15, max: 17, point: 16, km: 0.5 }, school: { min: 15, max: 17, point: 17, km: 0.3 },
  landmark: { min: 16, max: 18, point: 17, km: 0.2 }, street: { min: 16, max: 18, point: 17, km: 0.3 }, place: { min: 14, max: 17, point: 16, km: 1 },
};

/** A box of the given size centred on a point. */
export function boundsAround(at: LatLng, km: number): Bounds {
  const dLat = km / 2 / 111, dLng = km / 2 / (111 * Math.max(0.05, Math.cos((at.lat * Math.PI) / 180)));
  return [[at.lat - dLat, at.lng - dLng], [at.lat + dLat, at.lng + dLng]];
}

/** Where the camera goes for a found place. `fitZoom` is the zoom at which its outline fills the map; a place known only as a point uses its type's usual zoom. */
export function framePlace(place: Pick<PlaceResult, "type" | "lat" | "lng" | "bounds" | "area">, fitZoom: number): LatLng & { zoom: number } {
  const frame = PLACE_FRAMES[place.type];
  if (!place.area || !Number.isFinite(fitZoom)) return { lat: place.lat, lng: place.lng, zoom: frame.point };
  const fit = Math.floor(fitZoom);
  const zoom = Math.min(frame.max, Math.max(frame.min, fit));
  // An outline that fits is shown whole; one too big for its widest allowed zoom is centred on the place's own point instead.
  if (fit < frame.min) return { lat: place.lat, lng: place.lng, zoom };
  const [[s, w], [n, e]] = place.bounds;
  return { lat: (s + n) / 2, lng: (w + e) / 2, zoom };
}

const HINDI_CONSONANTS: Record<string, string> = Object.fromEntries(Object.entries({ क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", क़: "q", ख़: "kh", ग़: "g", ज़: "z", ड़: "r", ढ़: "rh", फ़: "f" }).map(([letter, latin]) => [letter.normalize("NFD"), latin]));
const HINDI_VOWELS: Record<string, string> = { अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o" };

/** Spells a Hindi (Devanagari) place name in Latin letters, e.g. "मुंडा पांडे" → "munda pande"; null when the text has no Hindi letters. */
export function romanizeHindi(text: string): string | null {
  if (!/[\u0900-\u097F]/.test(text)) return null;
  return text.normalize("NFD").split(/\s+/).filter(Boolean).map(word => {
    // Each syllable: consonant, vowel ("a" when implied, marked soft so it can drop out), trailing nasal.
    const parts: Array<{ c: string; v: string; soft: boolean; tail: string }> = [];
    const chars = [...word];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i] ?? "";
      const last = parts[parts.length - 1];
      const base = HINDI_CONSONANTS[ch];
      if (base !== undefined) {
        const dotted = chars[i + 1] === "\u093C" ? HINDI_CONSONANTS[`${ch}\u093C`] : undefined;
        if (dotted !== undefined) i++;
        parts.push({ c: dotted ?? base, v: "a", soft: true, tail: "" });
      } else if (HINDI_VOWELS[ch] !== undefined) {
        const vowel = HINDI_VOWELS[ch] ?? "";
        if (ch >= "\u093E" && last) { last.v = vowel; last.soft = false; }
        else parts.push({ c: "", v: vowel, soft: false, tail: "" });
      } else if (ch === "\u094D" && last) { last.v = ""; last.soft = false; }
      else if ((ch === "\u0902" || ch === "\u0901") && last) last.tail = /^[pbm]/.test(HINDI_CONSONANTS[chars[i + 1] ?? ""] ?? "") ? "m" : "n";
      else if (/[a-z0-9]/i.test(ch)) parts.push({ c: ch.toLowerCase(), v: "", soft: false, tail: "" });
    }
    // Spoken Hindi drops the implied "a" at the end of a word and between two voiced syllables (रामपुर → rampur).
    for (let i = parts.length - 1; i > 0; i--) {
      const part = parts[i], next = parts[i + 1], before = parts[i - 1];
      if (!part?.soft || part.tail) continue;
      if (!next || (next.c && next.v && before?.v)) part.v = "";
    }
    return parts.map(part => part.c + part.v + part.tail).join("");
  }).join(" ");
}

const words = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const nameWords = (text: string) => words(text).filter(word => !FILLER_WORDS.has(word) && !(word in PLACE_KINDS));

/** How many of the searched words a result carries (by their first letters). Zero means it is only the engine's guess. */
function matchCount(query: string, place: PlaceResult & { haystack?: string }) {
  const hay = words(place.haystack ?? `${place.name} ${place.detail}`);
  return nameWords(query).filter(word => { const stem = word.slice(0, Math.min(word.length, 4)); return hay.some(h => h.startsWith(stem)); }).length;
}
const matchesQuery = (query: string, place: PlaceResult & { haystack?: string }) => matchCount(query, place) > 0;
const matchesWholeName = (query: string, place: PlaceResult & { haystack?: string }) => { const wanted = nameWords(query).length; return wanted > 0 && matchCount(query, place) === wanted; };

const kindLabel = (kind: string) => kind.replace(/_/g, " ").replace(/^./, c => c.toUpperCase());

type Found = PlaceResult & { haystack: string };

/** `box` is [south, west, north, east] and is passed only when it is the place's real outline. */
function makePlace(id: string, name: string, detail: string, category: string, kind: string, lat: number, lng: number, box: number[] | undefined, haystack: string): Found {
  const type = placeType(category, kind);
  const [s, w, n, e] = box ?? [];
  const area = s !== undefined && w !== undefined && n !== undefined && e !== undefined && [s, w, n, e].every(Number.isFinite) && n > s && e > w;
  const label = kindLabel(kind in TYPE_OF || type === "landmark" || type === "street" ? kind : type);
  return { id, name, detail, kind: label, type, lat, lng, bounds: area ? [[s, w], [n, e]] : boundsAround({ lat, lng }, PLACE_FRAMES[type].km), area, haystack: `${haystack} ${kind}` };
}

const SETTLEMENTS = new Set<PlaceType>(["city", "town", "village", "hamlet", "neighbourhood"]);
const ADMIN_AREAS = new Set<PlaceType>(["region", "district", "subdistrict"]);
/** Order for results that match equally well: named places first, then single buildings, then roads, so a village search never lands on a highway. */
function byRelevance(query: string) {
  const tier = (place: Found) => (place.type === "street" ? 2 : place.type === "landmark" ? 1 : 0);
  return (x: Found, y: Found) => {
    const words = matchCount(query, y) - matchCount(query, x);
    if (words) return words;
    if (tier(x) !== tier(y)) return tier(x) - tier(y);
    // "Moradabad" the city comes before the district of the same name.
    if (x.name.toLowerCase() === y.name.toLowerCase()) return Number(ADMIN_AREAS.has(x.type) && SETTLEMENTS.has(y.type)) - Number(ADMIN_AREAS.has(y.type) && SETTLEMENTS.has(x.type));
    return 0;
  };
}

/** OpenStreetMap Nominatim, unfiltered: villages, hamlets, schools and landmarks all come back. `around` limits it to a small area. */
async function nominatim(query: string, signal?: AbortSignal, around?: LatLng): Promise<Found[]> {
  const area = around ? `&bounded=1&viewbox=${around.lng - 0.07},${around.lat + 0.07},${around.lng + 0.07},${around.lat - 0.07}` : "";
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&namedetails=1&q=${encodeURIComponent(query)}${area}`;
  const res = await fetch(url, { ...(signal ? { signal } : {}), headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("place_search_failed");
  const rows = (await res.json()) as Array<{ place_id?: number; display_name?: string; name?: string; lat?: string; lon?: string; boundingbox?: string[]; osm_type?: string; category?: string; type?: string; addresstype?: string; namedetails?: Record<string, string> | null }>;
  const places: Found[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const lat = Number(row.lat), lng = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const full = row.display_name ?? "";
    const kind = (row.category === "boundary" || row.category === "place" ? row.addresstype : row.type) || row.type || "place";
    const [s, n, w, e] = (row.boundingbox ?? []).map(Number);
    // A single point has no outline; the box sent with it is only a guess at its size.
    const box = row.osm_type !== "node" && s !== undefined && n !== undefined && w !== undefined && e !== undefined ? [s, w, n, e] : undefined;
    places.push(makePlace(`n${row.place_id ?? `${lat},${lng}`}`, row.name || full.split(",")[0] || "Unnamed place", full.split(",").slice(1).join(",").trim(), row.category ?? "", kind, lat, lng, box, `${full} ${Object.values(row.namedetails ?? {}).join(" ")}`));
  }
  return places;
}

/** Spelling-tolerant backup (Photon, also OpenStreetMap data) for names the first search misses. */
async function photon(query: string, signal?: AbortSignal): Promise<Found[]> {
  const res = await fetch(`https://photon.komoot.io/api/?limit=8&q=${encodeURIComponent(query)}`, signal ? { signal } : {});
  if (!res.ok) throw new Error("place_search_failed");
  const body = (await res.json()) as { features?: Array<{ geometry?: { coordinates?: number[] }; properties?: Record<string, unknown> }> };
  const places: Found[] = [];
  for (const feature of body.features ?? []) {
    const [lng, lat] = feature.geometry?.coordinates ?? [];
    if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const props = feature.properties ?? {};
    const text = (key: string) => (typeof props[key] === "string" ? (props[key] as string) : "");
    const detail = [...new Set([text("city"), text("county"), text("state"), text("country")].filter(Boolean))].join(", ");
    const kind = (text("osm_key") === "boundary" ? text("type") : text("osm_value")) || "place";
    const [w, n, e, s] = Array.isArray(props["extent"]) ? (props["extent"] as number[]) : [];
    const box = w !== undefined && n !== undefined && e !== undefined && s !== undefined ? [s, w, n, e] : undefined;
    const name = text("name") || detail || "Unnamed place";
    places.push(makePlace(`p${String(props["osm_id"] ?? `${lat},${lng}`)}`, name, detail, text("osm_key"), kind, lat, lng, box, `${name} ${detail}`));
  }
  return places;
}

/** Asks both engines together for each spelling until one spelling returns a real match; otherwise keeps the engines' best guesses. */
async function lookUp(spellings: string[], signal?: AbortSignal): Promise<{ places: Found[]; reached: boolean }> {
  const guesses: Found[] = [];
  let reached = false;
  for (const spelling of spellings) {
    const answers = await Promise.all([nominatim, photon].map(engine => engine(spelling, signal).catch((error: unknown) => { if (signal?.aborted) throw error; return null; })));
    const found = answers.flatMap(answer => answer ?? []);
    if (answers.some(answer => answer !== null)) reached = true;
    // Results carrying more of the searched words come first; none are thrown away for being small or obscure.
    const real = found.filter(place => matchesQuery(spelling, place)).sort(byRelevance(spelling));
    if (real.length) return { places: real, reached };
    guesses.push(...found);
  }
  return { places: guesses, reached };
}

function tidy(places: Found[]): PlaceResult[] {
  const seen = new Set<string>();
  const out: PlaceResult[] = [];
  for (const { haystack: _haystack, ...place } of places) {
    const key = `${place.name.toLowerCase()}|${place.lat.toFixed(3)}|${place.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(place);
  }
  return out.slice(0, 10);
}

/** Worldwide place search on OpenStreetMap data. Callers debounce and pass an abort signal. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceSearch> {
  const key = query.trim().toLowerCase();
  const hit = placeCache.get(key);
  if (hit) return hit;
  const text = PLACE_ALIASES[key] ?? query.trim();
  const roman = romanizeHindi(text);
  const spellings = roman && roman !== text.toLowerCase() ? [text, roman] : [text];
  let { places, reached } = await lookUp(spellings, signal);
  let note: string | undefined;
  // "Mundha Pande school": when no place carries the whole name, find the village and list that kind of place around it.
  const plain = words(roman ?? text);
  const kind = plain.map(word => PLACE_KINDS[word]).find(Boolean);
  const rest = plain.filter(word => !(word in PLACE_KINDS)).join(" ");
  const wholeNameFound = places.some(place => spellings.some(spelling => matchesWholeName(spelling, place)) && /school|college|university|hospital|clinic|bank|cafe|restaurant|hotel|library|pharmacy/i.test(place.kind));
  if (kind && rest.length >= 2 && !wholeNameFound) {
    const anchor = (await lookUp([rest], signal)).places.find(place => matchesWholeName(rest, place));
    if (anchor) {
      const nearby = await nominatim(kind, signal, anchor).catch((error: unknown) => { if (signal?.aborted) throw error; return [] as Found[]; });
      places = [...nearby, anchor, ...places.filter(place => matchesWholeName(rest, place))];
      reached = true;
      if (!nearby.length) note = `No ${kind} is mapped by name around ${anchor.name} yet. Open ${anchor.name} and switch to Satellite to spot the building.`;
    }
  }
  if (!reached) throw new Error("place_search_failed");
  const result: PlaceSearch = { places: tidy(places), ...(note ? { note } : {}) };
  if (placeCache.size > 50) placeCache.clear();
  placeCache.set(key, result);
  return result;
}

type PinRow = { id: string; user_id: string; emoji: string; note: string; lat: number | null; lng: number | null; expires_at: string; hint_price_cents: number | null; glow: boolean };
function toPin(row: PinRow, person?: { username: string | null; avatar_url: string | null }): CampusPin | null {
  if (row.lat === null || row.lng === null) return null;
  return { ...row, lat: Number(row.lat), lng: Number(row.lng), username: person?.username ?? undefined, avatar_url: person?.avatar_url ?? null };
}

/** Finds the live pin shared by @username, or null when they have none. */
export async function findPinByUsername(username: string): Promise<CampusPin | null> {
  const { data: person } = await supabase.from("profiles").select("id,username,avatar_url").ilike("username", username.replace(/[%_]/g, "")).maybeSingle();
  if (!person) return null;
  const { data } = await supabase.from("campus_pins").select(PIN_FIELDS).eq("user_id", person.id).gt("expires_at", new Date().toISOString()).maybeSingle();
  return data ? toPin(data, person) : null;
}

/** Ids of the people I vibe with (follow rows are only readable by their owner). */
export function useFriendIds(myId?: string) {
  return useQuery({
    queryKey: ["vibe-friend-ids", myId],
    enabled: !!myId,
    staleTime: 60_000,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from("social_connections").select("following_id").eq("follower_id", myId ?? "").limit(1000);
      if (error) throw error;
      return new Set((data ?? []).map(row => row.following_id));
    },
  });
}

/** Live pins: initial load plus realtime refresh whenever anyone drops, moves or removes a pin. */
export function useCampusPins() {
  const cache = useQueryClient();
  const pins = useQuery({
    queryKey: campusPinsKey,
    staleTime: 30_000,
    refetchInterval: 5 * 60_000, // drops pins that pass their 24h window
    queryFn: async (): Promise<CampusPin[]> => {
      const { data, error } = await supabase.from("campus_pins").select(PIN_FIELDS).gt("expires_at", new Date().toISOString()).not("lat", "is", null).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      const ids = [...new Set((data ?? []).map(p => p.user_id))];
      const { data: people } = ids.length ? await supabase.from("profiles").select("id,username,avatar_url").in("id", ids) : { data: [] };
      return (data ?? []).flatMap(p => toPin(p, people?.find(x => x.id === p.user_id)) ?? []);
    },
  });
  useEffect(() => {
    const channel = supabase
      .channel(`campus-pins-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "campus_pins" }, () => { void cache.invalidateQueries({ queryKey: campusPinsKey }); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [cache]);
  useEffect(() => {
    const times = (pins.data ?? []).map(pin => Date.parse(pin.expires_at)).filter(time => time > Date.now());
    if (!times.length) return;
    const timer = setTimeout(() => cache.setQueryData<CampusPin[]>(campusPinsKey, rows => liveCampusPins(rows ?? [])), Math.max(1, Math.min(...times) - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [pins.data, cache]);
  return pins;
}

/** A sponsored spot is public only while it is active and inside its paid period. */
export function isSpotLive(spot: Pick<SponsoredSpot, "status" | "active_until">, now = Date.now()) {
  return spot.status === "active" && !!spot.active_until && Date.parse(spot.active_until) > now;
}

export function directionsUrl(at: LatLng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${at.lat},${at.lng}`;
}

/** Usernames starting with the typed letters, for the search dropdown. */
export async function suggestUsernames(prefix: string): Promise<string[]> {
  const clean = prefix.replace(/[%_]/g, "");
  if (clean.length < 2) return [];
  const { data } = await supabase.from("profiles").select("username").ilike("username", `${clean}%`).order("username").limit(5);
  return (data ?? []).flatMap(row => (row.username ? [row.username] : []));
}

/** Sponsored café / spot pins this person may see: live ones, plus their own preview. */
export function useSponsoredSpots(myId?: string) {
  return useQuery({
    queryKey: [...sponsoredSpotsKey, myId ?? null],
    staleTime: 60_000,
    queryFn: async (): Promise<SponsoredSpot[]> => {
      const { data, error } = await supabase.from("sponsored_spots").select("id,owner_id,name,offer,place_label,lat,lng,status,active_until").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []).map(row => ({ ...row, lat: Number(row.lat), lng: Number(row.lng) }));
    },
  });
}
