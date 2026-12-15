import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, Check, Copy, Download, Ghost, Instagram, Music2, MessageCircle } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ChatAvatar } from "./ChatAvatar";
import { supabase } from "@/integrations/supabase/client";
import { startDirectChat } from "@/lib/social";
import { Button } from "@/components/ui/button";
import type { ReelAttachment } from "@/lib/chat-attachments";

export type Friend = { id: string; username: string; avatar_url: string | null; display_name: string };

/** People I vibe with, for 1-tap in-app sharing. Follow rows are readable only by their owner. */
export function useShareFriends(userId?: string) {
  return useQuery({
    queryKey: ["share-friends", userId],
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Friend[]> => {
      const { data, error } = await supabase.from("social_connections").select("following_id").eq("follower_id", userId ?? "").eq("state", "active").limit(40);
      if (error) throw error;
      const ids = (data ?? []).map(r => r.following_id);
      if (!ids.length) return [];
      const { data: people, error: e2 } = await supabase.from("profiles").select("id,username,avatar_url,display_name").in("id", ids);
      if (e2) throw e2;
      return people ?? [];
    },
  });
}

/** Build the structured Reel card sent in DMs (never a raw link). */
async function reelAttachment(reelId: string): Promise<ReelAttachment | null> {
  const { data, error } = await supabase.from("reels").select("id,caption,video_url,creator_id").eq("id", reelId).maybeSingle();
  if (error || !data) return null;
  const { data: creator } = await supabase.from("profiles").select("username,avatar_url").eq("id", data.creator_id).maybeSingle();
  return { type: "reel", reel_id: data.id, video_url: data.video_url && /^https:\/\//.test(data.video_url) ? data.video_url : null, caption: data.caption.slice(0, 200), creator_username: creator?.username ?? "creator", creator_avatar: creator?.avatar_url ?? null };
}

type Props = {
  reelId?: string | undefined;
  open: boolean;
  link: string;
  userId?: string | undefined;
  canSave: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
  onStatus: (title: string, text: string) => void;
  onShared: (channel: string) => void;
};

export function ReelShareSheet({ reelId, open, link, userId, canSave, saving, onClose, onSave, onStatus, onShared }: Props) {
  const friends = useShareFriends(open ? userId : undefined);
  const [sent, setSent] = useState<Record<string, "sending" | "sent">>({});

  async function sendTo(friend: Friend) {
    if (sent[friend.id] || !userId) return;
    setSent(s => ({ ...s, [friend.id]: "sending" }));
    const chat = await startDirectChat(friend.username);
    if ("error" in chat) { setSent(s => { const n = { ...s }; delete n[friend.id]; return n; }); onStatus("Not sent", chat.error); return; }
    const attachment = reelId ? await reelAttachment(reelId) : null;
    if (!attachment) { setSent(s => { const n = { ...s }; delete n[friend.id]; return n; }); onStatus("Not sent", "This Reel isn't available to share."); return; }
    const { error } = await supabase.from("chat_messages").insert({ chat_id: chat.chatId, sender_id: userId, body: null, attachment });
    if (error) { setSent(s => { const n = { ...s }; delete n[friend.id]; return n; }); onStatus("Not sent", "The Reel couldn't be sent. Try again."); return; }
    setSent(s => ({ ...s, [friend.id]: "sent" }));
    onShared("dm");
  }

  async function copy(then?: () => void) {
    try { await navigator.clipboard.writeText(link); then ? then() : onStatus("Link copied", "Your Reel link is ready to paste."); return true; }
    catch { onStatus("Could not copy", "Copy the link from your browser bar instead."); return false; }
  }

  /** Instagram, TikTok and Snapchat don't accept web links directly: use the phone's share menu, or copy the link and open the app. */
  async function viaApp(name: string, appUrl: string) {
    if (navigator.share) {
      try { await navigator.share({ title: "VYZUN Reel", url: link }); onShared(name.toLowerCase()); return; }
      catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; }
    }
    if (await copy(() => { onStatus(`Link copied for ${name}`, `Paste it into ${name} — opening it now.`); window.open(appUrl, "_blank", "noopener"); })) onShared(name.toLowerCase());
  }

  const apps = [
    { label: "Instagram", icon: Instagram, run: () => void viaApp("Instagram", "https://www.instagram.com/direct/inbox/") },
    { label: "TikTok", icon: Music2, run: () => void viaApp("TikTok", "https://www.tiktok.com/messages") },
    { label: "Snapchat", icon: Ghost, run: () => { window.open(`https://www.snapchat.com/scan?attachmentUrl=${encodeURIComponent(link)}`, "_blank", "noopener"); onShared("snapchat"); } },
    { label: "WhatsApp", icon: MessageCircle, run: () => { window.open(`https://wa.me/?text=${encodeURIComponent(`Check out this VYZUN Reel 🎬 ${link}`)}`, "_blank", "noopener"); onShared("whatsapp"); } },
    { label: "Copy Link", icon: Copy, run: async () => { if (await copy()) onShared("copy_link"); } },
  ];

  return (
    <Sheet open={open} onOpenChange={o => { if (!o) { setSent({}); onClose(); } }}>
      <SheetContent side="bottom" className="rounded-t-3xl border-t border-glass-border pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="text-left"><SheetTitle>Share Reel</SheetTitle><SheetDescription>Send it to friends or post it anywhere.</SheetDescription></SheetHeader>
        <div className="-mx-6 overflow-x-auto px-6 pb-2 pt-3" aria-label="Send to friends">
          <div className="flex gap-4">
            {!userId && <p className="text-sm text-muted-foreground">Sign in to send Reels to your friends.</p>}
            {userId && friends.isLoading && Array.from({ length: 5 }).map((_, i) => <span key={i} className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-muted" />)}
            {userId && friends.isSuccess && friends.data.length === 0 && <p className="text-sm text-muted-foreground">Vibe With people to share with them in one tap.</p>}
            {friends.data?.map(f => (
              <button key={f.id} onClick={() => void sendTo(f)} className="flex w-16 shrink-0 flex-col items-center gap-1 tap active:tap-active" aria-label={`Send to @${f.username}`}>
                <span className="vz-avatar-ring relative"><ChatAvatar username={f.username} avatarUrl={f.avatar_url} className="h-14 w-14 border-0" />
                  {sent[f.id] === "sent" && <span className="bg-gradient-brand absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full text-primary-foreground"><Check className="h-3 w-3" /></span>}</span>
                <span className="w-full truncate text-center text-[11px]">{sent[f.id] === "sending" ? "Sending…" : sent[f.id] === "sent" ? "Sent" : f.display_name || f.username}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 border-t border-glass-border pt-4">
          <div className="-mx-6 overflow-x-auto px-6"><div className="flex gap-4">
            {apps.map(a => (
              <Button variant="ghost" key={a.label} onClick={() => void a.run()} className="flex h-auto w-16 shrink-0 flex-col items-center gap-1.5">
                <span className="vz-share-circle"><a.icon className="h-5 w-5" /></span><span className="text-[11px]">{a.label}</span>
              </Button>
            ))}
            <button onClick={onSave} disabled={!canSave || saving} className="flex w-16 shrink-0 flex-col items-center gap-1.5 disabled:opacity-50">
              <span className="vz-share-circle">{saving ? <Camera className="h-5 w-5 animate-pulse" /> : <Download className="h-5 w-5" />}</span><span className="text-center text-[11px] leading-tight">{saving ? "Saving…" : "Save to Gallery"}</span>
            </button>
          </div></div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
