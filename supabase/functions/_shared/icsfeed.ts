// Read-only calendar from a private iCal (.ics) link. The main use is Google
// Calendar's "Secret address in iCal format"; Outlook.com, iCloud public
// calendars and Proton publish the same kind of link.
//
// Unlike CalDAV, a feed is not filtered or expanded by the server: we download
// the whole calendar and work out which events fall on the requested day,
// including repeating events (RRULE), cancelled or deleted instances (EXDATE),
// and individually moved instances (RECURRENCE-ID).
// rrule ships as CommonJS for Node; under Deno its exports sit on the default object.
import rrulePkg from "npm:rrule@2.8.1";
import type { RRuleSet } from "npm:rrule@2.8.1";
const { rrulestr } = rrulePkg as unknown as typeof import("npm:rrule@2.8.1");
import {
  getProperty, getPropertyAll, instantToWallClock, parseICalDate, splitVEvents,
  unfoldICal, wallClockToInstant, type WallClock,
} from "./ical.ts";
import type { CalEvent } from "./caldav.ts";
import { assertPublicHost } from "./caldav.ts";

const MAX_BYTES = 10 * 1024 * 1024;
/** Hard ceiling per series, so a malformed or unbounded rule can't stall the function. */
const MAX_OCCURRENCES = 500;

/** https:// or webcal:// (rewritten to https), public hosts only. Keeps the exact path. */
export function validateFeedUrl(raw: string): string {
  let s = raw.trim();
  if (/^webcals?:\/\//i.test(s)) s = s.replace(/^webcals?:\/\//i, "https://");
  let u: URL;
  try { u = new URL(s); } catch { throw new Error("That calendar link isn't a valid web address."); }
  if (u.protocol !== "https:") throw new Error("The calendar link must start with https://");
  assertPublicHost(u);
  return u.toString();
}

/** Download the feed, re-checking the host on every redirect (SSRF guard). */
export async function fetchFeed(url: string): Promise<string> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await fetch(current, { redirect: "manual", headers: { Accept: "text/calendar, */*" }, signal: AbortSignal.timeout(20000) });
    } catch (e) {
      throw new Error(`Couldn't reach the calendar (${(e as Error).message}).`);
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      current = validateFeedUrl(new URL(res.headers.get("location")!, current).toString());
      continue;
    }
    if (res.status === 404 || res.status === 403 || res.status === 401) {
      await res.body?.cancel();
      throw new Error("The calendar link didn't work. It may have been reset or mistyped. Copy the secret address again.");
    }
    if (!res.ok) { await res.body?.cancel(); throw new Error(`The calendar answered with HTTP ${res.status}.`); }
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_BYTES) { await res.body?.cancel(); throw new Error("That calendar is too large to read (over 10 MB)."); }
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error("That calendar is too large to read (over 10 MB).");
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("That link isn't an iCal calendar. In Google Calendar, use the \"Secret address in iCal format\".");
    return text;
  }
  throw new Error("The calendar link redirected too many times.");
}

