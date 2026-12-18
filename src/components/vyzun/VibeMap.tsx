import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { DEFAULT_CENTER, DEFAULT_ZOOM, isSpotLive, type CampusPin, type LatLng, type MapLayer, type SponsoredSpot } from "@/lib/campus-pins";

export type VibeMapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  flyTo: (target: LatLng & { zoom?: number; bounds?: [[number, number], [number, number]] }) => void;
  /** Shows a marker on a searched place (not a user pin), or clears it with null. */
  markPlace: (place: (LatLng & { name: string }) | null) => void;
};

type Props = { pins: CampusPin[]; spots: SponsoredSpot[]; myId?: string | undefined; placing: boolean; layer: MapLayer; onPick: (spot: LatLng) => void; onSelect: (pin: CampusPin) => void; onSpot: (spot: SponsoredSpot) => void };

/** The map zooms past the sharpest tiles each source has (`native`) by enlarging them, so villages and streets can be inspected closely. */
const MAX_ZOOM = 21;
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';
const ESRI = 'Imagery © <a href="https://www.esri.com/" target="_blank" rel="noreferrer">Esri</a>, Maxar, Earthstar Geographics';
// Rural imagery and its labels stop at zoom 18; deeper zoom enlarges them.
const IMAGERY = { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", native: 18, attribution: ESRI };
const labels = (service: string) => ({ url: `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/${service}/MapServer/tile/{z}/{y}/{x}`, native: 18, attribution: "" });
const LAYERS: Record<MapLayer, ReadonlyArray<{ url: string; native: number; attribution: string }>> = {
  street: [{ url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", native: 19, attribution: OSM }],
  satellite: [IMAGERY],
  // Hybrid draws road names, then place names, over the photos.
  hybrid: [IMAGERY, labels("World_Transportation"), labels("World_Boundaries_and_Places")],
};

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
  const [tileTrouble, setTileTrouble] = useState(false);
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

  function drawLayer() {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    for (const old of tiles.current) old.remove();
    let loaded = 0, failed = 0;
    tiles.current = LAYERS[live.current.layer].map((source, index) => {
      const tile = L.tileLayer(source.url, { maxZoom: MAX_ZOOM, maxNativeZoom: source.native, attribution: source.attribution, crossOrigin: true, zIndex: index + 1 });
      if (index === 0) {
        tile.on("tileload", () => { loaded += 1; failed = 0; setTileTrouble(false); });
        tile.on("tileerror", () => { failed += 1; if (failed >= 4 || loaded === 0) setTileTrouble(true); });
      }
      return tile.addTo(m);
    });
    setTileTrouble(false);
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
    setTileTrouble(false);
    void (async () => {
      try {
        const mod = await import("leaflet");
        const L = (mod as { default?: typeof Leaflet }).default ?? mod;
        const el = box.current;
        if (cancelled || !el) return;
        const m = L.map(el, { center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], zoom: DEFAULT_ZOOM, minZoom: 2, maxZoom: MAX_ZOOM, zoomControl: false, worldCopyJump: true });
        m.attributionControl.setPrefix(false);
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
    reset: () => { wanted.current = null; map.current?.flyTo([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], DEFAULT_ZOOM, { animate: !calm(), duration: 1 }); },
    flyTo: (target) => {
      const m = map.current;
      if (!m) return;
      wanted.current = null;
      const options = { animate: !calm(), duration: 1.4 };
      if (target.bounds) m.flyToBounds(target.bounds, { ...options, maxZoom: 12, padding: [24, 24] });
      else m.flyTo([target.lat, target.lng], target.zoom ?? 16, options);
    },
    markPlace: (target) => { place.current.target = target; drawPlace(); },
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
      {status === "ready" && tileTrouble && (
        <p role="status" className="absolute inset-x-6 top-1/2 z-[2] -translate-y-1/2 rounded-xl border border-glass-border bg-background px-3 py-2 text-center text-xs font-semibold">
          Map images are slow to load right now. Pins still work.{" "}
          <button className="text-cyan underline" onClick={() => { setTileTrouble(false); for (const tile of tiles.current) tile.redraw(); }}>Retry</button>
        </p>
      )}
    </>
  );
});
