// daily-plan — Stoic's Assistant.
// Builds today's plan from the user's checklist (their memory), today's CalDAV
// events, yesterday's progress and current science/nature news. Each task is scored
// for relevance and importance, sorted by what's in the user's control, and
// given a Stoic approach plus a topic to reflect on.
//
// Two callers:
//   * the app (user JWT): {date?, regenerate?}
//   * the scheduler (x-cron-secret): sends the morning reminder push to every
//     user whose local reminder time has arrived, generating the plan first.
import { cors, fail, isCron, json, localDate, localMinutes, requireUser, secret, serviceClient, withinBudget } from "../_shared/common.ts";
import { chat, parseJsonObject } from "../_shared/llm.ts";
import type { CalEvent } from "../_shared/caldav.ts";
import { calendarEvents, loadCalendar } from "../_shared/calendar.ts";
import { quoteForDate } from "../_shared/quotes.ts";
import { wallClockToInstant } from "../_shared/ical.ts";
import { sendPush } from "../_shared/push.ts";
import { recentItems } from "../_shared/feeds.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

interface PlanTask {
  id: string;
  title: string;
  source: "calendar" | "checklist" | "suggested";
  time: string | null;
  relevance: number;
  importance: number;
  control: "in_control" | "influence" | "not_in_control";
  virtue: string;
  approach: string;
  topic: string;
  checklist_ids?: string[];
  event_uid?: string;
}
export interface Plan {
  date: string;
  greeting: string;
  focus_virtue: string;
  morning_intention: string;
  tasks: PlanTask[];
  perspective: { title: string; text: string; sources: { title: string; url: string }[] };
  evening_questions: string[];
  quote: { text: string; ref: string };
  /** writable: false for read-only iCal links (Google); absent on plans made before 0.9.1 (CalDAV only). */
  calendar: { connected: boolean; writable?: boolean; error?: string; events: number };
  generated_at: string;
}

const SYSTEM = `You are the Stoic's Assistant in "Stoic's Toolkit", a free app based on the applied Stoicism of Marcus Aurelius, Epictetus and Seneca. Each morning you write the user's daily plan.

Inputs: the user's checklist (values, roles, goals, objectives, habits, and what they do and don't control), today's calendar events, and yesterday's progress.

Make a realistic plan with 4 to 8 tasks:
- Include every calendar event as a task (source "calendar", with time "HH:MM" in local time, or null if all-day).
- Add 1 to 3 tasks that advance their highest-priority goals, objectives or habits (source "checklist", and list the checklist_ids they serve).
- At most 1 "suggested" task, such as a short Stoic practice (evening review, view from above, premeditatio), chosen to fit the day.
- For each task, score relevance (1-5: how much it serves their stated values and goals) and importance (1-5: consequence if neglected). Be honest. A low-value meeting gets a low relevance score.
- control: in_control, influence, or not_in_control (for example, the outcome of an appointment).
- virtue: one of wisdom, justice, courage, temperance.
- approach: 1 to 2 sentences on HOW to carry it out rationally and in a Stoic way. Be practical and specific to the task, not a platitude.
- topic: one discussion topic or question to reflect on, or to raise with the people involved.
Then:
- evening_questions: 3 short questions for the evening review, tied to today's tasks.
- greeting: one warm sentence. morning_intention: one sentence beginning "Today I will".

Return ONLY a JSON object with exactly these keys:
{"greeting":"","focus_virtue":"","morning_intention":"","tasks":[{"title":"","source":"","time":null,"relevance":3,"importance":3,"control":"","virtue":"","approach":"","topic":"","checklist_ids":[],"event_uid":""}],"evening_questions":["","",""]}
Use ONLY the facts given in the inputs. Never invent events, people or circumstances in the user's life.
You are not a doctor, lawyer or financial adviser. Don't give such advice; suggest a professional instead.`;

const PERSPECTIVE = `You write the daily "view from above" note for a Stoic app. You are given a numbered list of real, recent science, nature and space headlines. Pick ONE that best widens perspective (the scale of the cosmos, deep time, the living world, human cooperation, impermanence). Avoid anything graphic, partisan or about markets.
Write 60-110 calm, accurate words. Use only what the headline and summary say; don't add facts. Link it to one Stoic idea (the view from above, impermanence, the dichotomy of control, cosmopolitanism, amor fati or memento mori). Don't address the reader's personal life.
Return ONLY JSON: {"pick": <number>, "title": "", "text": ""}`;

