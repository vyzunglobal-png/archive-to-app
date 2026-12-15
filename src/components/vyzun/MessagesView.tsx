import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, BellOff, Pin, ArrowLeft, BadgeCheck, Copy, Crown, MapPin, Phone, Reply, ScanFace, Search, Send, Share2, Trash2, Video, X } from "lucide-react";
import { Logo } from "./Logo";
import { ChatAvatar } from "@/components/vyzun/ChatAvatar";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { useVyzun } from "@/lib/vyzun-store";
import { SafetyMenu } from "./SafetyMenu";
import { useMyBlocks } from "@/lib/safety-actions";
import { safetyErrorMessage } from "@/lib/safety";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { NAV_DESTINATIONS, extractNavMarker, parseNavIntent, type NavTarget } from "@/lib/vyzun-nav";
import { startDirectChat } from "@/lib/social";
import { prefetchChatThread } from "@/lib/prefetch";
import { ChatComposer } from "./ChatComposer";
import { ActionDialog } from "./ActionDialog";
import { PaidActionSheet, type PaidAction } from "./PaidActionSheet";
import { chatMessageText, chatMessageShareText, parseAttachment } from "@/lib/chat-attachments";
import { AuraChatCard, ReelChatCard } from "./ChatCards";
import { MessageActionTrigger } from "./MessageActionTrigger";
import { GUIDE_ANSWERS, GUIDE_STARTERS, type GuideAction } from "@/lib/vyzun-guide";

const VIP_HALO: PaidAction = { title: "VIP Halo", price: "$4.99/mo", description: "A glowing VIP Halo on your Campus Map pin and profile. It appears only after a verified payment." };

function GuideActions({ actions, onHalo }: { actions: GuideAction[]; onHalo: () => void }) {
  return <div className="mt-3 flex flex-wrap gap-2" aria-label="Quick actions">{actions.map(action => {
    if (action === "map") return <Button key={action} asChild size="sm" variant="aiCta"><Link to="/secrets" search={{ tab: "map" }}><MapPin />Open Campus Map</Link></Button>;
    if (action === "scan") return <Button key={action} asChild size="sm" variant="aiCta"><Link to="/"><ScanFace />Scan Face Now</Link></Button>;
    if (action === "halo") return <Button key={action} size="sm" variant="aiCtaPremium" onClick={onHalo}><Crown />Buy VIP Halo</Button>;
    if (action === "reels") return <Button key={action} asChild size="sm" variant="aiCta"><Link to="/reels" search={{}}>Open Reels</Link></Button>;
    return <Button key={action} asChild size="sm" variant="aiCta"><Link to="/secrets" search={{}}>Open Secrets</Link></Button>;
  })}</div>;
}

const TASKS = [{ key: "guide", label: "App guide" }, { key: "hooks", label: "Video hooks" }, { key: "scripts", label: "Scripts" }, { key: "bio", label: "Bio" }, { key: "safety", label: "Brand safety" }] as const;
type Task = typeof TASKS[number]["key"];

const ICEBREAKERS = GUIDE_STARTERS;

type ChatRow = { id: string; kind: string; last_message_at: string | null };
type ChatMsg = { id: string; body: string | null; attachment?: unknown; sender_id: string; created_at: string; reply_to?: string | null; status?: "sending" | "failed" | undefined };
type ChatPref = { chat_id: string; muted: boolean; pinned_at: string | null; archived: boolean; cleared_at: string | null };
type PeopleMap = Record<string, { id: string; username: string; avatar_url: string | null }>;

