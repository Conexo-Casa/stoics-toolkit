// Minimal CalDAV client: test a calendar collection, read a day's events
// (server-side recurrence expansion), and add an event. Works with Nextcloud,
// SOGo/mailcow, Fastmail, iCloud (app-specific password), Radicale, etc.
import { getProperty, parseICalDate, splitVEvents, toICalStamp, unfoldICal } from "./ical.ts";

export interface CalCreds { url: string; username: string; password: string }
export interface CalEvent { uid: string; title: string; start: string | null; end: string | null; allDay: boolean; location?: string; kind: "event" | "todo" }

/** No obviously internal hosts (SSRF guard). Shared with the iCal feed reader. */
export function assertPublicHost(u: URL): void {
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.startsWith("[")) {
    throw new Error("That calendar address points at a private network, which isn't allowed.");
  }
}

/** HTTPS only, public hosts only. */
export function validateCalendarUrl(raw: string): string {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new Error("That calendar address isn't a valid URL."); }
  if (u.protocol !== "https:") throw new Error("The calendar address must start with https://");
  assertPublicHost(u);
  if (!u.pathname.endsWith("/")) u.pathname += "/";
  return u.toString();
}

function headers(c: CalCreds, extra: Record<string, string> = {}) {
  return { Authorization: "Basic " + btoa(`${c.username}:${c.password}`), ...extra };
}

async function dav(c: CalCreds, method: string, url: string, body?: string, extra: Record<string, string> = {}) {
  const res = await fetch(url, {
    method,
    headers: headers(c, body ? { "Content-Type": "application/xml; charset=utf-8", ...extra } : extra),
    body,
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  return res;
}

export async function testCalendar(c: CalCreds): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const body = `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:displayname/><d:resourcetype/></d:prop></d:propfind>`;
  let res: Response;
  try { res = await dav(c, "PROPFIND", c.url, body, { Depth: "0" }); }
  catch (e) { return { ok: false, error: `Couldn't reach the calendar server (${(e as Error).message}).` }; }
  const text = await res.text();
  if (res.status === 401 || res.status === 403) return { ok: false, error: "The calendar server rejected the username or password." };
  if (res.status === 404) return { ok: false, error: "No calendar found at that address." };
  if (res.status !== 207) return { ok: false, error: `The calendar server answered with HTTP ${res.status}.` };
  if (!/calendar\s*\/>|<[a-z0-9]*:?calendar\b/i.test(text.split(/resourcetype/i)[1] || "")) {
    return { ok: false, error: "That address is a folder, not a calendar. Use the URL of one specific calendar." };
  }
  const name = text.match(/<[a-z0-9]*:?displayname>([^<]*)</i)?.[1] || "Calendar";
  return { ok: true, name };
}

export async function fetchEvents(c: CalCreds, startIso: string, endIso: string, tz: string): Promise<CalEvent[]> {
  const s = toICalStamp(startIso), e = toICalStamp(endIso);
  const body = `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><c:calendar-data><c:expand start="${s}" end="${e}"/></c:calendar-data></d:prop>
  <c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${s}" end="${e}"/></c:comp-filter></c:comp-filter></c:filter>
</c:calendar-query>`;
  const res = await dav(c, "REPORT", c.url, body, { Depth: "1" });
  if (res.status !== 207) throw new Error(`Calendar read failed (HTTP ${res.status}).`);
  const xml = await res.text();
  const decoded = xml.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#13;/g, "").replace(/&amp;/g, "&");
  const out: CalEvent[] = [];
  for (const block of splitVEvents(decoded)) {
    const st = getProperty(block, "DTSTART"), en = getProperty(block, "DTEND");
    const sd = st ? parseICalDate(st.value, st.params, tz) : null;
    const ed = en ? parseICalDate(en.value, en.params, tz) : null;
    out.push({
      uid: getProperty(block, "UID")?.value || crypto.randomUUID(),
      title: getProperty(block, "SUMMARY")?.value || "(untitled)",
      start: sd?.iso ?? null,
      end: ed?.iso ?? null,
      allDay: !!sd?.allDay,
      location: getProperty(block, "LOCATION")?.value || undefined,
      kind: "event",
    });
  }
  return out.sort((a, b) => (a.start || "").localeCompare(b.start || ""));
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Create a VEVENT. Returns the resource URL. */
export async function addEvent(c: CalCreds, ev: { title: string; description?: string; startIso: string; endIso: string }): Promise<string> {
  const uid = `${crypto.randomUUID()}@stoics-toolkit`;
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Conexo Casa//Stoic's Toolkit//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${toICalStamp(new Date().toISOString())}`,
    `DTSTART:${toICalStamp(ev.startIso)}`,
    `DTEND:${toICalStamp(ev.endIso)}`,
    `SUMMARY:${esc(ev.title)}`,
    ...(ev.description ? [`DESCRIPTION:${esc(ev.description)}`] : []),
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  const url = new URL(`${encodeURIComponent(uid)}.ics`, c.url).toString();
  const res = await fetch(url, {
    method: "PUT",
    headers: headers(c, { "Content-Type": "text/calendar; charset=utf-8", "If-None-Match": "*" }),
    body: ics,
    signal: AbortSignal.timeout(15000),
  });
  if (![200, 201, 204].includes(res.status)) throw new Error(`Couldn't add the event (HTTP ${res.status}).`);
  return url;
}

export { unfoldICal };
