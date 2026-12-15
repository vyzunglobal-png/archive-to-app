import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, BadgeCheck, Check, Plus, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useVibeState } from "@/lib/social";
import { ChatAvatar } from "./ChatAvatar";
import { cn } from "@/lib/utils";

export type VibeKind = "vibers" | "vibing";
type Person = { id: string; username: string; display_name: string; avatar_url: string | null; is_verified: boolean };

export const vibeListKey = (userId?: string, kind?: VibeKind) => ["vibe-list", userId, kind] as const;

/** Real Vibers / Vibing for a profile; cached so switching tabs is instant. */
export function useVibeList(userId: string | undefined, kind: VibeKind, enabled = true) {
  return useQuery({
    queryKey: vibeListKey(userId, kind), enabled: !!userId && enabled, staleTime: 60_000,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await supabase.rpc("vibe_list", { _user_id: userId ?? "", _kind: kind });
      if (error) throw error;
      return (data ?? []) as Person[];
    },
  });
}

function Row({ person, myId, onOpen }: { person: Person; myId?: string | undefined; onOpen: () => void }) {
  const { vibing, toggle } = useVibeState(myId, person.id);
  const isMe = person.id === myId;
  return (
    <li className="flex items-center gap-3 py-2">
      <Link to="/profile" search={{ u: person.username }} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3">
        <ChatAvatar username={person.username} avatarUrl={person.avatar_url} className="h-12 w-12" />
        <span className="min-w-0">
          <span className="flex items-center gap-1 truncate text-sm font-semibold">{person.display_name || person.username}{person.is_verified && <BadgeCheck className="h-4 w-4 shrink-0 text-cyan" />}</span>
          <span className="block truncate text-xs text-muted-foreground">@{person.username}</span>
        </span>
      </Link>
      {myId && !isMe && (
        <button onClick={() => toggle.mutate(!vibing)} aria-pressed={vibing}
          className={cn("flex h-9 shrink-0 items-center gap-1 rounded-full px-4 text-xs font-bold active:scale-95", vibing ? "border border-glass-border" : "bg-gradient-brand text-primary-foreground")}>
          {vibing ? <><Check className="h-3.5 w-3.5" />Vibing</> : <><Plus className="h-3.5 w-3.5" />Vibe</>}
        </button>
      )}
    </li>
  );
}

/** Full-screen Vibers / Vibing list with search and tabs. */
export function VibeListSheet({ userId, username, kind, myId, onClose, onKind }: { userId?: string | undefined; username: string; kind: VibeKind | null; myId?: string | undefined; onClose: () => void; onKind: (k: VibeKind) => void }) {
  const [q, setQ] = useState("");
  const vibers = useVibeList(userId, "vibers", !!kind);
  const vibing = useVibeList(userId, "vibing", !!kind);
  const list = kind === "vibing" ? vibing : vibers;
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^@/, "");
    return (list.data ?? []).filter(p => !t || p.username.toLowerCase().includes(t) || p.display_name.toLowerCase().includes(t));
  }, [list.data, q]);
  if (!kind) return null;
  return (
    <div role="dialog" aria-label={kind === "vibers" ? "Vibers" : "Vibing"} className="vz-fullscreen fixed inset-0 z-50 flex flex-col bg-background">
      <header className="mx-auto w-full max-w-lg px-4 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 py-2">
          <button onClick={onClose} aria-label="Back" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-glass-border active:scale-95"><ArrowLeft className="h-5 w-5" /></button>
          <h1 className="truncate font-display text-lg font-semibold">@{username}</h1>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-2" role="tablist">
          {(["vibers", "vibing"] as const).map(k => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => onKind(k)}
              className={cn("rounded-xl py-2 text-sm font-semibold", kind === k ? "bg-gradient-brand text-primary-foreground" : "border border-glass-border")}>
              {k === "vibers" ? `Vibers${vibers.data ? ` · ${vibers.data.length}` : ""}` : `Vibing${vibing.data ? ` · ${vibing.data.length}` : ""}`}
            </button>
          ))}
        </div>
        <label className="neon-search mt-3 flex items-center gap-2 px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search" aria-label="Search people" maxLength={30} className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </label>
      </header>
      <ul className="mx-auto w-full max-w-lg flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        {list.isLoading && Array.from({ length: 6 }).map((_, i) => <li key={i} className="flex items-center gap-3 py-2"><span className="vz-shimmer h-12 w-12 rounded-[30%]" /><span className="flex-1 space-y-1.5"><span className="vz-shimmer block h-3 w-32 rounded" /><span className="vz-shimmer block h-2.5 w-20 rounded" /></span></li>)}
        {list.isError && <li className="py-8 text-center text-sm text-muted-foreground">This list couldn't load. <button className="underline" onClick={() => void list.refetch()}>Retry</button></li>}
        {list.isSuccess && shown.length === 0 && <li className="py-10 text-center text-sm text-muted-foreground">{q.trim() ? "No one matches that search." : kind === "vibers" ? "No Vibers yet." : "Not vibing with anyone yet."}</li>}
        {shown.map(p => <Row key={p.id} person={p} myId={myId} onOpen={onClose} />)}
      </ul>
    </div>
  );
}
