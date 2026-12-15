import { useState } from "react";
import { Check } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { startDirectChat } from "@/lib/social";
import type { AuraAttachment } from "@/lib/chat-attachments";
import { ChatAvatar } from "./ChatAvatar";
import { useShareFriends, type Friend } from "./ReelShareSheet";

/** Send the Aura Challenge card into a friend's 1:1 chat. */
export function AuraSendSheet({ open, userId, aura, onClose, onSent }: { open: boolean; userId?: string | undefined; aura: AuraAttachment; onClose: () => void; onSent: () => void }) {
  const friends = useShareFriends(open ? userId : undefined);
  const [sent, setSent] = useState<Record<string, "sending" | "sent">>({});
  const [error, setError] = useState<string | null>(null);
  async function send(f: Friend) {
    if (sent[f.id] || !userId) return;
    setSent(s => ({ ...s, [f.id]: "sending" })); setError(null);
    const chat = await startDirectChat(f.username);
    const result = "error" in chat ? { error: { message: chat.error } } : await supabase.from("chat_messages").insert({ chat_id: chat.chatId, sender_id: userId, body: null, attachment: aura });
    if (result.error) { setSent(s => { const n = { ...s }; delete n[f.id]; return n; }); setError(result.error.message || "Couldn't send. Try again."); return; }
    setSent(s => ({ ...s, [f.id]: "sent" })); onSent();
  }
  return <Sheet open={open} onOpenChange={o => { if (!o) { setSent({}); onClose(); } }}>
    <SheetContent side="bottom" className="z-[75] rounded-t-3xl border-t border-glass-border pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <SheetHeader className="text-left"><SheetTitle>Beat my Aura ➔ VYZUN</SheetTitle><SheetDescription>Send your Aura Challenge card to a friend.</SheetDescription></SheetHeader>
      <div className="-mx-6 overflow-x-auto px-6 pt-3"><div className="flex gap-4">
        {!userId && <p className="text-sm text-muted-foreground">Sign in to send to friends.</p>}
        {userId && friends.isSuccess && !friends.data.length && <p className="text-sm text-muted-foreground">Vibe With people to send them challenges.</p>}
        {friends.data?.map(f => <button key={f.id} onClick={() => void send(f)} aria-label={`Send to @${f.username}`} className="flex w-16 shrink-0 flex-col items-center gap-1">
          <span className="relative"><ChatAvatar username={f.username} avatarUrl={f.avatar_url} className="h-14 w-14" />{sent[f.id] === "sent" && <span className="bg-gradient-brand absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full text-primary-foreground"><Check className="h-3 w-3" /></span>}</span>
          <span className="w-full truncate text-center text-[11px]">{sent[f.id] === "sending" ? "Sending…" : sent[f.id] === "sent" ? "Sent" : f.display_name || f.username}</span>
        </button>)}
      </div></div>
      {error && <p role="alert" className="mt-3 text-xs text-destructive">{error}</p>}
    </SheetContent>
  </Sheet>;
}
