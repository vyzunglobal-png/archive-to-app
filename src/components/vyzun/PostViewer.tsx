import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { REACTIONS, type ReactionKey } from "@/lib/vyzun-store";
import { safetyErrorMessage } from "@/lib/safety";
import { cn } from "@/lib/utils";
import type { ProfilePost } from "@/lib/profile-posts";

/** Full view of one post: vibe reactions and comments, saved live. */
export function PostViewer({ post, author, onClose }: { post: ProfilePost | null; author: string; onClose: () => void }) {
  const { session } = useVyzunSession();
  const uid = session?.user.id;
  const cache = useQueryClient();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = post?.id ?? "";
  const reactions = useQuery({ queryKey: ["post-reactions", id, uid], enabled: !!post, queryFn: async () => {
    const [totals, mine] = await Promise.all([
      supabase.rpc("feed_reaction_counts", { _post_ids: [id] }),
      uid ? supabase.from("feed_reactions").select("reaction").eq("post_id", id).eq("user_id", uid).maybeSingle() : Promise.resolve({ data: null, error: null }),
    ]);
    if (totals.error) throw totals.error;
    const counts: Record<ReactionKey, number> = { vibe: 0, curious: 0, savage: 0, lol: 0 };
    for (const r of totals.data ?? []) counts[r.reaction] = Number(r.total);
    return { counts, mine: (mine.data?.reaction ?? null) as ReactionKey | null };
  } });
  const comments = useQuery({ queryKey: ["post-comments", id], enabled: !!post, queryFn: async () => {
    const { data, error: e } = await supabase.from("post_comments").select("id,body,user_id,created_at").eq("post_id", id).order("created_at").limit(100);
    if (e) throw e;
    const ids = [...new Set((data ?? []).map(c => c.user_id))];
    const { data: people } = ids.length ? await supabase.from("profiles").select("id,username").in("id", ids) : { data: [] };
    const names = new Map((people ?? []).map(p => [p.id, p.username]));
    return (data ?? []).map(c => ({ ...c, username: names.get(c.user_id) ?? "vyzuner" }));
  } });
  const react = useMutation({
    mutationFn: async (key: ReactionKey) => {
      if (!uid) throw new Error("Sign in to vibe.");
      const next = reactions.data?.mine === key ? null : key;
      const { error: e } = next ? await supabase.from("feed_reactions").upsert({ post_id: id, user_id: uid, reaction: next }, { onConflict: "post_id,user_id" }) : await supabase.from("feed_reactions").delete().eq("post_id", id).eq("user_id", uid);
      if (e) throw e;
    },
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ["post-reactions", id] }); void cache.invalidateQueries({ queryKey: ["vibe-feed"] }); },
    onError: e => setError(e instanceof Error ? e.message : "Reaction could not be saved."),
  });
  const comment = useMutation({
    mutationFn: async (body: string) => {
      if (!uid) throw new Error("Sign in to comment.");
      const { error: e } = await supabase.from("post_comments").insert({ post_id: id, user_id: uid, body });
      if (e) throw new Error(safetyErrorMessage(e) ?? "Comment could not be posted.");
    },
    onSuccess: () => { setDraft(""); setError(null); void cache.invalidateQueries({ queryKey: ["post-comments", id] }); },
    onError: e => setError(e instanceof Error ? e.message : "Comment could not be posted."),
  });
  if (!post) return null;
  return <div role="dialog" aria-modal="true" aria-label="Post" className="fixed inset-0 z-[70] flex flex-col bg-background">
    <header className="flex items-center justify-between border-b border-glass-border px-4 py-3"><p className="text-sm font-semibold">@{author}</p><Button variant="ghost" size="icon" aria-label="Close post" onClick={onClose}><X /></Button></header>
    <div className="mx-auto w-full max-w-lg flex-1 overflow-y-auto p-4">
      <article className="glass-card p-4">
        {post.body && <p className="text-sm">{post.body}</p>}
        {post.image && <img src={post.image} alt="Post attachment" className="mt-3 max-h-[60vh] w-full rounded-xl object-contain" />}
        {post.video && <video src={post.video} controls playsInline className="mt-3 max-h-[60vh] w-full rounded-xl" />}
        <div className="mt-3 flex flex-wrap gap-2">{REACTIONS.map(r => <button key={r.key} onClick={() => react.mutate(r.key)} aria-label={r.label} className={cn("flex items-center gap-1 rounded-full border border-glass-border px-2.5 py-1 text-xs", reactions.data?.mine === r.key && "bg-gradient-vyzun text-primary-foreground")}><span aria-hidden>{r.emoji}</span>{reactions.data?.counts[r.key] ?? 0}</button>)}</div>
      </article>
      <h3 className="mt-5 text-sm font-semibold">Comments</h3>
      <ul className="mt-2 space-y-2">{comments.data?.map(c => <li key={c.id} className="text-sm"><span className="font-semibold">@{c.username}</span> {c.body}</li>)}</ul>
      {comments.isSuccess && !comments.data.length && <p className="mt-2 text-sm text-muted-foreground">No comments yet.</p>}
    </div>
    <form onSubmit={e => { e.preventDefault(); const b = draft.trim(); if (b) comment.mutate(b); }} className="mx-auto flex w-full max-w-lg gap-2 border-t border-glass-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <input value={draft} onChange={e => setDraft(e.target.value.slice(0, 300))} aria-label="Add a comment" placeholder={uid ? "Add a comment…" : "Sign in to comment"} disabled={!uid} className="min-w-0 flex-1 rounded-xl border border-glass-border bg-transparent px-3 py-2 text-sm outline-none" />
      <Button type="submit" size="icon" aria-label="Post comment" disabled={!uid || comment.isPending || !draft.trim()} className="bg-gradient-vyzun"><Send /></Button>
    </form>
    {error && <p role="alert" className="px-4 pb-3 text-center text-xs text-destructive">{error}</p>}
  </div>;
}
