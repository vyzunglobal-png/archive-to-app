import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { DEFAULT_CENTER, DEFAULT_ZOOM, type CampusPin, type LatLng } from "@/lib/campus-pins";

export type VibeMapHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  flyTo: (target: LatLng & { zoom?: number; bounds?: [[number, number], [number, number]] }) => void;
};

type Props = { pins: CampusPin[]; myId?: string | undefined; placing: boolean; onPick: (spot: LatLng) => void; onSelect: (pin: CampusPin) => void };

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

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

const signature = (pin: CampusPin, mine: boolean) => [pin.lat, pin.lng, pin.emoji, pin.avatar_url, pin.glow, pin.pending, pin.username, pin.note, mine].join("|");

/** Real zoomable world map. Pins are drawn imperatively so dragging and zooming never re-render React. */
export const VibeMap = forwardRef<VibeMapHandle, Props>(function VibeMap({ pins, myId, placing, onPick, onSelect }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const markers = useRef(new Map<string, { marker: Leaflet.Marker; sig: string }>());
  const live = useRef({ pins, myId, placing, onPick, onSelect });
  live.current = { pins, myId, placing, onPick, onSelect };
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [tileTrouble, setTileTrouble] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const tiles = useRef<Leaflet.TileLayer | null>(null);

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
        const m = L.map(el, { center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], zoom: DEFAULT_ZOOM, minZoom: 2, maxZoom: 19, zoomControl: false, worldCopyJump: true });
        m.attributionControl.setPrefix(false);
        let loaded = 0, failed = 0;
        const layer = L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION, crossOrigin: true });
        layer.on("tileload", () => { loaded += 1; failed = 0; setTileTrouble(false); });
        layer.on("tileerror", () => { failed += 1; if (failed >= 4 || loaded === 0) setTileTrouble(true); });
        layer.addTo(m);
        m.on("click", (e: Leaflet.LeafletMouseEvent) => { if (live.current.placing) live.current.onPick({ lat: e.latlng.lat, lng: e.latlng.lng }); });
        observer = new ResizeObserver(() => m.invalidateSize());
        observer.observe(el);
        lib.current = L; map.current = m; tiles.current = layer;
        syncMarkers();
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      markers.current.clear();
      try { map.current?.remove(); } catch { /* already gone */ }
      map.current = null; tiles.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => { syncMarkers(); });

  useImperativeHandle(ref, () => ({
    zoomIn: () => map.current?.zoomIn(1),
    zoomOut: () => map.current?.zoomOut(1),
    reset: () => map.current?.flyTo([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], DEFAULT_ZOOM, { animate: !calm(), duration: 1 }),
    flyTo: (target) => {
      const m = map.current;
      if (!m) return;
      const options = { animate: !calm(), duration: 1.4 };
      if (target.bounds) m.flyToBounds(target.bounds, { ...options, maxZoom: 17, padding: [24, 24] });
      else m.flyTo([target.lat, target.lng], target.zoom ?? 16, options);
    },
  }), []);

  return (
    <>
      <div ref={box} className={`vz-map absolute inset-0 z-0 ${placing ? "cursor-crosshair" : ""}`} role="application" aria-label="Vibe Map" />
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
          <button className="text-cyan underline" onClick={() => { setTileTrouble(false); tiles.current?.redraw(); }}>Retry</button>
        </p>
      )}
    </>
  );
});
