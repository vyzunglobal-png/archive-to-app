import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type HintKind = "secret" | "post";
export type HintData = {
  major?: string | null; zodiac?: string | null;
  mutual_count?: number; mutual_names?: string[] | null; instagram?: string | null;
  zone?: string | null; avatar_url?: string | null;
};
export type HintState = { available: boolean; tiers: number[]; data: HintData };

export const REWARD_SECONDS = 15;
export const hintKey = (kind: HintKind, id: string) => ["hints", kind, id] as const;

/** Only the server decides which tiers are unlocked; sender identity never reaches the device. */
export function useHints(kind: HintKind, id: string, enabled: boolean) {
  return useQuery({
    queryKey: hintKey(kind, id), enabled, staleTime: 5 * 60_000,
    queryFn: async (): Promise<HintState> => {
      const { data, error } = await supabase.rpc("reveal_hints", { _kind: kind, _target: id });
      if (error) throw error;
      const raw = (data ?? {}) as Partial<HintState>;
      return { available: !!raw.available, tiers: raw.tiers ?? [], data: raw.data ?? {} };
    },
  });
}
