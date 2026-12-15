import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type VyzunProfile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string | null;
  is_verified: boolean;
  is_private: boolean;
  vibers_count: number;
  vibing_count: number;
  language: string;
  currency: string;
  country_code: string | null;
};

export const PROFILE_FIELDS = "id, username, display_name, bio, avatar_url, is_verified, is_private, vibers_count, vibing_count, language, currency, country_code";
export const myProfileKey = (userId?: string) => ["my-profile", userId] as const;

type SessionSnapshot = { session: Session | null; loading: boolean };
const EMPTY_SESSION: SessionSnapshot = { session: null, loading: true };
let snapshot: SessionSnapshot = EMPTY_SESSION;
const listeners = new Set<() => void>();
let subscribed = false;
function emit(session: Session | null) { snapshot = { session, loading: false }; listeners.forEach(l => l()); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!subscribed) {
    subscribed = true;
    // One session read and one auth subscription for the whole browser app.
    void supabase.auth.getSession().then(({ data }) => emit(data.session ?? null)).catch(() => emit(null));
    supabase.auth.onAuthStateChange((_event, session) => emit(session ?? null));
  }
  return () => { listeners.delete(listener); };
}

/** Shared browser session cache; server rendering never reads a visitor's cached session. */
export function useVyzunSession() {
  const { session, loading } = useSyncExternalStore(subscribe, () => snapshot, () => EMPTY_SESSION);
  const userId = session?.user.id;
  const profile = useQuery({
    queryKey: myProfileKey(userId),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_FIELDS).eq("id", userId ?? "").maybeSingle();
      if (error) throw error;
      return (data as VyzunProfile | null) ?? null;
    },
  });

  return { session, profile: userId ? (profile.data ?? null) : null, loading, isAuthenticated: !!session };
}
