import { useEffect, useRef, useState } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { DEFAULT_FRAMING, framedRect, type MediaFraming } from "@/lib/media/framing";

/** Full-screen editor. Transforms run inside the gesture library; only final framing is saved to the Reel. */
export function MediaFramer({ url, kind, aspect = 9 / 16, initial = DEFAULT_FRAMING, onClose, onApply }: {
  url: string; kind: "image" | "video"; aspect?: number; initial?: MediaFraming; onClose: () => void; onApply: (framing: MediaFraming) => void;
}) {
  const [fit, setFit] = useState(initial.fit);
  const [dims, setDims] = useState({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(initial.zoom);
  const ref = useRef<ReactZoomPanPinchRef>(null);
  const current = useRef(initial);
  const width = Math.min(320, window.innerWidth - 32), height = width / aspect;
  const rect = framedRect(dims.w, dims.h, width, height, { ...DEFAULT_FRAMING, fit });
  useEffect(() => { current.current = { ...current.current, fit }; }, [fit]);
  return <div className="vz-fullscreen fixed inset-0 z-[80] flex h-dvh flex-col overflow-y-auto bg-background" role="dialog" aria-modal="true" aria-label="Frame media">
    <header className="flex items-center gap-3 px-4 py-3"><Button variant="ghost" size="icon" aria-label="Back" onClick={onClose}><ArrowLeft /></Button><h2 className="text-lg font-semibold">Frame media</h2></header>
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-3">
      <TransformWrapper key={fit} ref={ref} minScale={1} maxScale={3} initialScale={initial.zoom} initialPositionX={initial.x * width - width * (initial.zoom - 1) / 2} initialPositionY={initial.y * height - height * (initial.zoom - 1) / 2} limitToBounds={false} centerZoomedOut={false} doubleClick={{ disabled: true }} onTransform={(_, s) => {
        setZoom(s.scale); current.current = { fit, zoom: s.scale, x: (s.positionX + width * (s.scale - 1) / 2) / width, y: (s.positionY + height * (s.scale - 1) / 2) / height };
      }}>
        <TransformComponent wrapperStyle={{ width, height, background: "var(--background)" }} contentStyle={{ width, height }}>
          {kind === "image" ? <img draggable={false} src={url} alt="Media framing" onLoad={e => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="absolute max-w-none" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />
          : <video src={url} muted loop autoPlay playsInline onLoadedMetadata={e => setDims({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })} className="absolute max-w-none" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />}
        </TransformComponent>
      </TransformWrapper>
      <div className="flex gap-2"><Button size="sm" variant={fit === "fill" ? "default" : "outline"} onClick={() => setFit("fill")}>Fill</Button><Button size="sm" variant={fit === "fit" ? "default" : "outline"} onClick={() => setFit("fit")}>Fit</Button><Button variant="ghost" size="icon" aria-label="Reset framing" onClick={() => ref.current?.resetTransform()}><RotateCcw /></Button></div>
      <Slider className="max-w-xs" aria-label="Media zoom" min={1} max={3} step={0.01} value={[zoom]} onValueChange={v => { const z = v[0] ?? 1; ref.current?.setTransform(width * (1 - z) / 2, height * (1 - z) / 2, z, 0); }} />
    </main>
    <footer className="sticky bottom-0 bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"><Button className="bg-gradient-brand h-12 w-full rounded-full" onClick={() => { onApply(current.current); onClose(); }}>Apply framing</Button></footer>
  </div>;
}
