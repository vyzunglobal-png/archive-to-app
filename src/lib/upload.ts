import { supabase } from "@/integrations/supabase/client";
import { validateImageFile, validateVideoFile } from "@/lib/sanitize";

export const UPLOAD_CHUNK_BYTES = 6 * 1024 * 1024;

/**
 * Direct-to-cloud streaming upload with real-time progress events.
 * Streams the raw File/Blob binary straight to Cloud Storage CDN via signed upload URL
 * without loading video bytes into JS memory (no FileReader/arrayBuffer/canvas re-encoding).
 */
export async function uploadWithProgress(bucket: string, path: string, blob: Blob, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<void> {
  const problem = blob.type.startsWith("video/") ? validateVideoFile(blob) : blob.type.startsWith("image/") ? validateImageFile(blob) : null;
  if (problem) throw new Error(problem);
  if (signal?.aborted) throw new DOMException("Upload cancelled", "AbortError");
  if (!path || path.includes("..") || path.includes("\\") || path.startsWith("/")) {
    throw new Error("invalid_upload_path");
  }
  const signed = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (signed.error || !signed.data?.signedUrl) throw signed.error ?? new Error("upload_link_failed");
  const url = signed.data.signedUrl;
  if (blob.size > UPLOAD_CHUNK_BYTES) {
    const { Upload } = await import("tus-js-client");
    const token = signed.data.token;
    if (!token) throw new Error("upload_link_failed");
    const base = import.meta.env['VITE_SUPABASE_URL'];
    if (!base) throw new Error("upload_endpoint_unavailable");
    const key = import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'];
    const { data: auth } = await supabase.auth.getSession();
    const accessToken = auth.session?.access_token;
    if (!accessToken) throw new Error("Sign in to upload media.");
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => signal?.removeEventListener("abort", abort);
      const upload = new Upload(blob, {
        endpoint: `${base.replace(/\/$/, "")}/storage/v1/upload/resumable`,
        headers: { Authorization: `Bearer ${accessToken}`, "x-signature": token, "x-upsert": "false", ...(key ? { apikey: key } : {}) },
        chunkSize: UPLOAD_CHUNK_BYTES,
        retryDelays: [0, 1000, 3000, 5000],
        uploadDataDuringCreation: true,
        storeFingerprintForResuming: false,
        metadata: { bucketName: bucket, objectName: path, contentType: blob.type, cacheControl: "3600" },
        onProgress: (sent, total) => onProgress(total ? sent / total : 0),
        onError: () => { cleanup(); reject(new Error("upload_failed")); },
        onSuccess: () => { cleanup(); resolve(); },
      });
      const abort = () => { void upload.abort(true).catch(() => undefined); cleanup(); reject(new DOMException("Upload cancelled", "AbortError")); };
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) { abort(); return; }
      upload.start();
    });
    onProgress(1);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", blob.type || "application/octet-stream");
    xhr.setRequestHeader("cache-control", "public, max-age=31536000, immutable");
    xhr.setRequestHeader("x-upsert", "false");
    const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
    if (key) xhr.setRequestHeader("apikey", key);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    const abort = () => xhr.abort();
    const cleanup = () => signal?.removeEventListener("abort", abort);
    xhr.timeout = 10 * 60 * 1000;
    xhr.onload = () => { cleanup(); xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload_failed_${xhr.status}`)); };
    xhr.onerror = () => { cleanup(); reject(new Error("upload_network_error")); };
    xhr.ontimeout = () => { cleanup(); reject(new Error("upload_timeout")); };
    xhr.onabort = () => { cleanup(); reject(new DOMException("Upload cancelled", "AbortError")); };
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) { cleanup(); reject(new DOMException("Upload cancelled", "AbortError")); return; }
    xhr.send(blob);
  });
  onProgress(1);
}
