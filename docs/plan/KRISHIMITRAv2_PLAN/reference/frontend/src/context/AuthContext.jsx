import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getMe } from "../api";
import { supabase } from "../lib/supabaseClient";

const AuthContext = createContext(null);

// session: Supabase session or null. profile: the row from GET /api/me (has .role) or null.
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const refreshProfile = useCallback(async () => {
    try {
      const data = await getMe();
      setProfile(data.user);
    } catch (err) {
      console.error("Could not load profile:", err.message);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session ?? null);
      if (!data?.session) setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setProfile(null); setLoading(false); }
    });
    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    refreshProfile().finally(() => setLoading(false));
  }, [userId, refreshProfile]);

  const signOut = useCallback(async () => {
    localStorage.removeItem("krishimitra_selected_farm");
    if ("caches" in window) {                      // remove API responses cached by the service worker
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    await supabase.auth.signOut();
    queryClient.clear();                           // forget the previous user's data
  }, [queryClient]);

  const value = { session, profile, role: profile?.role || "farmer", loading, refreshProfile, signOut };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
