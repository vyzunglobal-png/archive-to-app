import { MORNING_RITUAL_TEXT, useShiftCountdown } from "@/lib/use-aura-daily";
import { formatShiftCountdown } from "@/lib/aura-daily";
import { useT } from "@/lib/vyzun-store";

export function DailyAuraBanner({ streak, prompt, fresh, onOpen }: { streak: number; prompt: string; fresh: boolean; onOpen: () => void }) {
  const t = useT();
  const left = useShiftCountdown();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="aura-banner mb-4 flex w-full items-center gap-3 rounded-[1.4rem] px-4 py-1.5 text-left tap active:tap-active"
      aria-label={t("banner.title")}
    >
      <span aria-hidden className="aura-flame-icon text-2xl leading-none">🔥</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-display text-sm leading-tight font-bold">
          {t("banner.title")}
          {fresh && <span className="h-2 w-2 rounded-full bg-magenta shadow-[0_0_8px_var(--color-magenta)]" aria-label="New today" />}
        </span>
        <span className="block truncate text-xs leading-tight text-muted-foreground">
          {fresh ? MORNING_RITUAL_TEXT : `🔥 ${streak} · ${prompt}`}
        </span>
        {left !== null && <span className="block text-[11px] leading-tight font-semibold text-cyan" aria-live="off">⏳ Next Aura Shift in {formatShiftCountdown(left)}</span>}
      </span>
      <span className="aura-banner-open shrink-0 rounded-full px-4 py-1 text-sm font-bold">{t("banner.open")}</span>
    </button>
  );
}
