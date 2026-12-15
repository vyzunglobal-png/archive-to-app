import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ProfilePost = { id: string; body: string; image: string | null; video: string | null; createdAt: number };

/** A person's public (never anonymous) Vibe Feed posts, newest first, with fresh media links. */
export function useProfilePosts(userId?: string) {
  return useQuery({
    queryKey: ["profile-posts", userId], enabled: !!userId, staleTime: 60_000,
    queryFn: async (): Promise<ProfilePost[]> => {
      const { data, error } = await supabase.rpc("profile_posts", { _user_id: userId ?? "" });
      if (error) throw error;
      const rows = data ?? [];
      const urls = new Map<string, string>();
      for (const bucket of new Set(rows.flatMap(r => r.media_path && r.media_bucket ? [r.media_bucket] : []))) {
        const paths = rows.flatMap(r => r.media_bucket === bucket && r.media_path ? [r.media_path] : []);
        const { data: signed } = await supabase.storage.from(bucket).createSignedUrls(paths, 600);
        for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(`${bucket}/${s.path}`, s.signedUrl);
      }
      return rows.map(r => {
        const media = r.media_path && r.media_bucket ? urls.get(`${r.media_bucket}/${r.media_path}`) ?? null : null;
        return { id: r.id, body: r.body, image: r.image_url ? media ?? r.image_url : null, video: r.video_url ? media ?? r.video_url : null, createdAt: Date.parse(r.created_at) };
      });
    },
  });
}
