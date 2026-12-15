import { sanitizeText } from "@/lib/sanitize";

export type SongResult = {
  id: string;
  title: string;
  artist: string;
  coverArt: string;
  previewUrl: string;
  durationSec: number;
};

type ItunesItem = {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
};

export function buildItunesSearchUrl(query: string): string {
  const clean = sanitizeText(query, 80);
  return `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=music&entity=song&limit=25`;
}

export function upgradeArtworkUrl(url?: string): string {
  if (!url || !/^https?:\/\//i.test(url)) return "";
  return url.replace(/^http:\/\//i, "https://").replace(/\/\d+x\d+bb\./i, "/300x300bb.");
}

export function formatTrackLabel(title: string, artist?: string | null): string {
  const t = title.trim();
  const a = artist?.trim();
  return a ? `${t} · ${a}` : t;
}

export function mapItunesResults(results: unknown): SongResult[] {
  if (!Array.isArray(results)) return [];
  const seen = new Set<string>();
  const out: SongResult[] = [];
  for (const raw of results as ItunesItem[]) {
    const title = typeof raw.trackName === "string" ? raw.trackName.trim() : "";
    const artist = typeof raw.artistName === "string" ? raw.artistName.trim() : "";
    const previewUrl = typeof raw.previewUrl === "string" && /^https:\/\//i.test(raw.previewUrl) ? raw.previewUrl : "";
    if (!title || !previewUrl) continue;
    const id = String(raw.trackId ?? `${title}-${artist}`);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      title,
      artist: artist || "Unknown Artist",
      coverArt: upgradeArtworkUrl(raw.artworkUrl100 ?? raw.artworkUrl60),
      previewUrl,
      durationSec: raw.trackTimeMillis ? Math.round(raw.trackTimeMillis / 1000) : 30,
    });
  }
  return out;
}

export async function searchItunesSongs(query: string, signal?: AbortSignal): Promise<SongResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const res = await fetch(buildItunesSearchUrl(trimmed), signal ? { signal } : undefined);
  if (!res.ok) throw new Error("Music search is temporarily unavailable.");
  const json = (await res.json()) as { results?: unknown };
  return mapItunesResults(json.results);
}