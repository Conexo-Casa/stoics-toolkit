// Shared helpers for Stoic's Toolkit edge functions. Dependency-light on purpose.
import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Human-readable error with a real status (the client shows `error`). */
export const fail = (status: number, error: string) => json({ error }, status);

export function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

/**
 * Identity ALWAYS comes from the caller's JWT, never from the body.
 * Returns the user plus a client that acts as them (RLS applies).
 */
export async function requireUser(req: Request): Promise<{ user: User; db: SupabaseClient } | Response> {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return fail(401, "Please sign in.");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await db.auth.getUser(auth.slice(7));
  if (error || !data?.user) return fail(401, "Your session has expired. Please sign in again.");
  return { user: data.user, db };
}

const secretCache = new Map<string, string | null>();
/**
 * Config secret: Edge Function env var first, then Supabase Vault ("stoic_<NAME>")
 * via the service-role-only public.app_secret(). Cached per isolate.
 */
export async function secret(name: string): Promise<string | undefined> {
  const env = Deno.env.get(name);
  if (env) return env;
  if (!secretCache.has(name)) {
    const { data, error } = await serviceClient().rpc("app_secret", { p_name: name });
    if (error) console.error("app_secret", name, error.message);
    secretCache.set(name, (data as string | null) ?? null);
  }
  return secretCache.get(name) ?? undefined;
}

/** True when the request carries the scheduler's shared secret. Fails closed. */
export async function isCron(req: Request): Promise<boolean> {
  const got = req.headers.get("x-cron-secret");
  if (!got) return false;
  const s = await secret("CRON_SECRET");
  return !!s && got === s;
}

/** Per-user daily AI budget; protects the free public deployment from abuse. */
export async function withinBudget(userId: string): Promise<boolean> {
  const limit = Number((await secret("AI_DAILY_LIMIT")) || "60");
  const { data, error } = await serviceClient().rpc("bump_ai_usage", { p_user: userId, p_limit: limit });
  if (error) { console.error("bump_ai_usage", error.message); return true; }
  return data === true;
}

/** Today's date (YYYY-MM-DD) in an IANA zone. */
export function localDate(tz: string, at = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  } catch {
    return at.toISOString().slice(0, 10);
  }
}

/** Minutes since local midnight in an IANA zone. */
export function localMinutes(tz: string, at = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    const m = Number(parts.find((p) => p.type === "minute")?.value);
    return h * 60 + m;
  } catch {
    return at.getUTCHours() * 60 + at.getUTCMinutes();
  }
}
