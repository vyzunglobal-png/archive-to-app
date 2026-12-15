import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useDebounced } from "@/hooks/use-debounced";
import { ChatAvatar } from "./ChatAvatar";
import { useServerFn } from "@tanstack/react-start";
import { sendModeratedSecret } from "@/lib/message-safety.functions";
import { Copy, Search, Send, Share2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { secretDropLink } from "@/lib/vyzun-links";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { BLOCKED_WORDS_MESSAGE, containsBlockedWords } from "@/lib/safety";
import { sanitizeSearchQuery, sanitizeText } from "@/lib/sanitize";

const schema = z.object({
  username: z.string().trim().min(2, "Enter a username").max(30).regex(/^@?[a-z0-9._]+$/i, "Invalid username"),
  body: z.string().trim().min(1, "Write a message").max(500, "Max 500 characters"),
});

export function SendSecretPanel({ username, initialTo = "" }: { username: string; initialTo?: string }) {
  const { session, profile } = useVyzunSession();
  const handle = profile?.username ?? username;
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const link = origin ? secretDropLink(origin, handle) : "";
  const sendMessage = useServerFn(sendModeratedSecret);
  const [to, setTo] = useState(initialTo);
  useEffect(() => { if (initialTo) setTo(initialTo); }, [initialTo]);
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentPulse, setSentPulse] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const term = useDebounced(to.trim().replace(/^@/, "").toLowerCase(), 150);
  const people = useQuery({
    queryKey: ["secret-recipients", term], enabled: pickerOpen && term.length >= 1, staleTime: 60_000,
    queryFn: async () => {
      const safe = sanitizeSearchQuery(term, 30);
      const { data, error } = await supabase.from("profiles").select("id,username,display_name,avatar_url").or(`username.ilike.${safe}%,display_name.ilike.${safe}%`).neq("id", session?.user.id ?? "").limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus("Link copied."); } catch { setStatus("Could not copy. Please try sharing instead."); }
  }
  async function share() {
    const text = "Send me an anonymous secret on VYZUN 👻";
    if (navigator.share) await navigator.share({ text, url: link }).catch(() => {});
    else await copy();
  }

  async function send() {
    const cleanBody = sanitizeText(body, 500);
    const parsed = schema.safeParse({ username: to, body: cleanBody });
    if (!parsed.success) return setStatus(parsed.error.issues[0]?.message ?? "Check your message");
    if (!session) return setStatus("Sign in to send a secret.");
    if (containsBlockedWords(parsed.data.body)) return setStatus(BLOCKED_WORDS_MESSAGE);
    setSending(true);
    setStatus(null);
    const name = parsed.data.username.replace(/^@/, "").toLowerCase();
    try {
      const result = await sendMessage({ data: { username: name, body: parsed.data.body } });
      setStatus(result.message);
      if (result.ok) { setTo(""); setBody(""); setSentPulse(x => x + 1); }
    } catch (e) { setStatus(e instanceof Error ? e.message : "Could not send safely. Please try again."); }
    finally { setSending(false); }
  }

  return (
    <div className="space-y-3">
      <div className="glass-card space-y-4 p-4">
        <div className="min-w-0 space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Your anonymous link</p>
          <p className="text-gradient-secret truncate text-sm font-bold" title={link}>vyzun.app/ask/@{handle}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="linkCopy" onClick={copy} disabled={!origin}>
            <Copy /> Copy Link
          </Button>
          <Button variant="linkShare" onClick={share} disabled={!origin}>
            <Share2 /> Share Link
          </Button>
        </div>
      </div>

      <div className="glass-card p-4">
        <h2 className="font-semibold">Send a Secret Message</h2>
        <div className="relative">
        <label className="neon-search mt-3 flex items-center gap-2 px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={to}
            onChange={(e) => { setTo(e.target.value); setPickerOpen(true); }}
            onFocus={() => setPickerOpen(true)}
            onBlur={() => window.setTimeout(() => setPickerOpen(false), 150)}
            role="combobox"
            aria-expanded={pickerOpen}
            autoComplete="off"
            placeholder="Search username"
            aria-label="Search username"
            maxLength={31}
            className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
          {pickerOpen && term && (
            <ul role="listbox" aria-label="Matching users" className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-glass-border bg-popover p-1 shadow-lg">
              {people.isLoading && Array.from({ length: 3 }).map((_, i) => <li key={i} className="vz-shimmer m-1 h-11 rounded-lg" />)}
              {people.isSuccess && people.data.length === 0 && <li className="px-3 py-2.5 text-xs text-muted-foreground">No users match “{term}”.</li>}
              {people.data?.map(p => (
                <li key={p.id} role="option" aria-selected={false}>
                  <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => { setTo(p.username); setPickerOpen(false); }} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted">
                    <ChatAvatar username={p.username} avatarUrl={p.avatar_url} className="h-9 w-9 text-sm" />
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{p.display_name || p.username}</span><span className="block truncate text-xs text-muted-foreground">@{p.username}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">🔒 Protected by AI moderation. Bullying or hate speech is strictly prohibited.</p>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Say it anonymously — but keep it kind."
          aria-label="Secret message"
          className="mt-2 w-full resize-none rounded-xl border border-glass-border bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground"
        />
        <Button
          onClick={send}
          disabled={sending}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-vyzun py-3 font-semibold text-primary-foreground shadow-[var(--glow-cyan)] tap active:tap-active disabled:opacity-60"
        >
          <Send key={sentPulse} className={sentPulse ? "vz-pop h-4 w-4" : "h-4 w-4"} /> {sending ? "Sending…" : "Send Secret Message"}
        </Button>
        {status && <p aria-live="polite" className="mt-2 text-center text-xs text-muted-foreground">{status}</p>}
      </div>
    </div>
  );
}
