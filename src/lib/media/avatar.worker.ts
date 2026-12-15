/// <reference lib="webworker" />
// Runs decoding, square cropping and compression away from the UI thread.
self.onmessage = async (e: MessageEvent<{ file: File; size: number; maxBytes: number }>) => {
  try {
    const { file, size, maxBytes } = e.data;
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    let edge = size;
    let blob: Blob | null = null;
    for (let attempt = 0; attempt < 4 && !blob; attempt++) {
      const canvas = new OffscreenCanvas(edge, edge); const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, edge, edge);
      for (const quality of [0.85, 0.72, 0.6, 0.45]) {
        const out = await canvas.convertToBlob({ type: "image/webp", quality });
        if (out.size < maxBytes) { blob = out; break; }
      }
      edge = Math.round(edge * 0.75);
    }
    bitmap.close();
    if (!blob) throw new Error("Compression failed");
    self.postMessage({ blob });
  } catch { self.postMessage({ error: "Photo compression failed" }); }
};
