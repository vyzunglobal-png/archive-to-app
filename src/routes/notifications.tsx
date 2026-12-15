import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, Ghost, Heart, MessageCircle, Sparkles } from "lucide-react";
import { ChatAvatar } from "@/components/vyzun/ChatAvatar";
import { BackButton } from "@/components/vyzun/BackButton";
import { useClearNotifications, useNotifications } from "@/components/vyzun/NotificationsSheet";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { useVyzun } from "@/lib/vyzun-store";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [
    { title: "Activity — VYZUN" },
    { name: "description", content: "Your latest VYZUN activity, live." },
    { property: "og:title", content: "Activity — VYZUN" },
    { property: "og:description", content: "Your latest VYZUN activity, live." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ActivityPage,
});

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const time = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function ActivityPage() {
  const { session } = useVyzunSession();
  const { update } = useVyzun();
  const uid = session?.user.id;
  const notes = useNotifications(uid);
  useClearNotifications(uid);
  const actorIds = [...new Set((notes.data ?? []).map(n => n.actor_id).filter((x): x is string => !!x))];
  const actors = useQuery({
    queryKey: ["notification-actors", actorIds.join(",")], enabled: actorIds.length > 0, staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("id,username,avatar_url").in("id", actorIds);
      return new Map((data ?? []).map(p => [p.id, p]));
    },
  });

  const now = new Date();
  const groups = [
    { label: "Today", items: (notes.data ?? []).filter(n => sameDay(new Date(n.created_at), now)) },
    { label: "Earlier", items: (notes.data ?? []).filter(n => !sameDay(new Date(n.created_at), now)) },
  ].filter(g => g.items.length);

  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 pb-28 pt-[max(12px,env(safe-area-inset-top))]">
      <header className="flex items-center gap-3 py-3"><BackButton /><h1 className="font-display text-xl font-semibold">Activity</h1></header>
      {!uid && <button onClick={() => update({ onboarded: false })} className="bg-gradient-brand mt-6 w-full rounded-full py-3 text-sm font-semibold text-primary-foreground">Sign in to see your activity</button>}
      {uid && notes.isLoading && <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="vz-shimmer h-16 rounded-2xl" />)}</div>}
      {uid && notes.isError && <p className="text-sm text-destructive">Activity couldn't load. Pull down or try again.</p>}
      {uid && notes.isSuccess && !groups.length && <div className="flex flex-col items-center gap-2 py-16 text-muted-foreground"><Bell className="h-10 w-10" /><p className="text-sm">You're all caught up.</p></div>}
      {groups.map(g => (
        <section key={g.label} className="mb-5">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</h2>
          <div className="space-y-1">{g.items.map(n => (
            <NoteRow key={n.id} n={n} actor={n.actor_id ? actors.data?.get(n.actor_id) : undefined} when={g.label === "Today" ? time(new Date(n.created_at)) : new Date(n.created_at).toLocaleDateString()} />
          ))}</div>
        </section>
      ))}
    </div>
  );
}

type Actor = { id: string; username: string; avatar_url: string | null };
type N = NonNullable<ReturnType<typeof useNotifications>["data"]>[number];
const BADGE = { viber: Sparkles, message: MessageCircle, reel_like: Heart, reel_comment: MessageCircle, secret: Ghost } as const;

function NoteRow({ n, actor, when }: { n: N; actor: Actor | undefined; when: string }) {
  const p = (n.payload && typeof n.payload === "object" ? n.payload : {}) as Record<string, unknown>;
  const username = actor?.username ?? (typeof p["username"] === "string" ? p["username"] : undefined);
  const reel = typeof p["reel_id"] === "string" ? p["reel_id"] : undefined;
  const Badge = BADGE[(n.category ?? "") as keyof typeof BADGE] ?? Bell;
  const body = (
    <>
      <span className="relative shrink-0">
        <span className="vz-dp-ring block">{username || n.category !== "secret"
          ? <ChatAvatar username={username ?? "vyzun"} avatarUrl={actor?.avatar_url ?? null} className="h-11 w-11 border-2 border-background" />
          : <span className="grid h-11 w-11 place-items-center rounded-[30%] border-2 border-background bg-background"><Ghost className="h-5 w-5" /></span>}</span>
        <span className="bg-gradient-brand absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full border-2 border-background text-primary-foreground"><Badge className="h-2.5 w-2.5" /></span>
      </span>
      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{n.title}</span>{n.body && <span className="block text-xs text-muted-foreground">{n.body}</span>}<span className="mt-0.5 block text-[11px] text-muted-foreground">{when}</span></span>
      {!n.is_read && <span aria-label="Unread" className="bg-gradient-brand mt-2 h-2.5 w-2.5 shrink-0 rounded-full" />}
    </>
  );
  const cls = "flex items-start gap-3 rounded-2xl p-3 hover:bg-muted active:scale-[0.99]";
  if ((n.category === "reel_like" || n.category === "reel_comment") && reel) return <Link to="/reels" search={{ reel }} className={cls}>{body}</Link>;
  if (n.category === "message" && username) return <Link to="/messages" search={{ to: username }} className={cls}>{body}</Link>;
  if (n.category === "secret") return <Link to="/secrets" search={{ tab: "inbox" }} className={cls}>{body}</Link>;
  if (username) return <Link to="/profile" search={{ u: username }} className={cls}>{body}</Link>;
  return <div className={cls}>{body}</div>;
}
