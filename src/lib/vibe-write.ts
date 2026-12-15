import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
/** Insert-only follows do not need UPDATE permission; duplicate follows are already successful. */
export async function writeVibe(client: Pick<SupabaseClient<Database>, "from">, followerId: string, followingId: string, next: boolean) {
  if (!followerId || !followingId || followerId === followingId) throw new Error("invalid_connection");
  const { error } = next
    ? await client.from("social_connections").insert({ follower_id: followerId, following_id: followingId, state: "active" })
    : await client.from("social_connections").delete().eq("follower_id", followerId).eq("following_id", followingId);
  if (error && !(next && error.code === "23505")) throw error;
}