/** One shared note per day (no personal data), cached in daily_perspective. */
async function perspective(svc: SupabaseClient, date: string): Promise<Plan["perspective"]> {
  const { data: cached } = await svc.from("daily_perspective").select("perspective").eq("day", date).maybeSingle();
  if (cached) return cached.perspective as Plan["perspective"];
  const items = (await recentItems()).slice(0, 30);
  if (!items.length) return EMPTY_PERSPECTIVE;
  const list = items.map((it, i) => `${i + 1}. [${it.source}] ${it.title} — ${it.summary}`).join("\n");
  const r = await chat([
    { role: "system", content: PERSPECTIVE },
    { role: "user", content: `Date: ${date}\n\n${list}` },
  ], { maxTokens: 500, temperature: 0.6 });
  const raw = parseJsonObject<{ pick?: number; title?: string; text?: string }>(r.content);
  const it = items[(Number(raw?.pick) || 0) - 1];
  if (!raw?.text || !it) return EMPTY_PERSPECTIVE;
  const out: Plan["perspective"] = {
    title: String(raw.title || it.title).slice(0, 120),
    text: String(raw.text).slice(0, 900),
    sources: [{ title: `${it.source}: ${it.title}`.slice(0, 160), url: it.url }],
  };
  await svc.from("daily_perspective").upsert({ day: date, perspective: out }, { onConflict: "day" });
  return out;
}

function dayWindow(date: string, tz: string) {
  const [y, mo, d] = date.split("-").map(Number);
  const start = wallClockToInstant({ y, mo, d, h: 0, mi: 0, s: 0 }, tz);
  const next = new Date(Date.UTC(y, mo - 1, d + 1)); // next local midnight: 23 or 25 h away on DST days
  const end = wallClockToInstant({ y: next.getUTCFullYear(), mo: next.getUTCMonth() + 1, d: next.getUTCDate(), h: 0, mi: 0, s: 0 }, tz);
  return { start: start.toISOString(), end: end.toISOString() };
}

function hhmm(iso: string | null, tz: string) {
  if (!iso) return null;
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

const EMPTY_PERSPECTIVE: Plan["perspective"] = { title: "", text: "", sources: [] };

async function buildPlan(svc: SupabaseClient, userId: string, date: string, tz: string): Promise<Plan> {
  const [{ data: items }, { data: cal }, { data: prev }] = await Promise.all([
    svc.from("checklist_items").select("id, kind, title, detail, priority").eq("user_id", userId).eq("status", "active").order("priority", { ascending: false }).limit(80),
    loadCalendar(svc, userId).catch(() => null).then((c) => ({ data: c })),
    svc.from("daily_plans").select("plan_date, plan, done, evening_note").eq("user_id", userId).lt("plan_date", date).order("plan_date", { ascending: false }).limit(1).maybeSingle(),
  ]);

  // Shared, non-personal perspective note; runs in parallel with the plan.
  const perspectiveP = (await secret("PLAN_WEB")) === "0"
    ? Promise.resolve(EMPTY_PERSPECTIVE)
    : perspective(svc, date).catch((e) => { console.error("perspective", (e as Error).message); return EMPTY_PERSPECTIVE; });

  let events: CalEvent[] = [];
  const calendar: Plan["calendar"] = { connected: !!cal, writable: cal?.kind === "caldav", events: 0 };
  if (cal) {
    try {
      const w = dayWindow(date, tz);
      events = await calendarEvents(cal, w.start, w.end, tz);
      calendar.events = events.length;
    } catch (e) {
      calendar.error = (e as Error).message;
    }
  }

  const checklist = (items ?? []).map((i) => `${i.id} | ${i.kind} | p${i.priority} | ${i.title}${i.detail ? " — " + i.detail : ""}`).join("\n") || "(empty: the user hasn't built their checklist yet; plan a gentle day and include a task to start the Stoic's Checklist)";
  const evs = events.map((e) => `${e.uid} | ${e.allDay ? "all-day" : hhmm(e.start, tz) + "–" + hhmm(e.end, tz)} | ${e.title}${e.location ? " @ " + e.location : ""}`).join("\n") || "(no events)";
  let yesterday = "(none)";
  if (prev?.plan) {
    const p = prev.plan as Plan;
    const done = new Set((prev.done as string[]) ?? []);
    yesterday = `${prev.plan_date}: ` + (p.tasks || []).map((t) => `${done.has(t.id) ? "[done]" : "[not done]"} ${t.title}`).join("; ") +
      (prev.evening_note ? `\nEvening note: ${prev.evening_note}` : "");
  }
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(new Date(dayWindow(date, tz).start));

  const r = await chat([
    { role: "system", content: SYSTEM },
    { role: "user", content: `Today is ${weekday} (${date}), timezone ${tz}.\n\nCHECKLIST (id | kind | priority | title — detail):\n${checklist}\n\nCALENDAR (uid | time | title):\n${evs}\n\nYESTERDAY:\n${yesterday}` },
  ], { maxTokens: 2400, temperature: 0.5 });

  const raw = parseJsonObject<Partial<Plan>>(r.content);
  if (!raw || !Array.isArray(raw.tasks)) throw new Error("The assistant returned an unreadable plan. Please try again.");

  const clamp = (n: unknown) => Math.min(5, Math.max(1, Math.round(Number(n) || 3)));
  const controls = ["in_control", "influence", "not_in_control"];
  let suggested = 0;
  const tasks: PlanTask[] = raw.tasks.filter((t) => t.source !== "suggested" || ++suggested <= 2).slice(0, 10).map((t, i) => ({
    id: `t${i + 1}`,
    title: String(t.title || "Task").slice(0, 160),
    source: (["calendar", "checklist", "suggested"].includes(String(t.source)) ? t.source : "suggested") as PlanTask["source"],
    time: t.time && /^\d{1,2}:\d{2}$/.test(String(t.time)) ? String(t.time) : null,
    relevance: clamp(t.relevance),
    importance: clamp(t.importance),
    control: (controls.includes(String(t.control)) ? t.control : "in_control") as PlanTask["control"],
    virtue: String(t.virtue || "wisdom").toLowerCase(),
    approach: String(t.approach || "").slice(0, 600),
    topic: String(t.topic || "").slice(0, 300),
    checklist_ids: Array.isArray(t.checklist_ids) ? t.checklist_ids.map(String).slice(0, 5) : [],
    event_uid: t.event_uid ? String(t.event_uid) : undefined,
  }));
  // Timed items in order first, then the rest by weight.
  tasks.sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1; if (b.time) return 1;
    return b.importance * b.relevance - a.importance * a.relevance;
  });

  const q = quoteForDate(date);
  return {
    date,
    greeting: String(raw.greeting || "Good morning."),
    focus_virtue: String(raw.focus_virtue || "wisdom").toLowerCase(),
    morning_intention: String(raw.morning_intention || ""),
    tasks,
    perspective: await perspectiveP,
    evening_questions: (raw.evening_questions || []).map(String).slice(0, 4),
    quote: { text: q.text, ref: q.ref },
    calendar,
    generated_at: new Date().toISOString(),
  };
}

