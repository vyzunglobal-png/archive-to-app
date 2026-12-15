import { useEffect, useState } from "react";
import { ArrowLeft, Archive, Download, Pencil, Trash2 } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type Visibility = "public" | "friends" | "secret_drop";
export type ManagedReel = { id: string; caption: string; video_url: string | null; visibility?: string | undefined };

/** Owner-only actions for a Reel. Every change is shown instantly and rolled back if saving fails. */
export function ReelCreatorMenu({ reel, onClose, onChanged, onRemoved, onSave, onStatus }: {
  reel: ManagedReel | null; onClose: () => void;
  onChanged: (id: string, patch: { caption: string }) => void; onRemoved: (id: string) => void;
  onSave: (id: string, url: string | null) => void; onStatus: (title: string, text: string) => void;
}) {
  const [mode, setMode] = useState<"menu" | "edit" | "delete">("menu");
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("public");
  useEffect(() => { if (reel) { setMode("menu"); setCaption(reel.caption); setVisibility((reel.visibility as Visibility) ?? "public"); } }, [reel]);
  if (!reel) return null;
  const id = reel.id;
  const beforeCaption = reel.caption;

  async function saveEdit() {
    const before = beforeCaption;
    onChanged(id, { caption }); onClose();
    const { error } = await supabase.from("reels").update({ caption: caption.trim().slice(0, 2200), visibility }).eq("id", id);
    if (error) { onChanged(id, { caption: before }); onStatus("Not saved", "Your changes couldn't be saved. Try again."); }
  }
  async function hide() {
    onRemoved(id); onClose();
    const { error } = await supabase.from("reels").update({ is_published: false }).eq("id", id);
    onStatus(error ? "Not hidden" : "Reel archived", error ? "The Reel couldn't be hidden. Try again." : "Only you can see it now.");
  }
  async function remove() {
    onRemoved(id); onClose();
    const { error } = await supabase.from("reels").delete().eq("id", id);
    onStatus(error ? "Not deleted" : "Reel deleted", error ? "The Reel couldn't be deleted. Refresh and try again." : "Your Reel is gone for good.");
  }

  return (
    <Sheet open onOpenChange={o => { if (!o) onClose(); }}>
      <SheetContent side="bottom" className="rounded-t-3xl pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="flex-row items-center gap-2 text-left">
          {mode !== "menu" && <button onClick={() => setMode("menu")} aria-label="Back" className="grid h-9 w-9 place-items-center rounded-full border border-glass-border"><ArrowLeft className="h-4 w-4" /></button>}
          <div><SheetTitle>{mode === "edit" ? "Edit Reel" : mode === "delete" ? "Delete Reel?" : "Your Reel"}</SheetTitle><SheetDescription>{mode === "delete" ? "This can't be undone." : "Only you see these options."}</SheetDescription></div>
        </SheetHeader>
        {mode === "menu" && <div className="mt-4 grid gap-2">
          <Button variant="outline" className="justify-start" onClick={() => setMode("edit")}><Pencil />Edit caption & privacy</Button>
          <Button variant="outline" className="justify-start" onClick={() => void hide()}><Archive />Hide / Archive</Button>
          <Button variant="outline" className="justify-start" disabled={!reel.video_url} onClick={() => { onSave(id, reel.video_url); onClose(); }}><Download />Save to Gallery</Button>
          <Button variant="destructive" className="justify-start" onClick={() => setMode("delete")}><Trash2 />Delete Reel</Button>
        </div>}
        {mode === "edit" && <div className="mt-4 space-y-3">
          <textarea value={caption} onChange={e => setCaption(e.target.value)} maxLength={2200} rows={3} aria-label="Caption" className="w-full rounded-xl border border-glass-border bg-background p-3 text-sm" />
          <div className="flex gap-2" role="radiogroup" aria-label="Who can see this">{(["public", "friends", "secret_drop"] as const).map(v => <Button key={v} size="sm" variant={visibility === v ? "default" : "outline"} aria-pressed={visibility === v} onClick={() => setVisibility(v)}>{v === "public" ? "Everyone" : v === "friends" ? "Friends" : "Secret Drop"}</Button>)}</div>
          <Button className="bg-gradient-brand w-full" onClick={() => void saveEdit()}>Save</Button>
        </div>}
        {mode === "delete" && <div className="mt-4 grid gap-2"><Button variant="destructive" onClick={() => void remove()}>Delete forever</Button><Button variant="outline" onClick={() => setMode("menu")}>Cancel</Button></div>}
      </SheetContent>
    </Sheet>
  );
}
