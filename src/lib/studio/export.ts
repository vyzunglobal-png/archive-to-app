import { framedRect, type MediaFraming } from "@/lib/media/framing";
import { FILTERS, FONTS, type FilterKey, type FontKey } from "./presets";

export type Segment = {
  id: string;
  kind: "video" | "image";
  url: string;
  file?: File | Blob;
  duration: number;
  framing?: MediaFraming;
};
export type Overlay = {
  id: string; kind: "text" | "sticker"; content: string;
  x: number; y: number; scale: number; // x/y as 0–1 of the frame, scale 1 = 8% of frame width
  font: FontKey; color: string; glow: boolean;
};
export type MusicChoice = {
  name: string;
  url: string;
  start: number;
  duration: number;
  peaks: number[];
  songTitle?: string;
  artistName?: string;
  coverArt?: string;
  audioPreviewUrl?: string;
} | null;

export const EXPORT_W = 720;
export const EXPORT_H = 1280;

export function resolveColor(token: string, el: Element = document.documentElement) {
  return getComputedStyle(el).getPropertyValue(token).trim() || "white";
}

function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, framing?: MediaFraming) {
  if (!sw || !sh) return;
  const r = framedRect(sw, sh, EXPORT_W, EXPORT_H, framing);
  ctx.drawImage(src, r.x, r.y, r.width, r.height);
}

export function drawOverlays(ctx: CanvasRenderingContext2D, overlays: Overlay[]) {
  for (const o of overlays) {
    const size = EXPORT_W * 0.08 * o.scale;
    const font = FONTS[o.font];
    ctx.save();
    ctx.font = `${o.kind === "sticker" && !o.content.startsWith("@") && !o.content.startsWith("#") ? 400 : font.weight} ${size}px ${font.family}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const color = resolveColor(o.color);
    if (o.glow) { ctx.shadowColor = color; ctx.shadowBlur = size * 0.6; }
    ctx.fillStyle = color;
    ctx.fillText(o.content, o.x * EXPORT_W, o.y * EXPORT_H, EXPORT_W * 0.92);
    ctx.restore();
  }
}

/** Grabs one lightweight JPEG cover frame and immediately releases media memory. */
export async function captureCover(segment: Segment, at: number, filter: FilterKey, overlays: Overlay[]): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_W; canvas.height = EXPORT_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  let src: HTMLImageElement | HTMLVideoElement; let w: number; let h: number;
  let videoEl: HTMLVideoElement | null = null;
  if (segment.kind === "image") { const img = new Image(); img.src = segment.url; await img.decode(); src = img; w = img.naturalWidth; h = img.naturalHeight; }
  else {
    const v = document.createElement("video"); v.src = segment.url; v.muted = true; v.playsInline = true;
    videoEl = v;
    await new Promise(r => { v.onloadeddata = r; v.onerror = r; });
    v.currentTime = Math.min(at, Math.max(0, segment.duration - 0.1));
    await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); });
    src = v; w = v.videoWidth; h = v.videoHeight;
  }
  ctx.fillStyle = "black"; ctx.fillRect(0, 0, EXPORT_W, EXPORT_H);
  ctx.filter = FILTERS[filter].css; drawCover(ctx, src, w, h, segment.framing); ctx.filter = "none";
  drawOverlays(ctx, overlays);
  if (videoEl) {
    videoEl.pause();
    videoEl.removeAttribute("src");
    videoEl.load();
  }
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Cover failed"))), "image/jpeg", 0.85));
}