async function runCron(): Promise<Response> {
  const svc = serviceClient();
  const { data: profiles, error } = await svc.from("profiles")
    .select("id, timezone, reminder_time, last_reminder_date").eq("reminders_enabled", true).limit(1000);
  if (error) return fail(500, error.message);
  const due = (profiles ?? []).filter((p) => {
    const today = localDate(p.timezone);
    if (p.last_reminder_date === today) return false;
    const [h, m] = String(p.reminder_time).split(":").map(Number);
    const now = localMinutes(p.timezone);
    return now >= h * 60 + m && now < h * 60 + m + 180; // 3-hour catch-up window
  }).slice(0, 20);

  const results: Array<{ user: string; status: string }> = [];
  for (const p of due) {
    const today = localDate(p.timezone);
    // Claim first so overlapping runs never double-send.
    const { data: claimed } = await svc.from("profiles").update({ last_reminder_date: today })
      .eq("id", p.id).or(`last_reminder_date.is.null,last_reminder_date.neq.${today}`).select("id");
    if (!claimed?.length) continue;
    try {
      let { data: row } = await svc.from("daily_plans").select("plan").eq("user_id", p.id).eq("plan_date", today).maybeSingle();
      if (!row) {
        const plan = await buildPlan(svc, p.id, today, p.timezone);
        await svc.from("daily_plans").upsert({ user_id: p.id, plan_date: today, plan, updated_at: new Date().toISOString() }, { onConflict: "user_id,plan_date" });
        row = { plan };
      }
      const plan = row.plan as Plan;
      const first = plan.tasks.find((t) => t.control !== "not_in_control");
      const body = `${plan.tasks.length} tasks · focus: ${plan.focus_virtue}. ${first ? "First: " + first.title + ". " : ""}"${plan.quote.text.slice(0, 110)}${plan.quote.text.length > 110 ? "…" : ""}"`;
      const { data: subs } = await svc.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", p.id);
      let sent = 0;
      for (const s of subs ?? []) {
        const r = await sendPush(s, { title: "Your Stoic day is ready", body, url: "./", tag: `plan-${today}` });
        if (r === "gone") await svc.from("push_subscriptions").delete().eq("id", s.id);
        if (r === "ok") sent++;
      }
      results.push({ user: p.id.slice(0, 8), status: `plan ok, ${sent} push sent` });
    } catch (e) {
      results.push({ user: p.id.slice(0, 8), status: "error: " + (e as Error).message });
    }
  }
  return json({ checked: profiles?.length ?? 0, due: due.length, results });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "Use POST.");
  if (await isCron(req)) return runCron();

  const auth = await requireUser(req);
  if (auth instanceof Response) return auth;
  const { user, db } = auth;
  let body: { date?: string; regenerate?: boolean } = {};
  try { body = await req.json(); } catch { /* empty */ }

  const { data: profile } = await db.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
  const tz = profile?.timezone || "UTC";
  const date = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : localDate(tz);

  if (!body.regenerate) {
    const { data: existing } = await db.from("daily_plans").select("plan, done, evening_note").eq("plan_date", date).maybeSingle();
    if (existing) return json(existing);
  }
  if (!(await withinBudget(user.id))) return fail(429, "You've reached today's limit for the AI assistant. It resets at midnight UTC.");

  const svc = serviceClient();
  try {
    const plan = await buildPlan(svc, user.id, date, tz);
    const { data, error } = await svc.from("daily_plans")
      .upsert({ user_id: user.id, plan_date: date, plan, updated_at: new Date().toISOString() }, { onConflict: "user_id,plan_date" })
      .select("plan, done, evening_note").single();
    if (error) return fail(500, "Couldn't save your plan: " + error.message);
    return json(data);
  } catch (e) {
    return fail(502, (e as Error).message);
  }
});
