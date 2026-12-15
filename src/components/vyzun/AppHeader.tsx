import { Link } from "@tanstack/react-router";
import { Bell, Search } from "lucide-react";
import { Logo, Wordmark } from "./Logo";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { clearNotifications, useNotifications } from "./NotificationsSheet";
import { useQueryClient } from "@tanstack/react-query";

export function AppHeader() {
  const { session } = useVyzunSession();
  const notes = useNotifications(session?.user.id);
  const cache = useQueryClient();
  const unread = notes.data?.filter(n => !n.is_read).length ?? 0;
  return (
    <header className="app-chrome sticky top-0 z-30 flex items-center justify-between px-5 py-3">
      <div className="flex items-center gap-2.5">
        <Logo className="h-9 w-9" />
        <Wordmark className="text-xl" />
      </div>
      <div className="flex items-center gap-2">
        <Link to="/search" aria-label="Search VYZUN" className="glass-surface grid h-10 w-10 place-items-center rounded-full tap active:tap-active">
          <Search className="h-4.5 w-4.5" />
        </Link>
        <Link to="/notifications" onClick={() => { if (session) clearNotifications(cache, session.user.id); }} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} className="glass-surface relative grid h-10 w-10 place-items-center rounded-full tap active:tap-active">
          <Bell className="h-4.5 w-4.5" />
          {unread > 0 && <span className="bg-gradient-brand absolute -right-1 -top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[10px] font-bold text-primary-foreground">{unread > 9 ? "9+" : unread}</span>}
        </Link>
      </div>
    </header>
  );
}
