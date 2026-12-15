import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useVyzunSession } from "./use-vyzun-session";
import { uploadAvatar } from "@/lib/avatar";
import { patchAvatar } from "@/lib/profile-avatar-cache";

export function useAvatarUpload() {
  const cache = useQueryClient();
  const { session, profile } = useVyzunSession();
  const [uploading, setUploading] = useState(false);
  async function save(file: File) {
    if (!session || !profile || uploading) throw new Error("Sign in to change your photo.");
    const uid = session.user.id;
    const before = profile.avatar_url;
    const preview = URL.createObjectURL(file);
    const patch = (url: string | null) => cache.setQueriesData({}, prev => patchAvatar(prev, uid, profile.username, url));
    setUploading(true);
    // Prevent an old in-flight response replacing the new local picture.
    void cache.cancelQueries({ predicate: q => ["my-profile", "public-profile", "reel-feed", "direct-chats", "global-search", "vibe-list", "notification-actors", "share-friends", "campus-pins"].includes(String(q.queryKey[0])) });
    patch(preview);
    try { const url = await uploadAvatar(uid, file); patch(url); void cache.invalidateQueries({ queryKey: ["campus-pins"] }); return url; }
    catch (error) { patch(before); throw error; }
    finally { setUploading(false); URL.revokeObjectURL(preview); }
  }
  return { save, uploading };
}