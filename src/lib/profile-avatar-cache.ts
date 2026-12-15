/** Patch profile-shaped records, including embedded creators and actor maps, without touching unrelated data. */
export function patchAvatar(value: unknown, id: string, username: string, avatar: string | null): unknown {
  if (value instanceof Map) return new Map([...value].map(([key, entry]) => [key, patchAvatar(entry, id, username, avatar)]));
  if (value instanceof Set || value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(entry => patchAvatar(entry, id, username, avatar));
  if (!value || typeof value !== "object") return value;
  const row = value as Record<string, unknown>;
  const own = row["id"] === id || row["user_id"] === id || row["username"] === username;
  return Object.fromEntries(Object.entries(row).map(([key, entry]) => [key, key === "avatar_url" && own ? avatar : patchAvatar(entry, id, username, avatar)]));
}