import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { applyReadThrough } from "@/lib/notification-read";
import { Bell } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type Note = { id: string; title: string; body: string | null; is_read: boolean; created_at: string; category?: string; actor_id?: string | null; payload?: unknown };
export const notificationsKey = (uid?: string) => ["notifications", uid] as const;
const readThroughKey = (uid: string) => ["notification-read-through", uid] as const;
const activityVisibleKey = (uid: string) => ["activity-visible", uid] as const;

export function clearNotifications(cache: QueryClient, uid: string) {
  const through = new Date().toISOString();
  cache.setQueryData(readThroughKey(uid), through);
  void cache.cancelQueries({ queryKey: notificationsKey(uid) });
  cache.setQueryData<Note[]>(notificationsKey(uid), prev => (prev ?? []).map(n => (n.is_read ? n : { ...n, is_read: true })));
  // Mark all unread notifications read in Cloud DB without client-clock skew filtering.
  void Promise.resolve(supabase.from("notifications").update({ is_read: true }).eq("user_id", uid).eq("is_read", false))
    .then(({ error }) => { if (error) toast.error("Activity read status couldn't sync. Open Activity again to retry."); })
    .catch(() => toast.error("Activity read status couldn't sync. Open Activity again to retry."));
}

export function useClearNotifications(uid: string | undefined, open = true) {
  const cache = useQueryClient();
  useEffect(() => {
    if (!open || !uid) return;
    cache.setQueryData<number>(activityVisibleKey(uid), count => (count ?? 0) + 1);
    clearNotifications(cache, uid);
    return () => { cache.setQueryData<number>(activityVisibleKey(uid), count => Math.max(0, (count ?? 1) - 1)); };
  }, [open, uid, cache]);
}

/** My notifications, kept fresh by one live subscription filtered to my own rows. */
export function useNotifications(uid?: string, live = false) {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: notificationsKey(uid), enabled: !!uid, staleTime: 60_000,
    queryFn: async (): Promise<Note[]> => {
      const { data, error } = await supabase.from("notifications").select("id,title,body,is_read,created_at,category,actor_id,payload").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return applyReadThrough(data ?? [], uid ? cache.getQueryData<string>(readThroughKey(uid)) : undefined, !!uid && (cache.getQueryData<number>(activityVisibleKey(uid)) ?? 0) > 0);
    },
  });
  useEffect(() => {
    if (!uid || !live) return;
    const ch = supabase.channel(`notifications-${uid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, payload => {
        const raw = payload.new as Note;
        const visible = (cache.getQueryData<number>(activityVisibleKey(uid)) ?? 0) > 0;
        const row = applyReadThrough([raw], cache.getQueryData<string>(readThroughKey(uid)), visible)[0];
        if (!row) return;
        cache.setQueryData<Note[]>(notificationsKey(uid), prev => (prev?.some(n => n.id === row.id) ? prev : [row, ...(prev ?? [])].slice(0, 30)));
        if (visible) clearNotifications(cache, uid);
        else toast(row.title, row.body ? { description: row.body } : undefined);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, payload => {
        const row = payload.new as Note;
        cache.setQueryData<Note[]>(notificationsKey(uid), prev => applyReadThrough((prev ?? []).map(n => n.id === row.id ? row : n), cache.getQueryData<string>(readThroughKey(uid)), (cache.getQueryData<number>(activityVisibleKey(uid)) ?? 0) > 0));
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [uid, live, cache]);
  return query;
}

/** One app-wide live subscription: new Vibers, messages, Reel likes/comments and Secret drops arrive instantly. */
export function LiveNotifications({ uid }: { uid?: string | undefined }) {
  useNotifications(uid, true);
  return null;
}

export function NotificationsSheet({ open, onClose, uid, onSignIn }: { open: boolean; onClose: () => void; uid?: string | undefined; onSignIn: () => void }) {
  const notes = useNotifications(uid);
  useClearNotifications(uid, open);
  return (
    <Sheet open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <SheetContent side="right" className="w-full max-w-sm">
        <SheetHeader className="text-left"><SheetTitle>Notifications</SheetTitle><SheetDescription>New activity shows up here instantly.</SheetDescription></SheetHeader>
        <div className="mt-4 space-y-2 overflow-y-auto">
          {!uid && <button onClick={onSignIn} className="bg-gradient-brand w-full rounded-full py-2.5 text-sm font-semibold text-primary-foreground">Sign in to see notifications</button>}
          {uid && notes.isLoading && <div className="h-14 animate-pulse rounded-xl bg-muted" />}
          {uid && notes.isError && <p className="text-sm text-destructive">Notifications couldn't load.</p>}
          {uid && notes.isSuccess && notes.data.length === 0 && <div className="flex flex-col items-center gap-2 py-10 text-muted-foreground"><Bell className="h-8 w-8" /><p className="text-sm">You're all caught up.</p></div>}
          {notes.data?.map(n => (
            <div key={n.id} className="rounded-xl border border-glass-border p-3">
              <p className="text-sm font-semibold">{n.title}</p>
              {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
              <p className="mt-1 text-[10px] text-muted-foreground">{new Date(n.created_at).toLocaleString()}</p>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