export async function testFeed(url: string): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  try {
    const text = await fetchFeed(url);
    const name = unfoldICal(text).match(/^X-WR-CALNAME:(.*)$/im)?.[1]?.trim() || "Calendar";
    return { ok: true, name };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

const naive = (w: WallClock) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${w.y}${p(w.mo)}${p(w.d)}T${p(w.h)}${p(w.mi)}${p(w.s)}Z`;
};

/**
 * Occurrence start instants of a series that fall in [from, to].
 * The rule is expanded on the wall clock of the series' own zone and converted
 * per occurrence, so a 9am weekly meeting stays at 9am across DST changes.
 */
export function expandSeries(startWall: WallClock, tz: string, rrule: string, from: Date, to: Date, allDay: boolean): Date[] {
  // rrule runs on naive wall-clock-as-UTC. A UNTIL given in UTC (…Z) must be
  // moved onto the same wall clock or the last occurrence can be dropped.
  const rule = rrule.trim().replace(/UNTIL=(\d{8}T\d{6})Z/i, (_m, v: string) => {
    const t = Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(9, 11), +v.slice(11, 13), +v.slice(13, 15));
    return "UNTIL=" + naive(instantToWallClock(t, tz));
  });
  const start = allDay ? { ...startWall, h: 0, mi: 0, s: 0 } : startWall;
  const pad = 2 * 86400000;
  let count = 0;
  const set = rrulestr(`DTSTART:${naive(start)}\nRRULE:${rule}`, { forceset: true }) as RRuleSet;
  const raw = set.between(new Date(from.getTime() - pad), new Date(to.getTime() + pad), true, () => ++count <= MAX_OCCURRENCES);
  const out: Date[] = [];
  for (const o of raw) {
    const w: WallClock = { y: o.getUTCFullYear(), mo: o.getUTCMonth() + 1, d: o.getUTCDate(), h: o.getUTCHours(), mi: o.getUTCMinutes(), s: o.getUTCSeconds() };
    const inst = wallClockToInstant(w, tz);
    if (inst >= from && inst <= to) out.push(inst);
  }
  return out;
}

interface Parsed {
  uid: string; title: string; location?: string; allDay: boolean;
  start: Date; durMs: number; tz: string; wall: WallClock;
  rrule: string | null; exdates: Set<number>; recurrenceId: number | null; cancelled: boolean;
}

function parseDuration(v: string): number | null {
  const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!m) return null;
  const ms = (((+(m[2] || 0) * 7 + +(m[3] || 0)) * 24 + +(m[4] || 0)) * 60 + +(m[5] || 0)) * 60000 + +(m[6] || 0) * 1000;
  return m[1] === "-" ? -ms : ms;
}

/** Only the event's own properties: drop VALARM etc. so their SUMMARY/DESCRIPTION can't leak in. */
const ownProps = (block: string) => block.replace(/BEGIN:VALARM[\s\S]*?END:VALARM/gi, "");

function parseEvent(raw: string, defaultTz: string): Parsed | null {
  const b = ownProps(raw);
  const st = getProperty(b, "DTSTART");
  if (!st) return null;
  const sd = parseICalDate(st.value, st.params, defaultTz);
  if (!sd.iso || !sd.wall) return null;
  const start = new Date(sd.iso);
  let durMs: number | null = null;
  const en = getProperty(b, "DTEND");
  if (en) {
    const ed = parseICalDate(en.value, en.params, defaultTz);
    if (ed.iso) durMs = new Date(ed.iso).getTime() - start.getTime();
  }
  if (durMs === null) {
    const du = getProperty(b, "DURATION");
    durMs = du ? parseDuration(du.value) : null;
  }
  if (durMs === null || durMs < 0) durMs = sd.allDay ? 86400000 : 0;

  const exdates = new Set<number>();
  for (const ex of getPropertyAll(b, "EXDATE")) {
    for (const v of ex.value.split(",")) {
      const d = parseICalDate(v.trim(), ex.params, sd.tz);
      if (d.iso) exdates.add(new Date(d.iso).getTime());
    }
  }
  const rid = getProperty(b, "RECURRENCE-ID");
  const ridD = rid ? parseICalDate(rid.value, rid.params, sd.tz) : null;
  return {
    uid: getProperty(b, "UID")?.value || crypto.randomUUID(),
    title: getProperty(b, "SUMMARY")?.value || "(untitled)",
    location: getProperty(b, "LOCATION")?.value || undefined,
    allDay: sd.allDay,
    start, durMs, tz: sd.tz, wall: sd.wall,
    rrule: getProperty(b, "RRULE")?.value || null,
    exdates,
    recurrenceId: ridD?.iso ? new Date(ridD.iso).getTime() : null,
    cancelled: /^CANCELLED$/i.test(getProperty(b, "STATUS")?.value || ""),
  };
}

/** Events from an iCal document that overlap [startIso, endIso). */
export function eventsFromIcs(ics: string, startIso: string, endIso: string, tz: string): CalEvent[] {
  const from = new Date(startIso), to = new Date(endIso);
  const events = splitVEvents(ics).map((b) => parseEvent(b, tz)).filter((e): e is Parsed => !!e);

  // Moved or cancelled single instances replace the series occurrence they name.
  const overridden = new Set<string>();
  for (const e of events) if (e.recurrenceId !== null) overridden.add(`${e.uid}|${e.recurrenceId}`);

  const out: CalEvent[] = [];
  const push = (e: Parsed, s: Date) => {
    const end = new Date(s.getTime() + e.durMs);
    const overlaps = e.durMs === 0 ? s >= from && s < to : s < to && end > from;
    if (!overlaps) return;
    out.push({ uid: e.uid, title: e.title, start: s.toISOString(), end: end.toISOString(), allDay: e.allDay, location: e.location, kind: "event" });
  };

  for (const e of events) {
    if (e.cancelled) continue;
    if (e.recurrenceId !== null || !e.rrule) { push(e, e.start); continue; }
    let starts: Date[];
    try {
      // Widen by the duration so an occurrence that started yesterday and runs into today counts.
      starts = expandSeries(e.wall, e.tz, e.rrule, new Date(from.getTime() - e.durMs), to, e.allDay);
    } catch {
      starts = [e.start]; // unparseable rule: show the series start rather than nothing
    }
    for (const s of starts) {
      const t = s.getTime();
      if (e.exdates.has(t) || overridden.has(`${e.uid}|${t}`)) continue;
      push(e, s);
    }
  }
  return out.sort((a, b) => (a.start || "").localeCompare(b.start || ""));
}

export async function fetchFeedEvents(url: string, startIso: string, endIso: string, tz: string): Promise<CalEvent[]> {
  return eventsFromIcs(await fetchFeed(url), startIso, endIso, tz);
}
