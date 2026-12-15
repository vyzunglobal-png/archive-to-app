import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ChatAvatar } from "./ChatAvatar";

/** One brand card after every this many regular posts. */
export const SPONSOR_EVERY = 6;

export type SponsoredVibeRow = { id: string; brand_name: string; brand_avatar_url: string | null; body: string; image_url: string | null; cta_label: string | null; cta_url: string | null };

export function useSponsoredVibes() {
  return useQuery({ queryKey: ["sponsored-vibes-feed"], staleTime: 10 * 60_000, queryFn: async (): Promise<SponsoredVibeRow[]> => {
    const { data, error } = await supabase.from("sponsored_vibes").select("id,brand_name,brand_avatar_url,body,image_url,cta_label,cta_url,starts_at,ends_at").eq("is_active", true).order("created_at", { ascending: false }).limit(10);
    if (error) throw error;
    const now = Date.now();
    return (data ?? []).filter(s => (!s.starts_at || Date.parse(s.starts_at) <= now) && (!s.ends_at || Date.parse(s.ends_at) > now));
  } });
}

const safeUrl = (url: string | null) => url && /^https:\/\//i.test(url) ? url : null;

export function SponsoredVibe({ vibe }: { vibe: SponsoredVibeRow }) {
  const link = safeUrl(vibe.cta_url);
  return <article className="vibe-feed-item glass-card p-4" aria-label={`Sponsored by ${vibe.brand_name}`}>
    <div className="flex items-center gap-2">
      <ChatAvatar username={vibe.brand_name} avatarUrl={vibe.brand_avatar_url} className="h-7 w-7 text-xs" />
      <p className="min-w-0 flex-1 truncate text-xs font-semibold">{vibe.brand_name}</p>
      <span className="shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">Sponsored</span>
    </div>
    <p className="mt-2 text-sm">{vibe.body}</p>
    {vibe.image_url && <img src={vibe.image_url} alt="" loading="lazy" className="mt-3 max-h-80 w-full rounded-xl border border-glass-border object-cover" />}
    {link && <a href={link} target="_blank" rel="noopener noreferrer sponsored" className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-glass-border px-3 py-1.5 text-xs font-semibold">{vibe.cta_label || "Learn more"}<ExternalLink className="h-3.5 w-3.5" /></a>}
  </article>;
}
