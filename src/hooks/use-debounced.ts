import { useEffect, useState } from "react";

/** Returns `value` after it has stopped changing for `ms` milliseconds. */
export function useDebounced<T>(value: T, ms = 200): T {
  const [out, setOut] = useState(value);
  useEffect(() => { const t = window.setTimeout(() => setOut(value), ms); return () => window.clearTimeout(t); }, [value, ms]);
  return out;
}
