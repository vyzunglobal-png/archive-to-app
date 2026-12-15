import { Link, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Ghost, ScanFace, User, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/vyzun-store";
import { useVyzunSession } from "@/hooks/use-vyzun-session";
import { prefetchProfile, prefetchReelFeed } from "@/lib/prefetch";

/** Exactly FOUR primary tabs. Never add a fifth. */
const TABS = [
  { to: "/", label: "nav.scan", icon: ScanFace },
  { to: "/secrets", label: "nav.secrets", icon: Ghost },
  { to: "/reels", label: "nav.reels", icon: Video },
  { to: "/profile", label: "nav.profile", icon: User },
] as const;

export function BottomNav() {
  const t = useT();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const queryClient = useQueryClient();
  const { session, profile } = useVyzunSession();

  function onTabPointerDown(to: string) {
    if (to === "/reels") prefetchReelFeed(queryClient, "For You", session?.user.id);
    else if (to === "/profile" && profile?.username) prefetchProfile(queryClient, profile.username);
  }

  return (
    <nav aria-label="Primary" className="nav-glass fixed inset-x-0 bottom-0 z-40 rounded-none pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-lg">
        {TABS.map(({ to, label, icon: Icon }) => {
          const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
          return (
            <li key={to} className="flex-1">
              <Link
                to={to}
                aria-label={t(label)}
                aria-current={active ? "page" : undefined}
                onPointerDown={() => onTabPointerDown(to)}
                className={cn(
                  "flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[12px] tap active:tap-active",
                  active ? "text-foreground" : "text-foreground/85",
                )}
              >
                <span className={cn("flex h-10 w-14 items-center justify-center rounded-2xl transition-shadow", active && "nav-active-tile")}>
                  <Icon className={cn("h-6 w-6", active && "drop-shadow-[0_0_6px_var(--color-magenta)]")} strokeWidth={2.2} />
                </span>
                <span className="font-bold uppercase tracking-wide">{t(label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
