import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { WORLD_VIEW, framePlace, isSpotLive, type CampusPin, type LatLng, type MapLayer, type PlaceResult, type SponsoredSpot } from "@/lib/campus-pins";

export type VibeMapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Returns to the last searched place, or to the whole world when nothing has been searched. */
  reset: () => void;
  /** A found place is framed by its type and outline; a bare point flies to the given zoom. */
  flyTo: (target: PlaceResult | (LatLng & { zoom: number })) => void;
  /** Shows a marker on a searched place (not a user pin), or clears it with null. */
  markPlace: (place: (LatLng & { name: string }) | null) => void;
};

type Props = { pins: CampusPin[]; spots: SponsoredSpot[]; myId?: string | undefined; placing: boolean; layer: MapLayer; onPick: (spot: LatLng) => void; onSelect: (pin: CampusPin) => void; onSpot: (spot: SponsoredSpot) => void };

/** The map zooms past the sharpest tiles each source has (`native`) by enlarging them, so villages and streets can be inspected closely. */
const MAX_ZOOM = 21;
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const ESRI = 'Imagery © <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>, Maxar, Earthstar Geographics';
const NAMES = '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>';
// Sharp photos stop at zoom 18 in many rural areas (deeper tiles are blank placeholders), so every region enlarges from 18 the same way.
const IMAGERY = { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", native: 18, attribution: ESRI };
/** `names` adds road, place and school names drawn from OpenStreetMap, the same data the street map shows, so Hybrid is labelled everywhere Street is. */
const LAYERS: Record<MapLayer, { title: string; tiles: ReadonlyArray<{ url: string; native: number; attribution: string }>; names: boolean }> = {
  street: { title: "Street map", tiles: [{ url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", native: 19, attribution: OSM }], names: false },
  satellite: { title: "Satellite photos", tiles: [IMAGERY], names: false },
  hybrid: { title: "Satellite photos", tiles: [IMAGERY], names: true },
};
const NAMES_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const TILE_RETRIES = 2;

type StyleLayer = { id: string; type: string; source?: string; "source-layer"?: string; paint?: Record<string, unknown>; [key: string]: unknown };
/** Keeps only the written labels, icons and borders of the street style, adds faint road lines, and gives every label a white outline so it reads over photos. */
async function namesStyle(signal: AbortSignal) {
  const res = await fetch(NAMES_STYLE, { signal });
  if (!res.ok) throw new Error("names_style_failed");
  const style = (await res.json()) as { glyphs?: string; sprite?: unknown; sources?: Record<string, { type?: string }>; layers?: StyleLayer[] };
  const source = Object.entries(style.sources ?? {}).find(([, value]) => value.type === "vector");
  if (!source || !style.glyphs) throw new Error("names_style_failed");
  const kept = (style.layers ?? []).filter(layer => layer.source === source[0] && (layer.type === "symbol" || (layer.type === "line" && layer["source-layer"] === "boundary")));
  const layers: StyleLayer[] = [
    { id: "vz-roads", type: "line", source: source[0], "source-layer": "transportation", minzoom: 8, filter: ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"], true, false], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-opacity": 0.45, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 14, 1.6, 18, 5] } },
    ...kept.map(layer => (layer.type === "symbol" ? { ...layer, paint: { ...layer.paint, "text-color": "#111827", "text-halo-color": "#ffffff", "text-halo-width": 2, "text-halo-blur": 0 } } : { ...layer, paint: { ...layer.paint, "line-color": "#ffffff" } })),
  ];
  return { version: 8 as const, glyphs: style.glyphs, ...(style.sprite ? { sprite: style.sprite } : {}), sources: { [source[0]]: source[1] }, layers };
}

function calm() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Marker body is built with DOM nodes (never HTML strings) so user text can't inject markup. */
function pinElement(pin: CampusPin, mine: boolean) {
  const root = document.createElement("div");
  root.className = `flex flex-col items-center ${pin.pending ? "opacity-70" : ""}`;
  const face = document.createElement("span");
  face.className = `grid h-11 w-11 place-items-center overflow-hidden rounded-[30%] border-2 bg-background text-xl shadow-[var(--glow-neon)] ${mine ? "border-gold" : "border-cyan"} ${pin.glow ? "vz-pin-glow" : ""}`;
  if (pin.avatar_url) {
    const img = document.createElement("img");
    img.src = pin.avatar_url; img.alt = ""; img.className = "h-full w-full object-cover";
    img.onerror = () => { img.remove(); face.textContent = pin.emoji; };
    face.append(img);
  } else face.textContent = pin.emoji;
  root.append(face);
  if (pin.avatar_url) {
    const badge = document.createElement("span");
    badge.className = "-mt-3 text-base"; badge.textContent = pin.emoji;
    root.append(badge);
  }
  const stem = document.createElement("span");
  stem.className = "h-2 w-0.5 bg-cyan";
  root.append(stem);
  return root;
}

/** Marker for a searched place: a magenta drop with the place name, clearly different from user pins. */
function placeElement(name: string) {
  const root = document.createElement("div");
  root.className = "flex w-40 flex-col items-center";
  const drop = document.createElement("span");
  drop.className = "mt-1.5 block h-6 w-6 rotate-45 rounded-[50%_50%_0_50%] border-2 border-background bg-magenta shadow-lg";
  const label = document.createElement("span");
  label.className = "mt-2 max-w-full truncate rounded-full border border-glass-border bg-background px-2 py-0.5 text-[10px] font-semibold text-foreground";
  label.textContent = name;
  root.append(drop, label);
  return root;
}

/** Marker for a sponsored café / spot: a glowing gold badge with its name. */
function spotElement(spot: SponsoredSpot) {
  const root = document.createElement("div");
  root.className = "flex w-40 flex-col items-center";
  const face = document.createElement("span");
  face.className = "vz-pin-glow grid h-11 w-11 place-items-center rounded-full border-2 border-gold bg-background text-xl";
  face.textContent = "☕";
  const label = document.createElement("span");
  label.className = "mt-1.5 max-w-full truncate rounded-full border border-gold bg-background px-2 py-0.5 text-[10px] font-bold text-foreground";
  label.textContent = isSpotLive(spot) ? spot.name : `${spot.name} · Preview`;
  root.append(face, label);
  return root;
}

const signature = (pin: CampusPin, mine: boolean) => [pin.lat, pin.lng, pin.emoji, pin.avatar_url, pin.glow, pin.pending, pin.username, pin.note, mine].join("|");

/** Real zoomable world map. Pins are drawn imperatively so dragging and zooming never re-render React. */
export const VibeMap = forwardRef<VibeMapHandle, Props>(function VibeMap({ pins, spots, myId, placing, layer, onPick, onSelect, onSpot }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const markers = useRef(new Map<string, { marker: Leaflet.Marker; sig: string }>());
  const spotMarkers = useRef(new Map<string, { marker: Leaflet.Marker; sig: string }>());
  const live = useRef({ pins, spots, myId, placing, layer, onPick, onSelect, onSpot });
  live.current = { pins, spots, myId, placing, layer, onPick, onSelect, onSpot };
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  // Which part failed to load, named to the person instead of being hidden.
  const [trouble, setTrouble] = useState<"images" | "names" | null>(null);
  const busy = useRef<HTMLParagraphElement>(null);
  const loading = useRef(new Set<string>());
  const names = useRef<{ layer: Leaflet.Layer | null; run: AbortController | null }>({ layer: null, run: null });
  const home = useRef<(LatLng & { zoom: number }) | null>(null);
  const [attempt, setAttempt] = useState(0);
  const tiles = useRef<Leaflet.TileLayer[]>([]);
  const place = useRef<{ target: (LatLng & { name: string }) | null; marker: Leaflet.Marker | null }>({ target: null, marker: null });

  // Leaflet ignores zoom taps while a zoom is animating, so quick taps on + / − are queued here and applied in turn.
  const wanted = useRef<number | null>(null);
  function stepZoom(delta: number) {
    const m = map.current;
    if (!m) return;
    wanted.current = Math.min(m.getMaxZoom(), Math.max(m.getMinZoom(), Math.round(wanted.current ?? m.getZoom()) + delta));
    m.setZoom(wanted.current);
  }

  /** The "Loading…" chip is switched directly on the element, so panning (which loads tiles) never re-renders React. */
  function setLoading(key: string, on: boolean) {
    if (on) loading.current.add(key); else loading.current.delete(key);
    if (busy.current) busy.current.hidden = loading.current.size === 0;
  }

  function drawLayer() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    for (const old of tiles.current) old.remove();
    names.current.run?.abort();
    names.current.layer?.remove();
    names.current = { layer: null, run: null };
    loading.current.clear();
    setLoading("", false);
    const view = LAYERS[live.current.layer];
    let loaded = 0, failed = 0;
    const tries = new WeakMap<object, number>();
    tiles.current = view.tiles.map((source, index) => {
      const tile = L.tileLayer(source.url, { maxZoom: MAX_ZOOM, maxNativeZoom: source.native, attribution: source.attribution, crossOrigin: true, zIndex: index + 1 });
      tile.on("loading", () => setLoading(`tiles${index}`, true));
      tile.on("load", () => setLoading(`tiles${index}`, false));
      tile.on("tileload", () => { loaded += 1; failed = 0; setTrouble(now => (now === "images" ? null : now)); });
      tile.on("tileerror", (event: Leaflet.TileErrorEvent) => {
        // A failed image is asked for again twice before it counts as a failure.
        const img = event.tile, count = tries.get(img) ?? 0;
        if (count < TILE_RETRIES && img.src) {
          tries.set(img, count + 1);
          const src = img.src;
          setTimeout(() => { if (tiles.current.includes(tile)) img.src = src; }, 700 * (count + 1));
          return;
        }
        failed += 1;
        if (failed >= 4 || loaded === 0) setTrouble("images");
      });
      return tile.addTo(m);
    });
    setTrouble(null);
    if (view.names) void drawNames();
  }

  async function drawNames() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    const run = new AbortController();
    names.current.run = run;
    setLoading("names", true);
    try {
      const [gl, plugin, worker, style] = await Promise.all([import("maplibre-gl"), import("@maplibre/maplibre-gl-leaflet"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"), namesStyle(run.signal), import("maplibre-gl/dist/maplibre-gl.css")]);
      if (run.signal.aborted || map.current !== m) return;
      gl.setWorkerUrl(worker.default);
      const layer = plugin.maplibreGL({ style: style as never, pane: "vz-names", interactive: false, attributionControl: { customAttribution: NAMES } });
      names.current.layer = layer;
      layer.addTo(m);
      const drawn = layer.getMaplibreMap();
      drawn.on("idle", () => setLoading("names", false));
      drawn.on("dataloading", () => setLoading("names", true));
      drawn.on("error", () => { if (names.current.layer === layer) { setLoading("names", false); setTrouble("names"); } });
    } catch {
      if (run.signal.aborted) return;
      setLoading("names", false);
      setTrouble("names");
    }
  }

  function drawPlace() {
    const L = lib.current, m = map.current;
    place.current.marker?.remove();
    place.current.marker = null;
    const target = place.current.target;
    if (!L || !m || !target) return;
    place.current.marker = L.marker([target.lat, target.lng], {
      icon: L.divIcon({ html: placeElement(target.name), className: "vz-pin", iconSize: [160, 60], iconAnchor: [80, 35] }),
      interactive: false, keyboard: false, alt: `Searched place: ${target.name}`, zIndexOffset: -100,
    }).addTo(m);
  }

  function syncMarkers() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    const { pins: list, myId: me } = live.current;
    const seen = new Set<string>();
    for (const pin of list) {
      seen.add(pin.id);
      const mine = pin.user_id === me;
      const sig = signature(pin, mine);
      const existing = markers.current.get(pin.id);
      if (existing?.sig === sig) continue;
      existing?.marker.remove();
      const label = `Pin by @${pin.username ?? "viber"}${pin.note ? `: ${pin.note}` : ""}`;
      const marker = L.marker([pin.lat, pin.lng], {
        icon: L.divIcon({ html: pinElement(pin, mine), className: "vz-pin", iconSize: [44, 56], iconAnchor: [22, 56] }),
        title: label, alt: label, keyboard: true, riseOnHover: true, zIndexOffset: pin.glow ? 500 : mine ? 250 : 0,
      });
      marker.on("click", () => {
        if (live.current.placing) return;
        const current = live.current.pins.find(p => p.id === pin.id);
        if (current) live.current.onSelect(current);
      });
      marker.addTo(m);
      markers.current.set(pin.id, { marker, sig });
    }
    for (const [id, entry] of markers.current) if (!seen.has(id)) { entry.marker.remove(); markers.current.delete(id); }
  }

  function syncSpots() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    const seen = new Set<string>();
    for (const spot of live.current.spots) {
      seen.add(spot.id);
      const sig = [spot.lat, spot.lng, spot.name, isSpotLive(spot)].join("|");
      const existing = spotMarkers.current.get(spot.id);
      if (existing?.sig === sig) continue;
      existing?.marker.remove();
      const label = `Sponsored spot: ${spot.name}`;
      const marker = L.marker([spot.lat, spot.lng], {
        icon: L.divIcon({ html: spotElement(spot), className: "vz-pin vz-spot", iconSize: [160, 68], iconAnchor: [80, 22] }),
        title: label, alt: label, keyboard: true, riseOnHover: true, zIndexOffset: 400,
      });
      marker.on("click", () => {
        if (live.current.placing) return;
        const current = live.current.spots.find(item => item.id === spot.id);
        if (current) live.current.onSpot(current);
      });
      marker.addTo(m);
      spotMarkers.current.set(spot.id, { marker, sig });
    }
    for (const [id, entry] of spotMarkers.current) if (!seen.has(id)) { entry.marker.remove(); spotMarkers.current.delete(id); }
  }

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    setStatus("loading");
    setTrouble(null);
    void (async () => {
      try {
        const mod = await import("leaflet");
        const L = (mod as { default?: typeof Leaflet }).default ?? mod;
        const el = box.current;
        if (cancelled || !el) return;
        const m = L.map(el, { center: [WORLD_VIEW.lat, WORLD_VIEW.lng], zoom: WORLD_VIEW.zoom, minZoom: 2, maxZoom: MAX_ZOOM, zoomControl: false, worldCopyJump: true });
        m.attributionControl.setPrefix(false);
        // Names sit above the photos and below every pin, and never catch taps.
        const pane = m.createPane("vz-names");
        pane.style.zIndex = "250"; pane.style.pointerEvents = "none";
        m.on("click", (e: Leaflet.LeafletMouseEvent) => { if (live.current.placing) live.current.onPick({ lat: e.latlng.lat, lng: e.latlng.lng }); });
        m.on("zoomend", () => {
          const goal = wanted.current;
          if (goal === null) return;
          if (Math.abs(m.getZoom() - goal) < 0.01) wanted.current = null; else m.setZoom(goal);
        });
        // A pinch, drag or scroll on the map itself takes over from queued button taps.
        const release = () => { wanted.current = null; };
        el.addEventListener("pointerdown", release);
        el.addEventListener("wheel", release, { passive: true });
        observer = new ResizeObserver(() => m.invalidateSize());
        observer.observe(el);
        lib.current = L; map.current = m;
        drawLayer();
        drawPlace();
        syncMarkers();
        syncSpots();
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      names.current.run?.abort();
      try { names.current.layer?.remove(); } catch { /* already gone */ }
      names.current = { layer: null, run: null };
      markers.current.clear();
      spotMarkers.current.clear();
      try { map.current?.remove(); } catch { /* already gone */ }
      map.current = null; tiles.current = []; place.current.marker = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => { syncMarkers(); syncSpots(); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { drawLayer(); }, [layer]);

  useImperativeHandle(ref, () => ({
    zoomIn: () => stepZoom(1),
    zoomOut: () => stepZoom(-1),
    reset: () => {
      const view = home.current ?? WORLD_VIEW;
      wanted.current = null;
      map.current?.flyTo([view.lat, view.lng], view.zoom, { animate: !calm(), duration: 1 });
    },
    flyTo: (target) => {
      const m = map.current, L = lib.current;
      if (!m || !L) return;
      wanted.current = null;
      let view: LatLng & { zoom: number } = { lat: target.lat, lng: target.lng, zoom: "zoom" in target ? target.zoom : 16 };
      if ("type" in target) {
        view = framePlace(target, m.getBoundsZoom(target.bounds, false, L.point(24, 24)));
        home.current = view;
      }
      m.flyTo([view.lat, view.lng], view.zoom, { animate: !calm(), duration: 1.4 });
    },
    markPlace: (target) => { place.current.target = target; if (!target) home.current = null; drawPlace(); },
  }), []);

  return (
    <>
      {/* Leaflet owns the inner element's classes, so the changing ones sit on this wrapper. */}
      <div className={`vz-map absolute inset-0 z-0 ${placing ? "vz-map-placing" : ""}`}>
        <div ref={box} className="absolute inset-0" role="application" aria-label="Vibe Map" />
      </div>
      {status === "loading" && <p role="status" className="pointer-events-none absolute inset-0 z-[1] grid place-items-center bg-background text-sm text-muted-foreground">Loading map…</p>}
      {status === "error" && (
        <div role="alert" className="absolute inset-0 z-[1] grid place-content-center gap-3 bg-background p-6 text-center">
          <p className="text-sm font-semibold">The map couldn't load.</p>
          <p className="text-xs text-muted-foreground">Check your connection and try again. Everything else keeps working.</p>
          <Button variant="outline" onClick={() => setAttempt(a => a + 1)}>Try again</Button>
        </div>
      )}
      <p ref={busy} hidden role="status" className="pointer-events-none absolute bottom-16 right-3 z-[2] rounded-full bg-background px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Loading map…</p>
      {status === "ready" && trouble && (
        <p role="alert" className="absolute inset-x-6 top-1/2 z-[2] -translate-y-1/2 rounded-xl border border-glass-border bg-background px-3 py-2 text-center text-xs font-semibold text-foreground">
          {trouble === "names" ? "Road and place names couldn't load over the satellite photos." : `${LAYERS[layer].title} ${layer === "street" ? "isn't" : "aren't"} loading right now.`} Pins still work.{" "}
          <button className="text-cyan underline" onClick={() => drawLayer()}>Retry</button>
        </p>
      )}
    </>
  );
});
