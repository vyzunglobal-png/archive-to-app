/** Structured chat attachments. Links are never sent as plain text for in-app content. */
export type ReelAttachment = { type: "reel"; reel_id: string; video_url: string | null; caption: string; creator_username: string; creator_avatar: string | null };
export type AuraAttachment = { type: "aura"; score: number; title: string; colors: [string, string]; creativity: number; depth: number; confidence: number; energy: number };
export type ChatAttachment = ReelAttachment | AuraAttachment;

const UUID = /^[0-9a-f-]{36}$/i;
const str = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : "";
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0;
const color = (v: unknown) => typeof v === "string" && /^(#[0-9a-f]{3,8}|var\(--aura-[a-z-]+\))$/i.test(v) ? v : "#8b5cf6";

/** Parse untrusted attachment JSON from another user into a safe shape, or null. */
export function parseAttachment(raw: unknown): ChatAttachment | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  if (a["type"] === "reel" && typeof a["reel_id"] === "string" && UUID.test(a["reel_id"])) {
    const video = str(a["video_url"], 2000);
    return { type: "reel", reel_id: a["reel_id"], video_url: /^https:\/\//.test(video) ? video : null, caption: str(a["caption"], 200), creator_username: str(a["creator_username"], 40), creator_avatar: /^https:\/\//.test(str(a["creator_avatar"], 2000)) ? str(a["creator_avatar"], 2000) : null };
  }
  if (a["type"] === "aura") {
    const colors = Array.isArray(a["colors"]) ? a["colors"] : [];
    return { type: "aura", score: num(a["score"]), title: str(a["title"], 60) || "Aura", colors: [color(colors[0]), color(colors[1])], creativity: num(a["creativity"]), depth: num(a["depth"]), confidence: num(a["confidence"]), energy: num(a["energy"]) };
  }
  return null;
}

/** Attachment-aware text for menus, replies and copy; never exposes a signed media URL. */
export function chatMessageText(message: { body: string | null; attachment?: unknown }): string {
  const attachment = parseAttachment(message.attachment);
  if (attachment?.type === "reel") return `Reel by @${attachment.creator_username}${attachment.caption ? ` · ${attachment.caption}` : ""}`;
  if (attachment?.type === "aura") return `${attachment.title} · ${attachment.score}% Aura`;
  return message.body ?? "Media message";
}

export function chatMessageShareText(message: { body: string | null; attachment?: unknown }, origin: string): string {
  const attachment = parseAttachment(message.attachment);
  const text = chatMessageText(message);
  return attachment?.type === "reel" ? `${text}\n${new URL(`/reels?reel=${attachment.reel_id}`, origin).href}` : text;
}
