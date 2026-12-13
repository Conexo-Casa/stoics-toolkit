import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

interface AuthCtx { user: User | null; session: Session | null; loading: boolean; signOut: () => Promise<void> }
const Ctx = createContext<AuthCtx>({ user: null, session: null, loading: true, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // First sign-in on a device: store the device's timezone so reminders and
  // "today" follow the user's clock.
  useEffect(() => {
    if (!session?.user) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    supabase.from("profiles").select("timezone").eq("id", session.user.id).maybeSingle().then(({ data }) => {
      if (data && data.timezone === "UTC" && tz && tz !== "UTC") {
        supabase.from("profiles").update({ timezone: tz, updated_at: new Date().toISOString() }).eq("id", session.user.id).then(() => {});
      }
    });
  }, [session?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Ctx.Provider value={{ user: session?.user ?? null, session, loading, signOut: async () => { await supabase.auth.signOut(); } }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
