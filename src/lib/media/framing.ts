export type MediaFraming = { zoom: number; x: number; y: number; fit: "fill" | "fit" };
export const DEFAULT_FRAMING: MediaFraming = { zoom: 1, x: 0, y: 0, fit: "fill" };
/** Source placement in the exported frame; x/y are normalized to frame dimensions. */
export function framedRect(sw: number, sh: number, fw: number, fh: number, f: MediaFraming = DEFAULT_FRAMING) {
  const base = f.fit === "fit" ? Math.min(fw / sw, fh / sh) : Math.max(fw / sw, fh / sh);
  const w = sw * base * f.zoom, h = sh * base * f.zoom;
  return { x: (fw - w) / 2 + f.x * fw, y: (fh - h) / 2 + f.y * fh, width: w, height: h };
}
