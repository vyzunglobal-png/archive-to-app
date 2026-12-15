import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { compressAvatar } from "@/lib/avatar";
import { toast } from "sonner";
import { ArrowLeft, Minus, Plus } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/vyzun-store";

const FRAME = 280; // on-screen circle size in px
const OUT = 512;   // exported square size in px
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;

/** Keeps the photo covering the whole circle so no empty edges show. */
export function clampOffset(x: number, y: number, zoom: number, w: number, h: number) {
  const base = FRAME / Math.min(w, h);
  const maxX = Math.max(0, (w * base * zoom - FRAME) / 2);
  const maxY = Math.max(0, (h * base * zoom - FRAME) / 2);
  return { x: maxX === 0 ? 0 : Math.min(maxX, Math.max(-maxX, x)), y: maxY === 0 ? 0 : Math.min(maxY, Math.max(-maxY, y)) };
}

/** Native 60fps touch/pinch circular DP cropper: drag to pan, pinch/wheel/slider to zoom 1x–3x. */
export function AvatarCropper({ file, onCancel, onSave }: { file: File; onCancel: () => void; onSave: (cropped: File) => void }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null);
  const stateRef = useRef({ zoom, offset, natural });
  stateRef.current = { zoom, offset, natural };

  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  const applyZoom = useCallback((nextZoom: number) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    setZoom(clamped);
    const nat = stateRef.current.natural;
    if (nat) setOffset(prev => clampOffset(prev.x, prev.y, clamped, nat.w, nat.h));
  }, []);

  // Non-passive wheel listener for smooth desktop/trackpad zoom without scrolling the page.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      applyZoom(stateRef.current.zoom * Math.exp(-dy * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (a && b) pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: stateRef.current.zoom };
    }
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const nat = stateRef.current.natural;
    if (!nat) return;
    if (pointers.current.size === 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      if (a && b && pinchStart.current.dist > 0) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        applyZoom(pinchStart.current.zoom * (dist / pinchStart.current.dist));
      }
      return;
    }
    if (pointers.current.size === 1) {
      setOffset(cur => clampOffset(cur.x + dx, cur.y + dy, stateRef.current.zoom, nat.w, nat.h));
    }
  }

  function onPointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
  }

  async function save() {
    if (!natural || saving) return;
    setSaving(true);
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas"); canvas.width = OUT; canvas.height = OUT;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Your browser couldn't save the photo.");
      ctx.imageSmoothingQuality = "high";
      const base = FRAME / Math.min(natural.w, natural.h);
      const scale = base * zoom;
      const srcSize = FRAME / scale;
      const srcX = (natural.w - srcSize) / 2 - offset.x / scale;
      const srcY = (natural.h - srcSize) / 2 - offset.y / scale;
      ctx.drawImage(image, srcX, srcY, srcSize, srcSize, 0, 0, OUT, OUT);
      image.close();
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/jpeg", 0.9));
      if (!blob) throw new Error("Your browser couldn't save the photo.");
      const compressed = await compressAvatar(new File([blob], "dp.jpg", { type: blob.type }));
      onSave(new File([compressed], "dp", { type: compressed.type }));
    } catch (error) { toast.error(error instanceof Error ? error.message : "Choose another photo."); }
    finally { setSaving(false); }
  }

  const baseScale = natural ? FRAME / Math.min(natural.w, natural.h) : 1;
  const displayW = natural ? natural.w * baseScale : FRAME;
  const displayH = natural ? natural.h * baseScale : FRAME;

  return (
    <div className="vz-fullscreen fixed inset-0 z-[70] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label={t("photo.title")}>
      <header className="flex items-center gap-3 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3">
        <Button variant="outline" size="icon" onClick={onCancel} aria-label="Back" className="h-10 w-10 rounded-full"><ArrowLeft className="h-5 w-5" /></Button>
        <h2 className="font-display text-lg font-semibold">{t("photo.title")}</h2>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
        <div
          ref={stageRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{ width: FRAME, height: FRAME }}
          className="relative flex cursor-grab touch-none select-none items-center justify-center overflow-hidden rounded-[30%] border-2 border-cyan bg-muted active:cursor-grabbing"
        >
          <img
            src={url ?? undefined}
            alt="Crop preview"
            draggable={false}
            onLoad={e => {
              const img = e.currentTarget;
              setNatural({ w: img.naturalWidth || FRAME, h: img.naturalHeight || FRAME });
              setOffset({ x: 0, y: 0 });
            }}
            style={{
              width: displayW,
              height: displayH,
              maxWidth: "none",
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
              willChange: "transform",
            }}
            className="pointer-events-none select-none"
          />
        </div>
        <p className="text-xs text-muted-foreground">Drag to position · Pinch or slide to zoom</p>
        <div className="flex w-full max-w-xs items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Zoom out" title="Zoom out" onClick={() => applyZoom(zoom - 0.2)}><Minus className="h-4 w-4" /></Button>
          <Slider aria-label="Zoom" min={MIN_ZOOM} max={MAX_ZOOM} step={0.01} value={[zoom]} onValueChange={v => applyZoom(v[0] ?? 1)} />
          <Button variant="ghost" size="icon" aria-label="Zoom in" title="Zoom in" onClick={() => applyZoom(zoom + 0.2)}><Plus className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <Button className="bg-gradient-brand h-12 w-full rounded-full text-base" disabled={!natural || saving} onClick={() => void save()}>{saving ? <span className="vz-shimmer h-4 w-20 rounded" /> : t("photo.save")}</Button>
      </div>
    </div>
  );
}
