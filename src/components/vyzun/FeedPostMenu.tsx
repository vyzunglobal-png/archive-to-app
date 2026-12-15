import { useState } from "react";
import { Ban, Bookmark, BookmarkCheck, EyeOff, Flag, Link2, MoreHorizontal, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ActionDialog } from "./ActionDialog";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { supabase } from "@/integrations/supabase/client";
import { blockReceivedSender, reportReceivedMessage } from "@/lib/message-safety.functions";
import { feedPostActions, feedPostLink, isRealPostId, patchFeedPost, restoreFeedPost } from "@/lib/feed-post-actions";
import { REPORT_REASONS, myBlocksKey, type ReportReason } from "@/lib/safety-actions";
import { vibeFeedKey, type VibeFeedItem } from "@/lib/vibe-feed";

const ITEM = "gap-3 rounded-lg px-3 py-2.5 text-sm font-medium focus:bg-muted focus:text-foreground";
const DANGER = `${ITEM} text-destructive focus:bg-destructive/10 focus:text-destructive`;

/** The "..." menu on a Vibe Feed card: share, save and hide for everyone, report/block for other people's posts, delete for your own. */
export function FeedPostMenu({ post }: { post: VibeFeedItem }) {
  const { session } = useVyzunSession();
  const me = session?.user.id;
  const cache = useQueryClient();
  const report = useServerFn(reportReceivedMessage);
  const block = useServerFn(blockReceivedSender);
  const [dialog, setDialog] = useState<"report" | "block" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const actions = feedPostActions(post.own);
  const sender = post.anonymous ? "this sender" : `@${post.author}`;

  /** Runs an action that needs an account and a real (not sample) post. */
  function need(what: string, run: (userId: string) => void) {
    if (!me) { toast("Sign in first", { description: `You need an account to ${what}.` }); return; }
    if (!isRealPostId(post.id)) { toast("This is a sample post."); return; }
    run(me);
  }

  async function share() {
    const url = feedPostLink(window.location.origin, post.id);
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: "VYZUN Vibe Feed", url }); toast.success("Post shared"); return; }
      catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
    catch { toast.error("Couldn't copy the link", { description: url }); }
  }

  async function toggleSave(userId: string) {
    const next = !post.saved;
    const before = patchFeedPost(cache, userId, post.id, p => ({ ...p, saved: next }));
    const { error } = next
      ? await supabase.from("saved_feed_posts").upsert({ user_id: userId, post_id: post.id }, { onConflict: "user_id,post_id", ignoreDuplicates: true })
      : await supabase.from("saved_feed_posts").delete().eq("user_id", userId).eq("post_id", post.id);
    if (error) { restoreFeedPost(cache, userId, post.id, before); toast.error(next ? "Post couldn't be saved. Try again." : "Post couldn't be removed from saved. Try again."); return; }
    toast.success(next ? "Post saved" : "Removed from saved");
  }

  async function hide(userId: string) {
    const before = patchFeedPost(cache, userId, post.id, () => null);
    const { error } = await supabase.from("hidden_feed_posts").upsert({ user_id: userId, post_id: post.id }, { onConflict: "user_id,post_id", ignoreDuplicates: true });
    if (error) { restoreFeedPost(cache, userId, post.id, before); toast.error("Post couldn't be hidden. Try again."); return; }
    toast("Post hidden", { description: "You won't see it in your feed.", action: { label: "Undo", onClick: () => void (async () => {
      const undo = await supabase.from("hidden_feed_posts").delete().eq("user_id", userId).eq("post_id", post.id);
      if (undo.error) { toast.error("Couldn't bring the post back. Try again."); return; }
      restoreFeedPost(cache, userId, post.id, before);
      void cache.invalidateQueries({ queryKey: vibeFeedKey(userId) });
    })() } });
  }

  async function sendReport(reason: ReportReason) {
    setBusy(true);
    try { await report({ data: { id: post.id, kind: "feed", reason } }); toast.success("Report sent", { description: "Our safety team will review it. Reports are private." }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Report couldn't be sent. Try again."); }
    finally { setBusy(false); setDialog(null); }
  }

  async function blockSender() {
    setBusy(true);
    try {
      await block({ data: { id: post.id, kind: "feed" } });
      patchFeedPost(cache, me, post.id, () => null);
      void cache.invalidateQueries({ queryKey: vibeFeedKey(me) });
      void cache.invalidateQueries({ queryKey: myBlocksKey(me) });
      toast.success("Sender blocked", { description: "You won't see their posts, and they can't message you." });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Sender couldn't be blocked. Try again."); }
    finally { setBusy(false); setDialog(null); }
  }

  async function deletePost() {
    setBusy(true);
    const { data, error } = await supabase.from("vibe_feed").delete().eq("id", post.id).select("id,media_bucket,media_path");
    setBusy(false);
    setDialog(null);
    const removed = data?.[0];
    if (error || !removed) { toast.error("Post couldn't be deleted. Try again."); return; }
    patchFeedPost(cache, me, post.id, () => null);
    void cache.invalidateQueries({ queryKey: ["profile-posts"] });
    // The attached photo or video is removed too; a failure here leaves an unreachable file, never a visible post.
    if (removed.media_bucket && removed.media_path) void supabase.storage.from(removed.media_bucket).remove([removed.media_path]);
    toast.success("Post deleted");
  }

  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Post actions" title="Post actions" className="-mr-2 -mt-1 h-9 w-9 shrink-0"><MoreHorizontal className="h-5 w-5" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={12} className="w-56 rounded-xl border-glass-border bg-popover p-1.5 text-popover-foreground shadow-lg">
        <DropdownMenuItem className={ITEM} onSelect={() => void share()}><Link2 />Share link</DropdownMenuItem>
        <DropdownMenuItem className={ITEM} onSelect={() => need("save posts", id => void toggleSave(id))}>{post.saved ? <BookmarkCheck /> : <Bookmark />}{post.saved ? "Unsave post" : "Save post"}</DropdownMenuItem>
        {actions.includes("hide") && <DropdownMenuItem className={ITEM} onSelect={() => need("hide posts", id => void hide(id))}><EyeOff />Hide post</DropdownMenuItem>}
        <DropdownMenuSeparator className="mx-1 my-1.5 bg-border" />
        {actions.includes("report") && <DropdownMenuItem className={ITEM} onSelect={() => need("report posts", () => setDialog("report"))}><Flag />Report</DropdownMenuItem>}
        {actions.includes("block") && <DropdownMenuItem className={DANGER} onSelect={() => need("block senders", () => setDialog("block"))}><Ban />Block sender</DropdownMenuItem>}
        {actions.includes("delete") && <DropdownMenuItem className={DANGER} onSelect={() => need("delete posts", () => setDialog("delete"))}><Trash2 />Delete post</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <ActionDialog title={dialog === "report" ? "Report post" : null} description="Why are you reporting this? Reports are private." onClose={() => setDialog(null)}>
      <div className="grid gap-2">{REPORT_REASONS.map(r => <Button key={r.key} variant="outline" disabled={busy} className="justify-start" onClick={() => void sendReport(r.key)}>{r.label}</Button>)}</div>
    </ActionDialog>
    <ActionDialog title={dialog === "block" ? `Block ${sender}?` : null} description="You won't see their posts and they won't be able to message you. They aren't notified." onClose={() => setDialog(null)}>
      <div className="grid grid-cols-2 gap-2"><Button variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={() => void blockSender()}><Ban />Block</Button></div>
    </ActionDialog>
    <ActionDialog title={dialog === "delete" ? "Delete this post?" : null} description="It will be removed from the Vibe Feed for everyone. This can't be undone." onClose={() => setDialog(null)}>
      <div className="grid grid-cols-2 gap-2"><Button variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={() => void deletePost()}><Trash2 />Delete</Button></div>
    </ActionDialog>
  </>;
}