function ago(ts: string | null) {
  if (!ts) return "";
  const seconds = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

/** Shared full-screen and sheet content. No fabricated threads, unread counts or delivery states. */
export function MessagesView({ startWith }: { startWith?: string } = {}) {
  const { session, loading: sessionLoading } = useVyzunSession();
  const { update } = useVyzun();
  const blocks = useMyBlocks(session?.user.id);
  const signIn = () => update({ onboarded: false });
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [active, setActive] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const [task, setTask] = useState<Task>("guide");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [answers, setAnswers] = useState<{ prompt: string; text: string; actions?: GuideAction[]; nav?: NavTarget }[]>([]);
  const [search, setSearch] = useState("");
  const [battle, setBattle] = useState(false);
  const [paid, setPaid] = useState<PaidAction | null>(null);
  const [menuFor, setMenuFor] = useState<ChatMsg | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMsg | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const lastCardTap = useRef<{ id: string; at: number } | null>(null);
  const threads = useQuery({
    queryKey: ["direct-chats", session?.user.id], enabled: !!session, retry: 1, staleTime: 15_000,
    queryFn: async () => {
      const uid = session?.user.id ?? "";
      const { data: chatRows, error } = await supabase.from("chats").select("id,kind,last_message_at").order("last_message_at", { ascending: false }).limit(30);
      if (error) throw error;
      const chats: ChatRow[] = chatRows ?? [];
      const ids = chats.map(chat => chat.id);
      if (!ids.length) return { chats, people: {} as PeopleMap, unread: {} as Record<string, number> };
      const [participants, unreadRows] = await Promise.all([
        supabase.from("chat_participants").select("chat_id,user_id").in("chat_id", ids).neq("user_id", uid),
        supabase.from("chat_messages").select("chat_id").in("chat_id", ids).neq("sender_id", uid).is("read_at", null).limit(500),
      ]);
      if (participants.error) throw participants.error;
      if (unreadRows.error) throw unreadRows.error;
      const memberIds = [...new Set((participants.data ?? []).map(row => row.user_id))];
      const { data: profiles, error: profileError } = memberIds.length
        ? await supabase.from("profiles").select("id,username,avatar_url").in("id", memberIds)
        : { data: [], error: null };
      if (profileError) throw profileError;
      const people: PeopleMap = {};
      for (const row of participants.data ?? []) {
        const profile = profiles?.find(item => item.id === row.user_id);
        if (profile) people[row.chat_id] = { id: profile.id, username: profile.username, avatar_url: profile.avatar_url };
      }
      const unread: Record<string, number> = {};
      for (const row of unreadRows.data ?? []) unread[row.chat_id] = (unread[row.chat_id] ?? 0) + 1;
      return { chats, people, unread };
    },
  });
  const prefsKey = ["chat-prefs", session?.user.id] as const;
  const prefs = useQuery({ queryKey: prefsKey, enabled: !!session, staleTime: 60_000, queryFn: async () => {
    const { data, error } = await supabase.from("chat_preferences").select("chat_id,muted,pinned_at,archived,cleared_at");
    if (error) throw error;
    return Object.fromEntries((data ?? []).map(p => [p.chat_id, p])) as Record<string, ChatPref>;
  } });
  const [showArchived, setShowArchived] = useState(false);
  const [chatMenu, setChatMenu] = useState<string | null>(null);
  const press = useRef<{ timer: number; fired: boolean } | null>(null);
  /** Save one of my own chat settings; the list updates instantly and rolls back on failure. */
  async function setPref(chatId: string, patch: Partial<Omit<ChatPref, "chat_id">>) {
    const uid = session?.user.id;
    if (!uid) return;
    const before = cache.getQueryData<Record<string, ChatPref>>(prefsKey);
    const current = before?.[chatId] ?? { chat_id: chatId, muted: false, pinned_at: null, archived: false, cleared_at: null };
    cache.setQueryData<Record<string, ChatPref>>(prefsKey, prev => ({ ...prev, [chatId]: { ...current, ...patch } }));
    const { error } = await supabase.from("chat_preferences").upsert({ user_id: uid, ...current, ...patch, chat_id: chatId }, { onConflict: "user_id,chat_id" });
    if (error) { cache.setQueryData(prefsKey, before); setNotice("That change couldn't be saved. Try again."); }
  }
  function startPress(chatId: string) {
    press.current = { fired: false, timer: window.setTimeout(() => { if (press.current) press.current.fired = true; navigator.vibrate?.(40); setChatMenu(chatId); }, 500) };
  }
  function endPress() { if (press.current) window.clearTimeout(press.current.timer); }
  const chatKey = (chatId: string | null) => ["direct-chat", session?.user.id, chatId] as const;
  const messages = useQuery({ queryKey: chatKey(active), enabled: !!session && !!active && active !== "ai", retry: 1, staleTime: Infinity,
    queryFn: async (): Promise<ChatMsg[]> => {
      const { data, error } = await supabase.from("chat_messages").select("id,body,sender_id,created_at,reply_to,attachment").eq("chat_id", active ?? "").is("deleted_at", null).gt("created_at", prefs.data?.[active ?? ""]?.cleared_at ?? "1970-01-01").order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []).reverse();
    },
  });

  // Open a chat requested from a profile ("Message" button).
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!startWith || started.current === startWith || sessionLoading) return;
    if (!session) { setNotice(`Sign in to message @${startWith}.`); return; }
    started.current = startWith;
    void startDirectChat(startWith).then(result => {
      if ("error" in result) { setNotice(result.error); return; }
      setActive(result.chatId);
      void cache.invalidateQueries({ queryKey: ["direct-chats", session.user.id] });
    });
  }, [startWith, session, sessionLoading, cache]);

  // Live delivery: one subscription; RLS only streams messages from my own chats.
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid) return;
    const channel = supabase
      .channel(`chat-messages-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, (payload) => {
        const row = payload.new as ChatMsg & { chat_id: string };
        cache.setQueryData<ChatMsg[]>(["direct-chat", uid, row.chat_id], (prev) => {
          if (!prev) return prev;
          if (prev.some(m => m.id === row.id)) return prev.map(m => (m.id === row.id ? { ...m, status: undefined } : m));
          return [...prev, { id: row.id, body: row.body, attachment: row.attachment ?? null, sender_id: row.sender_id, created_at: row.created_at, reply_to: row.reply_to ?? null }];
        });
        void cache.invalidateQueries({ queryKey: ["direct-chats", uid] });
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_messages" }, (payload) => {
        const gone = (payload.old as { id?: string }).id;
        if (!gone) return;
        for (const [key, list] of cache.getQueriesData<ChatMsg[]>({ queryKey: ["direct-chat", uid] })) {
          if (list?.some(m => m.id === gone)) cache.setQueryData<ChatMsg[]>(key, list.filter(m => m.id !== gone));
        }
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [session?.user.id, cache]);

  // Mark received messages read while the chat is open.
  const lastId = messages.data?.[messages.data.length - 1]?.id;
  useEffect(() => {
    if (!session || !active || active === "ai" || !lastId) return;
    void supabase.rpc("mark_chat_read", { _chat_id: active }).then(() => cache.invalidateQueries({ queryKey: ["direct-chats", session.user.id] }));
  }, [session, active, lastId, cache]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [lastId, answers.length, active]);

  /** Optimistic send: shows instantly, confirms on save, marks failed on error. */
  async function sendChat(text: string): Promise<boolean> {
    const uid = session?.user.id;
    if (!uid || !active || active === "ai") return false;
    const chatId = active;
    const id = crypto.randomUUID();
    const reply = replyTo?.id ?? null;
    setReplyTo(null);
    const optimistic: ChatMsg = { id, body: text, sender_id: uid, created_at: new Date().toISOString(), reply_to: reply, status: "sending" };
    cache.setQueryData<ChatMsg[]>(chatKey(chatId), prev => [...(prev ?? []), optimistic]);
    const { error } = await supabase.from("chat_messages").insert({ id, chat_id: chatId, sender_id: uid, body: text, reply_to: reply });
    cache.setQueryData<ChatMsg[]>(chatKey(chatId), prev => (prev ?? []).map(m => (m.id === id ? { ...m, status: error ? "failed" : undefined } : m)));
    setNotice(error ? (safetyErrorMessage(error) ?? "Message not sent. Check your connection and tap retry.") : null);
    if (!error) void cache.invalidateQueries({ queryKey: ["direct-chats", uid] });
    return !error;
  }

  async function retry(message: ChatMsg) {
    if (!active) return;
    cache.setQueryData<ChatMsg[]>(chatKey(active), prev => (prev ?? []).filter(m => m.id !== message.id));
    await sendChat(message.body ?? "");
  }

  /** Unsend my own message: disappears instantly, restored if the server refuses. */
  async function unsend(message: ChatMsg) {
    if (!active) return;
    const chatId = active;
    const before = cache.getQueryData<ChatMsg[]>(chatKey(chatId));
    cache.setQueryData<ChatMsg[]>(chatKey(chatId), prev => (prev ?? []).filter(m => m.id !== message.id));
    if (message.status === "failed") return;
    const { error } = await supabase.from("chat_messages").delete().eq("id", message.id);
    if (error) { cache.setQueryData(chatKey(chatId), before); setNotice("Couldn't unsend. Try again."); }
  }
  async function copyText(text: string) {
    try { await navigator.clipboard.writeText(text); setNotice("Copied"); } catch { setNotice("Copy isn't available here."); }
  }
  async function shareText(text: string) {
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; } }
    await copyText(text);
  }
  /** Removes the conversation from my list (others keep theirs); optionally unsends my messages first. */
  async function deleteChat(chatId: string, clearMine: boolean) {
    const uid = session?.user.id;
    if (!uid) return;
    setConfirmDelete(null);
    const key = ["direct-chats", uid];
    const before = cache.getQueryData<typeof threads.data>(key);
    cache.setQueryData<typeof threads.data>(key, prev => prev ? { ...prev, chats: prev.chats.filter(c => c.id !== chatId) } : prev);
    if (clearMine) { const { error } = await supabase.from("chat_messages").delete().eq("chat_id", chatId).eq("sender_id", uid); if (error) { cache.setQueryData(key, before); setNotice("Your messages could not be cleared. The chat was kept."); return; } }
    const { error } = await supabase.from("chat_participants").delete().eq("chat_id", chatId).eq("user_id", uid);
    if (error) { cache.setQueryData(key, before); setNotice("The chat couldn't be deleted. Try again."); return; }
    cache.removeQueries({ queryKey: chatKey(chatId) });
  }
  function onCardTap(chatId: string) {
    if (press.current?.fired) { press.current = null; return; }
    setActive(chatId); setNotice(null);
  }

  function goTo(target: NavTarget) {
    const dest = NAV_DESTINATIONS[target];
    window.setTimeout(() => { void navigate({ to: dest.to, search: (dest.search ?? {}) as never }); }, 650);
  }

  const visibleChats = useMemo(() => {
    const query = search.trim().toLowerCase();
    const blocked = blocks.data;
    const p = prefs.data ?? {};
    const chats = (threads.data?.chats ?? []).filter(chat => {
      const id = threads.data?.people[chat.id]?.id;
      if (id && blocked?.has(id)) return false;
      const pref = p[chat.id];
      // A deleted chat stays gone until someone sends a new message.
      if (pref?.cleared_at && (!chat.last_message_at || chat.last_message_at <= pref.cleared_at)) return false;
      return !!pref?.archived === showArchived;
    }).sort((a, b) => (p[b.id]?.pinned_at ?? "").localeCompare(p[a.id]?.pinned_at ?? ""));
    if (!query) return chats;
    return chats.filter(chat => (threads.data?.people[chat.id]?.username ?? "").toLowerCase().includes(query));
  }, [search, threads.data, blocks.data, prefs.data, showArchived]);
  const archivedCount = (threads.data?.chats ?? []).filter(c => prefs.data?.[c.id]?.archived).length;

  async function send() {
    const prompt = draft.trim();
    if (!prompt || busy) return;
    setNotice(null);
    // Smart Action Navigation: obvious "take me to…" requests route instantly, even for guests.
    const intent = parseNavIntent(prompt);
    if (intent) {
      setAnswers(items => [...items, { prompt, text: `Taking you to ${NAV_DESTINATIONS[intent].label} ✨`, nav: intent }]);
      setDraft("");
      goTo(intent);
      return;
    }
    setBusy(true);
    setDraft("");
    const limit = session ? 2000 : 600;
    const history = answers.slice(session ? -4 : -2).flatMap(a => [{ role: "user" as const, content: a.prompt.slice(0, limit) }, { role: "assistant" as const, content: a.text.slice(0, limit) }]);
    const index = answers.length;
    // Show the question right away with an empty reply that fills in as words stream back.
    setAnswers(items => [...items, { prompt, text: "" }]);
    const patch = (text: string, nav?: NavTarget) => setAnswers(items => items.map((a, i) => (i === index ? { ...a, text, ...(nav ? { nav } : {}) } : a)));
    try {
      const token = session ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const res = await fetch("/api/public/vyzun-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ prompt: prompt.slice(0, limit), context: task, history }),
      });
      if (!res.ok || !res.body) {
        const message = await res.text().catch(() => "");
        setAnswers(items => items.filter((_, i) => i !== index)); setDraft(prompt);
        setNotice(message || "VYZUN AI could not connect. Your prompt is still here.");
        return;
      }
      const reader = res.body.getReader(); const decoder = new TextDecoder(); let raw = ""; let frame = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        // Batch paints to one per animation frame so long replies stay smooth.
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; patch(raw.replace(/\[\[nav:[a-z]*\]?\]?\s*$/i, "")); });
      }
      if (frame) cancelAnimationFrame(frame);
      const { text, target } = extractNavMarker(raw);
      patch(text || "On it ✨", target ?? undefined);
      if (target) goTo(target);
    } catch {
      setAnswers(items => items.filter((_, i) => i !== index)); setDraft(prompt);
      setNotice("VYZUN AI could not connect. Your prompt is still here.");
    } finally { setBusy(false); }
  }

  function openAI(prompt?: string) {
    setActive("ai");
    setNotice(null);
    if (!prompt) return;
    const guide = GUIDE_ANSWERS[prompt as keyof typeof GUIDE_ANSWERS];
    if (guide) { setTask("guide"); setAnswers(items => [...items, { prompt, text: guide.text, actions: guide.actions }]); }
    else setDraft(prompt);
  }

  return <section className={cn("space-y-4", active && "vz-chat-thread")}>
    {!active ? <>
      <button onClick={() => openAI()} className="glass-card relative w-full p-4 text-left shadow-[var(--glow-neon)] tap active:tap-active">
        <span aria-hidden className="bg-gradient-secret absolute right-3 top-3 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider text-primary-foreground">PINNED ›</span>
        <div className="flex items-center gap-3">
          <Logo className="h-14 w-14 shrink-0 rounded-[24%] object-cover" />
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-semibold">✨ VYZUN AI <BadgeCheck className="h-4 w-4 text-cyan" /></span>
            <span className="block text-xs text-muted-foreground">Verified Vibe Guide · always pinned first</span>
          </span>
        </div>
      </button>
      <div className="flex flex-wrap gap-2" aria-label="Icebreaker prompts">{ICEBREAKERS.map(prompt => <button key={prompt} onClick={() => openAI(prompt)} className="rounded-full border border-glass-border px-3 py-1.5 text-xs tap active:tap-active hover:border-cyan/60">{prompt}</button>)}</div>
      <label className="neon-search flex items-center gap-2 px-4 py-2.5">
        <Search className="h-4 w-4 shrink-0 text-cyan" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" maxLength={30} className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
      </label>
      {!session && <div className="flex items-center justify-between gap-3 rounded-xl border border-glass-border p-3"><p className="text-sm text-muted-foreground">Sign in to start private 1:1 chats.</p><Button size="sm" className="bg-gradient-secret shrink-0" onClick={signIn}>Sign in to chat</Button></div>}
      {threads.isLoading && <div role="status" aria-label="Loading chats" className="space-y-2">{[0, 1, 2].map(i => <span key={i} className="vz-shimmer h-16 rounded-xl" />)}</div>}
      {threads.isError && <div role="alert" className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Your chats couldn’t connect.</p><Button variant="outline" onClick={() => void threads.refetch()}>Retry</Button></div>}
      {session && threads.isSuccess && visibleChats.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{search.trim() ? "No chats match that name." : "No active chats yet."}</p>}
      {session && (archivedCount > 0 || showArchived) && <button type="button" onClick={() => setShowArchived(v => !v)} className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-sm text-muted-foreground"><Archive className="h-4 w-4" />{showArchived ? "← Back to chats" : `Archived (${archivedCount})`}</button>}
      {visibleChats.map((thread, i) => {
        const person = threads.data?.people[thread.id];
        const unread = threads.data?.unread[thread.id] ?? 0;
        const pref = prefs.data?.[thread.id];
        return <Button key={thread.id} variant="outline" onPointerDown={() => prefetchChatThread(cache, thread.id)} onTouchStart={() => startPress(thread.id)} onTouchEnd={endPress} onTouchMove={endPress} onContextMenu={e => { e.preventDefault(); endPress(); navigator.vibrate?.(40); setChatMenu(thread.id); }} onClick={() => onCardTap(thread.id)} aria-label={`Chat with ${person?.username ? `@${person.username}` : "private chat"} · hold for options`} className="glass-surface vz-no-select h-auto w-full justify-start gap-3 rounded-2xl p-3">
          <ChatAvatar username={person?.username} avatarUrl={person?.avatar_url} />
          <span className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold">{person?.username ? `@${person.username}` : `Private chat ${i + 1}`}</span>{thread.last_message_at && <span className="block text-[11px] text-muted-foreground">Active {ago(thread.last_message_at)} ago</span>}</span>
          {pref?.pinned_at && <Pin aria-label="Pinned" className="h-3.5 w-3.5 shrink-0 text-cyan" />}
          {pref?.muted && <BellOff aria-label="Muted" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
          {unread > 0 && <span aria-label={`${unread} unread`} className="bg-gradient-secret grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold text-primary-foreground">{unread > 9 ? "9+" : unread}</span>}
        </Button>;
      })}
    </> : <>
      <div className="vz-sticky-head flex items-center justify-between gap-3"><Button variant="ghost" size="sm" onClick={() => { setActive(null); setNotice(null); }}><ArrowLeft className="h-4 w-4" />All chats</Button><h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">{active === "ai" ? <><Logo className="h-9 w-9 shrink-0 rounded-[24%] object-cover" /><span className="truncate">VYZUN AI</span></> : threads.data?.people[active]?.username ? <Link to="/profile" search={{ u: threads.data.people[active]!.username }} aria-label={`Open @${threads.data.people[active]!.username}'s profile`} className="flex min-w-0 items-center gap-2 active:opacity-80"><ChatAvatar username={threads.data.people[active]!.username} avatarUrl={threads.data.people[active]!.avatar_url} className="h-9 w-9 text-sm" /><span className="truncate">@{threads.data.people[active]!.username}</span></Link> : <><ChatAvatar className="h-9 w-9 text-sm" /><span className="truncate">Private chat</span></>}</h2>{active !== "ai" && <div className="flex gap-1"><SafetyMenu userId={threads.data?.people[active]?.id} username={threads.data?.people[active]?.username} chatId={active} onBlocked={() => { const name = threads.data?.people[active]?.username; setActive(null); setNotice(`${name ? `@${name}` : "This person"} is blocked. They can't message you, and you won't see their Reels.`); }} /><Button variant="outline" size="icon" aria-label="Audio call" onClick={() => setNotice("Calling is not connected yet. No call was placed.")}><Phone className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Video call" onClick={() => setNotice("Video calling is not connected yet. No call was placed.")}><Video className="h-4 w-4" /></Button></div>}</div>
      {active === "ai" ? <>
        <div className="chat-ambience rounded-lg border border-magenta/30 p-4"><p className="text-sm leading-relaxed">Hey, I’m VYZUN AI ✨ your Verified Vibe Guide. Ask me anything — or say “take me to the map”, “open reels” or “go to my profile” and I’ll take you there.</p><div className="mt-3 flex flex-wrap gap-2">{ICEBREAKERS.map(prompt => <Button key={prompt} size="sm" variant="outline" className="h-auto whitespace-normal rounded-full text-left text-xs" onClick={() => openAI(prompt)}>{prompt}</Button>)}</div><GuideActions actions={["map", "scan", "halo"]} onHalo={() => setPaid(VIP_HALO)} /></div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="AI task">{TASKS.map(t => <Button key={t.key} size="sm" variant={task === t.key ? "default" : "outline"} onClick={() => setTask(t.key)}>{t.label}</Button>)}</div>
        <div className="min-h-40 space-y-4" aria-live="polite">{answers.map((answer, i) => <div key={i} className="space-y-2"><p className="vz-bubble-out ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm">{answer.prompt}</p><div className="w-fit max-w-[90%] rounded-2xl rounded-bl-md border border-glass-border px-4 py-3">{answer.text ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{answer.text}</p> : <span role="status" aria-label="VYZUN AI is typing" className="vz-typing inline-flex py-1"><span /><span /><span /></span>}{answer.actions && <GuideActions actions={answer.actions} onHalo={() => setPaid(VIP_HALO)} />}{answer.nav && <Button size="sm" variant="aiCta" className="mt-3" onClick={() => goTo(answer.nav!)}>Open {NAV_DESTINATIONS[answer.nav].label}</Button>}</div></div>)}<div ref={bottom} /></div>
        <form onSubmit={e => { e.preventDefault(); void send(); }} className="flex items-end gap-2"><textarea value={draft} onChange={e => setDraft(e.target.value)} maxLength={2000} rows={2} aria-label="Message VYZUN AI" placeholder={task === "guide" ? "Ask anything — or say “open reels”…" : "What are you creating?"} className="min-w-0 flex-1 resize-none rounded-xl border border-glass-border bg-background px-3 py-2 text-sm" /><Button type="submit" aria-label="Send to VYZUN AI" disabled={busy || !draft.trim()} className="bg-gradient-brand h-11 w-11 shrink-0 rounded-full p-0"><Send className="h-4 w-4" /></Button></form>
      </> : <>
        <div className="vz-mini-capsule flex h-8 items-center gap-2 rounded-full pl-3 pr-1 text-[11px]">
          <span className="min-w-0 flex-1 truncate font-semibold text-cyan" title="Compatibility needs both participants’ shared Aura Cards.">✨ Aura Match · —</span>
          <button type="button" onClick={() => setPaid({ title: "Instant Identity Unmask", price: "$4.99", description: "Identity is revealed only with both participants’ consent and verified payment. No verified mutual match is available." })} className="bg-gradient-brand h-6 shrink-0 rounded-full px-2.5 font-bold text-primary-foreground active:scale-95">$4.99 Unmask</button>
        </div>
        {messages.isLoading && <div role="status" aria-label="Loading messages" className="space-y-2">{[60, 40, 70].map((w, i) => <span key={i} className={cn("vz-shimmer h-9 rounded-2xl", i % 2 && "ml-auto")} style={{ width: `${w}%` }} />)}</div>}
        {messages.isError && <p role="alert" className="text-sm text-destructive">Messages could not be loaded.</p>}
        {messages.isSuccess && messages.data.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Say hi 👋 Messages arrive live.</p>}
        <div className="space-y-2" aria-live="polite">{messages.data?.map(message => {
          const mine = message.sender_id === session?.user.id;
          return <div key={message.id} className={cn("flex max-w-[90%] flex-col", mine && "ml-auto items-end")}>
            {!parseAttachment(message.attachment) && <MessageActionTrigger onActions={() => setMenuFor(message)} className={cn("vz-msg-bubble block whitespace-pre-wrap rounded-2xl border border-glass-border px-4 py-2.5 text-left text-sm", mine && "vz-bubble-out rounded-br-md", message.status === "sending" && "opacity-70")}>
              {message.reply_to && (() => { const q = messages.data?.find(m => m.id === message.reply_to); return <span className="mb-1 block truncate border-l-2 border-magenta pl-2 text-[11px] opacity-80">{q ? chatMessageText(q) : "Original message"}</span>; })()}
              {message.body ?? "Media message"}
            </MessageActionTrigger>}
            {(() => { const a = parseAttachment(message.attachment); return a?.type === "reel" ? <ReelChatCard reel={a} onActions={() => setMenuFor(message)} /> : a?.type === "aura" ? <AuraChatCard aura={a} /> : null; })()}
            {mine && message.status === "failed" ? <button onClick={() => void retry(message)} className="mt-1 text-[11px] text-destructive underline">Not sent · Tap to retry</button> : <span className="mt-0.5 text-[10px] text-muted-foreground">{message.status === "sending" ? "Sending…" : ago(message.created_at)}</span>}
          </div>;
        })}<div ref={bottom} /></div>
        <div className="vz-composer-dock">
        {replyTo && <div className="vz-mini-capsule mb-1 flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs"><Reply className="h-3.5 w-3.5 shrink-0 text-magenta" /><span className="min-w-0 flex-1 truncate">Replying to: {chatMessageText(replyTo)}</span><button aria-label="Cancel reply" onClick={() => setReplyTo(null)}><X className="h-4 w-4" /></button></div>}
        <ChatComposer onSend={sendChat} onBattle={() => setBattle(true)} onLoot={() => setPaid({ title: "Secret Loot Box", price: "$1.99", description: "Self-destructing secrets require encrypted delivery, recipient consent and 24-hour expiry. Reward odds must be disclosed before any verified purchase. Delivery is not activated." })} />
        </div>
      </>}
    </>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    <ActionDialog title={battle ? "Aura Battle" : null} description="A holographic duel needs both participants’ shared Aura Cards and consent. No opponent score or match is available yet." onClose={() => setBattle(false)}><Button asChild className="bg-gradient-vyzun"><Link to="/">Create your Aura Card</Link></Button></ActionDialog>
    <PaidActionSheet action={paid} onClose={() => setPaid(null)} />
    {chatMenu && (() => { const pref = prefs.data?.[chatMenu]; const name = threads.data?.people[chatMenu]?.username; const close = () => setChatMenu(null); return <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={close}>
      <div role="menu" aria-label="Chat actions" className="vz-msg-menu w-full max-w-sm overflow-hidden rounded-3xl p-2" onClick={e => e.stopPropagation()}>
        <p className="px-3 py-2 text-xs text-muted-foreground">{name ? `@${name}` : "Private chat"}</p>
        {[
          { label: pref?.muted ? "🔔 Unmute" : "🔇 Mute", run: () => void setPref(chatMenu, { muted: !pref?.muted }) },
          { label: pref?.pinned_at ? "📌 Unpin" : "📌 Pin", run: () => void setPref(chatMenu, { pinned_at: pref?.pinned_at ? null : new Date().toISOString() }) },
          { label: pref?.archived ? "📦 Unarchive" : "📦 Archive Chat", run: () => void setPref(chatMenu, { archived: !pref?.archived }) },
          { label: "🗑️ Delete Chat", danger: true, run: () => { const id = chatMenu; void setPref(id, { cleared_at: new Date().toISOString(), pinned_at: null, archived: false }).then(() => cache.removeQueries({ queryKey: chatKey(id) })); } },
        ].map(item => <button key={item.label} role="menuitem" onClick={() => { item.run(); close(); }} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm font-medium active:bg-muted", item.danger && "text-destructive")}>{item.label}</button>)}
      </div>
    </div>; })()}
    {menuFor && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={() => setMenuFor(null)}>
      <div role="menu" aria-label="Message actions" className="vz-msg-menu w-full max-w-sm overflow-hidden rounded-3xl p-2" onClick={e => e.stopPropagation()}>
        <p className="line-clamp-2 px-3 py-2 text-xs text-muted-foreground">{chatMessageText(menuFor)}</p>
        {[
          ...(menuFor.sender_id === session?.user.id ? [{ label: "Unsend", icon: Trash2, danger: true, run: () => void unsend(menuFor) }] : []),
          { label: "Copy Text", icon: Copy, run: () => void copyText(chatMessageText(menuFor)) },
          { label: "Reply", icon: Reply, run: () => setReplyTo(menuFor) },
          { label: "Share Message", icon: Share2, run: () => void shareText(chatMessageShareText(menuFor, window.location.origin)) },
        ].map(({ label, icon: Icon, run, ...rest }) => <Button variant="ghost" key={label} role="menuitem" onClick={() => { run(); setMenuFor(null); }} className={cn("h-auto w-full justify-start gap-3 rounded-2xl px-3 py-3 text-sm font-medium active:bg-muted", "danger" in rest && "text-destructive")}><Icon className="h-4 w-4" />{label}</Button>)}
      </div>
    </div>}
    <ActionDialog title={confirmDelete ? "Delete this chat?" : null} description="The conversation is removed from your Messages. Clearing also unsends every message you sent in it." onClose={() => setConfirmDelete(null)}>
      {confirmDelete && <div className="grid gap-2">
        <Button variant="destructive" onClick={() => void deleteChat(confirmDelete, false)}>Delete Full Chat</Button>
        <Button variant="outline" onClick={() => void deleteChat(confirmDelete, true)}>Clear Conversation & Delete</Button>
      </div>}
    </ActionDialog>
  </section>;
}
