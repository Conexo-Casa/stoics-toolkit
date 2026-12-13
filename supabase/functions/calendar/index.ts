// calendar — connect a CalDAV calendar and read/write it.
// actions: status | save {url, username, password} | remove | events {date} | add {title, description, start, end}
// The password is encrypted at rest and never returned to the client.
import { cors, fail, json, localDate, requireUser, serviceClient } from "../_shared/common.ts";
import { encrypt, decrypt } from "../_shared/crypto.ts";
import { addEvent, fetchEvents, testCalendar, validateCalendarUrl } from "../_shared/caldav.ts";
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

  const load = async () => {
    const { data } = await svc.from("caldav_accounts").select("calendar_url, username, password_enc").eq("user_id", user.id).maybeSingle();
    if (!data) return null;
    return { url: data.calendar_url, username: data.username, password: await decrypt(data.password_enc) };
  };

  try {
    switch (b.action) {
      case "status": {
        const { data } = await svc.from("caldav_accounts").select("calendar_url, username, updated_at").eq("user_id", user.id).maybeSingle();
        return json({ connected: !!data, url: data?.calendar_url, username: data?.username, updated_at: data?.updated_at });
      }
      case "save": {
        if (!b.url || !b.username || !b.password) return fail(400, "Please fill in the calendar address, username and password.");
        let url: string;
        try { url = validateCalendarUrl(b.url); } catch (e) { return fail(400, (e as Error).message); }
        const creds = { url, username: b.username.trim(), password: b.password };
        const t = await testCalendar(creds);
        if (!t.ok) return fail(400, t.error);
        const { error } = await svc.from("caldav_accounts").upsert({
          user_id: user.id, calendar_url: creds.url, username: creds.username,
          password_enc: await encrypt(creds.password), updated_at: new Date().toISOString(),
        });
        if (error) return fail(500, "Couldn't save the calendar: " + error.message);
        return json({ connected: true, name: t.name, url: creds.url });
      }
      case "remove": {
        await svc.from("caldav_accounts").delete().eq("user_id", user.id);
        return json({ connected: false });
      }
      case "events": {
        const creds = await load();
        if (!creds) return json({ connected: false, events: [] });
        const { data: p } = await db.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
        const tz = p?.timezone || "UTC";
        const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : localDate(tz);
        const [y, mo, d] = date.split("-").map(Number);
        const start = wallClockToInstant({ y, mo, d, h: 0, mi: 0, s: 0 }, tz);
        const events = await fetchEvents(creds, start.toISOString(), new Date(start.getTime() + 86400000).toISOString(), tz);
        return json({ connected: true, events });
      }
      case "add": {
        const creds = await load();
        if (!creds) return fail(400, "Connect a calendar first (Settings → Calendar).");
        if (!b.title || !b.start || !b.end) return fail(400, "Missing title, start or end.");
        const s = new Date(b.start), e = new Date(b.end);
        if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return fail(400, "The start and end times don't make sense.");
        const href = await addEvent(creds, { title: b.title.slice(0, 200), description: (b.description || "").slice(0, 2000), startIso: s.toISOString(), endIso: e.toISOString() });
        return json({ ok: true, href });
      }
      default:
        return fail(400, "Unknown action.");
    }
  } catch (e) {
    return fail(502, (e as Error).message);
  }
});
