// calendar — connect a calendar and read/write it.
// actions:
//   status
//   save {kind:"caldav", url, username, password} | {kind:"ics", url}
//   remove
//   events {date}
//   add {title, description, start, end}      (CalDAV only; iCal links are read-only)
// Passwords and private iCal links are encrypted at rest and never returned to the client.
import { cors, fail, json, localDate, requireUser, serviceClient } from "../_shared/common.ts";
import { encrypt } from "../_shared/crypto.ts";
import { addEvent, testCalendar, validateCalendarUrl } from "../_shared/caldav.ts";
import { testFeed, validateFeedUrl } from "../_shared/icsfeed.ts";
import { calendarEvents, feedLabel, loadCalendar } from "../_shared/calendar.ts";
import { wallClockToInstant } from "../_shared/ical.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "Use POST.");
  const auth = await requireUser(req);
  if (auth instanceof Response) return auth;
  const { user, db } = auth;
  const svc = serviceClient();
  let b: Record<string, string> = {};
  try { b = await req.json(); } catch { /* empty */ }

  try {
    switch (b.action) {
      case "status": {
        const { data } = await svc.from("caldav_accounts").select("kind, calendar_url, username, updated_at").eq("user_id", user.id).maybeSingle();
        if (!data) return json({ connected: false });
        const kind = data.kind === "ics" ? "ics" : "caldav";
        return json({
          connected: true, kind, writable: kind === "caldav",
          url: data.calendar_url, username: kind === "caldav" ? data.username : undefined, updated_at: data.updated_at,
        });
      }
      case "save": {
        if (b.kind === "ics") {
          if (!b.url) return fail(400, "Paste your calendar's secret iCal address.");
          let url: string;
          try { url = validateFeedUrl(b.url); } catch (e) { return fail(400, (e as Error).message); }
          const t = await testFeed(url);
          if (!t.ok) return fail(400, t.error);
          const label = feedLabel(url);
          const { error } = await svc.from("caldav_accounts").upsert({
            user_id: user.id, kind: "ics", calendar_url: label, username: null,
            password_enc: await encrypt(url), updated_at: new Date().toISOString(),
          });
          if (error) return fail(500, "Couldn't save the calendar: " + error.message);
          return json({ connected: true, kind: "ics", name: t.name, url: label });
        }
        if (!b.url || !b.username || !b.password) return fail(400, "Please fill in the calendar address, username and password.");
        let url: string;
        try { url = validateCalendarUrl(b.url); } catch (e) { return fail(400, (e as Error).message); }
        const creds = { url, username: b.username.trim(), password: b.password };
        const t = await testCalendar(creds);
        if (!t.ok) return fail(400, t.error);
        const { error } = await svc.from("caldav_accounts").upsert({
          user_id: user.id, kind: "caldav", calendar_url: creds.url, username: creds.username,
          password_enc: await encrypt(creds.password), updated_at: new Date().toISOString(),
        });
        if (error) return fail(500, "Couldn't save the calendar: " + error.message);
        return json({ connected: true, kind: "caldav", name: t.name, url: creds.url });
      }
      case "remove": {
        await svc.from("caldav_accounts").delete().eq("user_id", user.id);
        return json({ connected: false });
      }
      case "events": {
        const cal = await loadCalendar(svc, user.id);
        if (!cal) return json({ connected: false, events: [] });
        const { data: p } = await db.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
        const tz = p?.timezone || "UTC";
        const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : localDate(tz);
        const [y, mo, d] = date.split("-").map(Number);
        const start = wallClockToInstant({ y, mo, d, h: 0, mi: 0, s: 0 }, tz);
        const next = new Date(Date.UTC(y, mo - 1, d + 1));
        const endOfDay = wallClockToInstant({ y: next.getUTCFullYear(), mo: next.getUTCMonth() + 1, d: next.getUTCDate(), h: 0, mi: 0, s: 0 }, tz);
        const events = await calendarEvents(cal, start.toISOString(), endOfDay.toISOString(), tz);
        return json({ connected: true, kind: cal.kind, events });
      }
      case "add": {
        const cal = await loadCalendar(svc, user.id);
        if (!cal) return fail(400, "Connect a calendar first (Settings → Calendar).");
        if (cal.kind !== "caldav") return fail(409, "This calendar is read-only. Use \"Open in Google Calendar\" instead.");
        if (!b.title || !b.start || !b.end) return fail(400, "Missing title, start or end.");
        const s = new Date(b.start), e = new Date(b.end);
        if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return fail(400, "The start and end times don't make sense.");
        const href = await addEvent(cal.creds, { title: b.title.slice(0, 200), description: (b.description || "").slice(0, 2000), startIso: s.toISOString(), endIso: e.toISOString() });
        return json({ ok: true, href });
      }
      default:
        return fail(400, "Unknown action.");
    }
  } catch (e) {
    return fail(502, (e as Error).message);
  }
});
