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
export type PlaceResult = { id: string; name: string; detail: string; lat: number; lng: number; bounds?: [[number, number], [number, number]] };

export const PIN_EMOJIS = ["📍", "✨", "🔥", "💜", "👀", "🎧", "📚", "☕", "🏀", "🎉"] as const;
export const campusPinsKey = ["campus-pins"] as const;
/** Default view: UCLA campus. */
export const DEFAULT_CENTER: LatLng = { lat: 34.0689, lng: -118.4452 };
export const DEFAULT_ZOOM = 16;
/** Paid hint unlock tiers, in US cents. */
export const HINT_TIERS = [10, 25, 50, 99] as const;
export const NEAR_ME_KM = 25;
export const SEARCH_DEBOUNCE_MS = 600;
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

/** "@name" jumps to a friend's pin; anything else of 3+ characters is a place search. */
export function parseMapSearch(raw: string): { kind: "user"; username: string } | { kind: "place"; query: string } | null {
  const text = raw.trim();
  if (text.startsWith("@")) {
    const username = text.slice(1).replace(/[^a-zA-Z0-9._]/g, "").toLowerCase();
    return username.length >= 2 ? { kind: "user", username } : null;
  }
  return text.length >= 3 ? { kind: "place", query: text.slice(0, 120) } : null;
}

const placeCache = new Map<string, PlaceResult[]>();
/** Campus short names that OpenStreetMap doesn't know, expanded before searching. */
const PLACE_ALIASES: Record<string, string> = { mjpru: "Mahatma Jyotiba Phule Rohilkhand University" };

async function nominatim(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { ...(signal ? { signal } : {}), headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("place_search_failed");
  const rows = (await res.json()) as Array<{ place_id?: number; display_name?: string; name?: string; lat?: string; lon?: string; boundingbox?: string[] }>;
  const places: PlaceResult[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const lat = Number(row.lat), lng = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const full = row.display_name ?? "";
    const box = (row.boundingbox ?? []).map(Number);
    const [s, n, w, e] = box;
    const place: PlaceResult = { id: `n${row.place_id ?? `${lat},${lng}`}`, name: row.name || full.split(",")[0] || "Unnamed place", detail: full.split(",").slice(1).join(",").trim(), lat, lng };
    if (s !== undefined && n !== undefined && w !== undefined && e !== undefined && box.every(Number.isFinite)) place.bounds = [[s, w], [n, e]];
    places.push(place);
  }
  return places;
}

/** Typo-tolerant backup (Photon, also OpenStreetMap data) for names the first search misses. */
async function photon(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const res = await fetch(`https://photon.komoot.io/api/?limit=6&q=${encodeURIComponent(query)}`, signal ? { signal } : {});
  if (!res.ok) throw new Error("place_search_failed");
  const body = (await res.json()) as { features?: Array<{ geometry?: { coordinates?: number[] }; properties?: Record<string, unknown> }> };
  const places: PlaceResult[] = [];
  for (const feature of body.features ?? []) {
    const [lng, lat] = feature.geometry?.coordinates ?? [];
    if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const props = feature.properties ?? {};
    const text = (key: string) => (typeof props[key] === "string" ? (props[key] as string) : "");
    const detail = [...new Set([text("city"), text("state"), text("country")].filter(Boolean))].join(", ");
    const place: PlaceResult = { id: `p${String(props["osm_id"] ?? `${lat},${lng}`)}`, name: text("name") || detail || "Unnamed place", detail, lat, lng };
    const extent = Array.isArray(props["extent"]) ? (props["extent"] as number[]) : [];
    const [w, n, e, s] = extent;
    if (w !== undefined && n !== undefined && e !== undefined && s !== undefined && extent.every(Number.isFinite)) place.bounds = [[s, w], [n, e]];
    places.push(place);
  }
  return places;
}

/** Worldwide place search on OpenStreetMap data. Callers debounce and pass an abort signal. */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const key = query.toLowerCase();
  const hit = placeCache.get(key);
  if (hit) return hit;
  const text = PLACE_ALIASES[key] ?? query;
  let places = await nominatim(text, signal).catch((error: unknown) => { if (signal?.aborted) throw error; return null; });
  if (!places?.length) {
    const backup = await photon(text, signal).catch((error: unknown) => { if (signal?.aborted || !places) throw error; return [] as PlaceResult[]; });
    places = backup;
  }
  if (placeCache.size > 50) placeCache.clear();
  placeCache.set(key, places);
  return places;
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
