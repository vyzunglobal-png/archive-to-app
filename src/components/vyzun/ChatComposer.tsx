import { useEffect, useRef, useState } from "react";
import { Camera, Gift, ImagePlus, Mic, Plus, Send, Smile, Square, Swords, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionDialog } from "./ActionDialog";
import { validChatPreview } from "@/lib/chat-media";

/** Text messages deliver live through `onSend`; attachments stay as local previews until media delivery is activated. */
export function ChatComposer({ onBattle, onLoot, onSend }: { onBattle: () => void; onLoot: () => void; onSend?: (text: string) => Promise<boolean> }) {
  const [draft, setDraft] = useState("");
  const [picker, setPicker] = useState(false);
  const [tray, setTray] = useState(false);
  const [recording, setRecording] = useState(false);
  const [media, setMedia] = useState<{ url: string; type: string; name: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (recorder.current?.state === "recording") recorder.current.stop(); stream.current?.getTracks().forEach(track => track.stop()); }; }, []);
  useEffect(() => () => { if (media) URL.revokeObjectURL(media.url); }, [media]);
  function preview(file?: File) {
    if (!file) return;
    if (!validChatPreview(file)) { setNotice("Choose a nonempty photo, video or audio file up to 20 MB."); return; }
    setMedia({ url: URL.createObjectURL(file), type: file.type, name: file.name });
  }
  async function record() {
    if (recording) { recorder.current?.stop(); return; }
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setNotice("Voice recording is unavailable in this browser."); return; }
      const audio = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) { audio.getTracks().forEach(track => track.stop()); return; }
      stream.current = audio;
      const next = new MediaRecorder(audio); recorder.current = next;
      const parts: BlobPart[] = [];
      next.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      next.onstop = () => { audio.getTracks().forEach(track => track.stop()); if (!alive.current) return; setRecording(false); preview(new File(parts, "voice-note.webm", { type: next.mimeType || "audio/webm" })); };
      next.start(); setRecording(true);
    } catch { setNotice("Microphone access was denied. Your draft is still here."); }
  }
  return <div className="app-chrome sticky bottom-0 space-y-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
    {media && <div className="relative rounded-lg border border-cyan/30 p-3"><p className="mb-2 truncate text-xs text-muted-foreground">Private preview · {media.name}</p>{media.type.startsWith("image/") ? <img src={media.url} alt="Attachment preview" className="max-h-52 w-full object-contain" /> : media.type.startsWith("video/") ? <video src={media.url} controls className="max-h-52 w-full" /> : <audio src={media.url} controls className="w-full" />}<Button variant="ghost" size="icon" aria-label="Remove attachment" onClick={() => setMedia(null)}><Trash2 /></Button></div>}
    {recording && <div role="status" className="flex h-12 items-center justify-center gap-1" aria-label="Recording voice note">{Array.from({ length: 18 }, (_, i) => <span key={i} className="voice-wave h-6 w-1 rounded-full bg-cyan" />)}</div>}
    {picker && <div className="flex flex-wrap gap-2 rounded-lg border border-glass-border p-2">{["✨", "🔥", "💜", "😂", "👀", "🫶", "🎉", "💎"].map(emoji => <Button variant="ghost" size="icon" key={emoji} onClick={() => setDraft(text => text + emoji)}>{emoji}</Button>)}<Button variant="outline" size="sm" onClick={() => setNotice("A licensed GIF catalogue is not connected yet. You can attach your own GIF.")}>GIF</Button></div>}
    {tray && <div className="vz-tray flex justify-around rounded-2xl p-2" role="menu" aria-label="Attach">{[
      { label: "Camera", icon: Camera, action: () => camera.current?.click() },
      { label: "Gallery", icon: ImagePlus, action: () => upload.current?.click() },
      { label: recording ? "Stop" : "Voice", icon: recording ? Square : Mic, action: () => void record() },
      { label: "Battle", icon: Swords, action: onBattle },
      { label: "Gift", icon: Gift, action: onLoot },
    ].map(({ label, icon: Icon, action }) => <button key={label} type="button" role="menuitem" onClick={() => { action(); setTray(false); }} className="flex flex-col items-center gap-1 text-[10px]"><span className="vz-share-circle !h-10 !w-10"><Icon className="h-4 w-4" /></span>{label}</button>)}</div>}
    <form onSubmit={event => {
      event.preventDefault();
      const text = draft.trim();
      if (media && !text) { setNotice("Photo, video and voice sending isn't switched on yet. Your attachment stays on this device; nothing was sent."); return; }
      if (!onSend) { setNotice("Sign in and open a chat to send messages. Nothing was sent."); return; }
      if (!text) return;
      setDraft("");
      if (media) setNotice("Your text was sent. Attachments aren't switched on yet, so the attachment stayed on this device.");
      void onSend(text.slice(0, 2000));
    }}>
      <div className="vz-capsule flex items-center gap-1.5 rounded-full p-1.5">
        <button type="button" aria-label="Attach" aria-expanded={tray} onClick={() => setTray(v => !v)} className={`vz-share-circle !h-9 !w-9 shrink-0 transition-transform ${tray ? "rotate-45" : ""}`}><Plus className="h-4 w-4" /></button>
        <button type="button" aria-label="Emoji" onClick={() => setPicker(v => !v)} className="grid h-9 w-9 shrink-0 place-items-center text-muted-foreground"><Smile className="h-5 w-5" /></button>
        <input enterKeyHint="send" maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} aria-label="Message" placeholder="Message..." className="min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground" />
        {draft.trim() || media
          ? <button type="submit" aria-label="Send private message" className="vz-share-circle vz-pop !h-9 !w-9 shrink-0"><Send className="h-4 w-4" /></button>
          : <button type="button" aria-label={recording ? "Stop recording" : "Record voice note"} onClick={() => void record()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-foreground">{recording ? <Square className="h-4 w-4" /> : <Mic className="h-5 w-5" />}</button>}
      </div>
    </form>
    <input ref={upload} type="file" accept="image/*,video/*,audio/*" className="hidden" onChange={event => { preview(event.target.files?.[0]); event.target.value = ""; }} />
    <input ref={camera} type="file" accept="image/*,video/*" capture="user" className="hidden" onChange={event => { preview(event.target.files?.[0]); event.target.value = ""; }} />
    <ActionDialog title={notice ? "Chat status" : null} description={notice ?? undefined} onClose={() => setNotice(null)} />
  </div>;
}