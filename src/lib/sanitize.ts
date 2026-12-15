/**
 * Enterprise input sanitization & strict media file validation.
 * Protects captions, bios, comments, secrets, search queries, and storage uploads.
 */

export const ALLOWED_VIDEO_MIMES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

// Strip HTML tags, script/event payloads, null bytes, control chars (keep newline/tab), and bidi overrides.
const HTML_TAG_RE = /<\/?[^>]+(>|$)/g;
const JS_URI_RE = /\b(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/gi;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

/** Sanitizes free-form user text (bios, captions, comments, secrets) against XSS & control-char injection. */
export function sanitizeText(raw: string, maxLen?: number): string {
  const cleaned = raw
    .replace(CONTROL_RE, "")
    .replace(HTML_TAG_RE, "")
    .replace(JS_URI_RE, "")
    .trim();
  return typeof maxLen === "number" && maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

/** Sanitizes search queries against PostgREST/SQL wildcard & filter syntax injection. */
export function sanitizeSearchQuery(raw: string, maxLen = 80): string {
  return sanitizeText(raw, maxLen).replace(/[%_,()\\*]/g, "").trim();
}

/** Strict video file validation: MIME in video/mp4, video/webm, video/quicktime; max 100MB. */
export function validateVideoFile(file: Pick<File, "type" | "size">): string | null {
  const mime = (file.type || "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!(ALLOWED_VIDEO_MIMES as readonly string[]).includes(mime)) {
    return "Only MP4, WebM, or MOV videos are supported.";
  }
  if (file.size <= 0) return "That video file is empty.";
  if (file.size > MAX_VIDEO_BYTES) return "Videos must be 100 MB or smaller.";
  return null;
}

/** Strict image file validation: MIME in image/jpeg, image/png, image/webp; max 10MB. */
export function validateImageFile(file: Pick<File, "type" | "size">): string | null {
  const mime = (file.type || "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!(ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime)) {
    return "Only JPEG, PNG, or WebP images are supported.";
  }
  if (file.size <= 0) return "That image file is empty.";
  if (file.size > MAX_IMAGE_BYTES) return "Images must be 10 MB or smaller.";
  return null;
}

/** Verifies storage upload path is strictly scoped to `{userId}/{safeFilename}` with no traversal. */
export function validateUploadPath(userId: string, path: string): boolean {
  if (!userId || !path) return false;
  if (path.includes("..") || path.includes("\\") || path.startsWith("/")) return false;
  const parts = path.split("/");
  return parts.length === 2 && parts[0] === userId && /^[a-zA-Z0-9._-]{1,128}$/.test(parts[1] ?? "");
}