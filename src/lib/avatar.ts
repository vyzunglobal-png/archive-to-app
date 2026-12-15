import { supabase } from "@/integrations/supabase/client";
import { validateImageFile, validateUploadPath } from "@/lib/sanitize";

export const AVATAR_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 250 * 1024;
const TEN_YEARS = 60 * 60 * 24 * 365 * 10;

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Square-crops a photo and compresses it below 250 KB (WebP when supported, else JPEG). */
export async function compressAvatar(file: File, size = 512): Promise<Blob> {
  const invalid = validateImageFile(file);
  if (invalid) throw new Error(invalid);
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      return await new Promise<Blob>((resolve, reject) => {
        const worker = new Worker(new URL("./media/avatar.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = (e: MessageEvent<{ blob?: Blob; error?: string }>) => { worker.terminate(); if (e.data.blob) resolve(e.data.blob); else reject(new Error(e.data.error ?? "Compression failed")); };
        worker.onerror = () => { worker.terminate(); reject(new Error("Worker unavailable")); };
        worker.postMessage({ file, size, maxBytes: AVATAR_MAX_BYTES });
      });
    } catch { /* Older browsers fall back to asynchronous canvas encoding below. */ }
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That photo couldn't be read. Try another one."); });
  const side = Math.min(bitmap.width, bitmap.height);
  let edge = size;
  for (let attempt = 0; attempt < 3; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = edge; canvas.height = edge;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser can't edit photos.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, edge, edge);
    for (const quality of [0.85, 0.72, 0.6, 0.45]) {
      const webp = await encode(canvas, "image/webp", quality);
      const blob = webp?.type === "image/webp" ? webp : await encode(canvas, "image/jpeg", quality);
      if (blob && blob.size < AVATAR_MAX_BYTES) { bitmap.close(); return blob; }
    }
    edge = Math.round(edge * 0.75);
  }
  bitmap.close();
  throw new Error("Couldn't shrink that photo. Try another one.");
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(blob);
  });
}

/** Uploads a compressed picture to the member's own folder and saves its link on the profile. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const blob = await compressAvatar(file);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  if (!validateUploadPath(userId, path)) throw new Error("Invalid upload path.");
  const up = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
  if (up.error) throw new Error("Upload failed. Check your connection and try again.");
  // Storage stays private in this workspace, so profiles carry a long-lived protected link.
  const signed = await supabase.storage.from(AVATAR_BUCKET).createSignedUrl(path, TEN_YEARS);
  if (signed.error || !signed.data?.signedUrl) throw new Error("Upload failed. Please try again.");
  const { error } = await supabase.from("profiles").update({ avatar_url: signed.data.signedUrl }).eq("id", userId);
  if (error) throw new Error("Your picture uploaded but couldn't be saved. Try again.");
  return signed.data.signedUrl;
}

/** Guests: a small compressed copy kept on this device only. */
export async function localAvatar(file: File): Promise<string> {
  return blobToDataUrl(await compressAvatar(file, 256));
}
