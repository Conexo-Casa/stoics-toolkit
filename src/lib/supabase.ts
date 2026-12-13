import { createClient } from "@supabase/supabase-js";

// The publishable (anon) key is public by design: Row Level Security protects
// the data. Self-hosters override both values with VITE_SUPABASE_URL and
// VITE_SUPABASE_PUBLISHABLE_KEY at build time.
const URL = import.meta.env.VITE_SUPABASE_URL || "https://kanzvvnhilhzjkukrjij.supabase.co";
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

export const supabaseConfigured = !!KEY;

export const supabase = createClient(URL, KEY || "missing-key", {
  auth: { storage: localStorage, persistSession: true, autoRefreshToken: true },
});

/**
 * Invoke an edge function and surface the server's human-readable error.
 * functions.invoke resolves on non-2xx with the body in error.context.
 */
export async function callFn<T = unknown>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message || "Something went wrong.";
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try { const j = await ctx.clone().json(); if (j?.error) msg = j.error; } catch { /* keep default */ }
    }
    throw new Error(msg);
  }
  return data as T;
}
