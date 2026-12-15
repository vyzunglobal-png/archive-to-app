import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Shared tap, hold and context-menu behavior for message bodies and attachments. */
export function MessageActionTrigger({ onActions, children, className }: { onActions: () => void; children: ReactNode; className?: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  function cancel() { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; }
  useEffect(() => cancel, []);
  return <Button variant="ghost" aria-label="Message options" className={cn("vz-no-select h-auto whitespace-normal text-left", className)}
    onTouchStart={() => { cancel(); held.current = false; timer.current = setTimeout(() => { held.current = true; navigator.vibrate?.(40); onActions(); }, 500); }}
    onTouchEnd={cancel} onTouchMove={cancel} onTouchCancel={cancel}
    onContextMenu={event => { event.preventDefault(); cancel(); held.current = true; navigator.vibrate?.(40); onActions(); }}
    onClick={() => { cancel(); if (held.current) { held.current = false; return; } onActions(); }}>
    {children}
  </Button>;
}