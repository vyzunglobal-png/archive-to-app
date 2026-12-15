import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

/** Top-left back arrow: goes to the previous screen, or home when opened directly. */
export function BackButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  return (
    <button type="button" aria-label="Back" onClick={() => { if (window.history.length > 1) router.history.back(); else void router.navigate({ to: "/" }); }}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-glass-border tap active:tap-active ${className}`}>
      <ArrowLeft className="h-5 w-5" />
    </button>
  );
}
