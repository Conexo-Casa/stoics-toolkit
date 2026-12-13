/**
 * ical.ts — RFC 5545 date/time handling, shared by BOTH iCal parsers.
 *
 * Lives under supabase/functions/_shared because a Deno edge function can only
 * bundle what is inside its own tree, while Vite will happily reach in here
 * from src. One direction works, the other does not, so the file lives on the
 * restrictive side and `src/lib/ical.ts` re-exports it.
 *
 * ZERO dependencies, on purpose. Recurrence expansion needs the `rrule` package
 * and lives in src/lib/ical.ts; nothing in this file does, so the edge function
 * needs no import map and no npm: specifier to use it.
 *
 * The bugs this replaces
 * ─────────────────────
 * `caldavService.ts` matched `(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?`
 * and rebuilt the string WITHOUT the trailing Z. JavaScript reads a date-time
 * with no zone designator as LOCAL time, so every UTC stamp was shifted by the
 * viewer\'s offset — `20260910T140000Z` displayed as 2pm in Phoenix instead of
 * 7am. Seven hours, on an appointment calendar, for users who depend on it to
 * know when to be somewhere.
 *
 * `supabase/functions/sync-caldav/index.ts` did the reverse: it appended `Z`
 * unconditionally, so a floating or TZID-qualified local time was stored as
 * though it were UTC — the same seven hours, the other way. The two bugs had to
 * be fixed together: they were cancelling each other out on any event that made
 * the full round trip, so repairing either one alone would have MOVED events
 * that currently display correctly.
 *
 * Both also discarded the zone before parsing. Their shared `line()` helper
 * used a NON-capturing group for property parameters, so
 * `DTSTART;TZID=America/Phoenix:20260910T070000` handed the parser
 * `20260910T070000` with `America/Phoenix` already thrown away.
 *
 * The four RFC 5545 forms mean four different things:
 *
 *   DTSTART;VALUE=DATE:20260910                  a whole day, no time at all
 *   DTSTART:20260910T140000Z                     an instant, UTC
 *   DTSTART;TZID=America/Phoenix:20260910T070000 a wall time in a named zone
 *   DTSTART:20260910T070000                      "floating" — whatever local
 *                                                time the reader is in
 *
 * Floating is the awkward one. RFC 5545 says it means local time wherever the
 * calendar is read, which for this app means the client\'s configured timezone
 * rather than the device\'s — a caregiver in another state must see the client\'s
 * appointment at the client\'s clock time. Callers pass that as `defaultTz`.
 */


// ─── Property extraction ─────────────────────────────────────────────────────

/** Unfold RFC 5545 line continuations (CRLF or LF followed by space/tab). */
export const unfoldICal = (raw: string): string =>
  raw.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');

export interface ICalProperty {
  value: string;
  /** Parameters keyed upper-case, e.g. { TZID: 'America/Phoenix', VALUE: 'DATE' }. */
  params: Record<string, string>;
}

/**
 * Read one property from a VEVENT block, keeping its parameters.
 *
 * The name is matched to a full property name, so asking for `UID` cannot match
 * `RECURRENCE-ID` and asking for `DTSTART` cannot match `DTSTAMP`.
 */
export function getProperty(block: string, name: string): ICalProperty | null {
  const re = new RegExp(`^${name}((?:;[^:\r\n]*)?):(.*)$`, 'im');
  const m = block.match(re);
  if (!m) return null;

  const params: Record<string, string> = {};
  for (const part of (m[1] || '').split(';')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    // Quoted parameter values are legal: TZID="America/New York".
    params[part.slice(0, eq).trim().toUpperCase()] =
      part.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
  }

  return {
    value: m[2].trim().replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';'),
    params,
  };
}

/** All values of a property that may repeat (EXDATE, RDATE). */
export function getPropertyAll(block: string, name: string): ICalProperty[] {
  const re = new RegExp(`^${name}((?:;[^:\r\n]*)?):(.*)$`, 'gim');
  const out: ICalProperty[] = [];
  for (const m of block.matchAll(re)) {
    const params: Record<string, string> = {};
    for (const part of (m[1] || '').split(';')) {
      if (!part) continue;
      const eq = part.indexOf('=');
      if (eq === -1) continue;
      params[part.slice(0, eq).trim().toUpperCase()] =
        part.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
    }
    out.push({ value: m[2].trim(), params });
  }
  return out;
}

// ─── Timezone arithmetic ─────────────────────────────────────────────────────

/**
 * The offset of `tz` from UTC, in milliseconds, at a given instant.
 *
 * Uses Intl rather than a timezone library: formatting the instant in the
 * target zone and reading the result back as if it were UTC yields exactly the
 * offset. That keeps the IANA database the platform's problem, which is where
 * it belongs — a bundled zone table goes stale.
 */
export function zoneOffsetMs(utcMs: number, tz: string): number {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const p: Record<string, string> = {};
    for (const part of dtf.formatToParts(new Date(utcMs))) p[part.type] = part.value;
    // hour can format as "24" at midnight in some locales/engines.
    const asIfUtc = Date.UTC(
      Number(p.year), Number(p.month) - 1, Number(p.day),
      Number(p.hour) % 24, Number(p.minute), Number(p.second),
    );
    return asIfUtc - utcMs;
  } catch {
    // Unknown zone. Treat as UTC rather than guessing — and callers should have
    // validated. Returning 0 keeps the value stable instead of silently
    // shifting it by the server's offset.
    return 0;
  }
}

export interface WallClock {
  y: number; mo: number; d: number; h: number; mi: number; s: number;
}

/**
 * A wall-clock reading in a named zone → the instant it denotes.
 *
 * Two passes, because the offset depends on the instant we are trying to find.
 * The first guess treats the wall time as UTC and subtracts that moment's
 * offset; near a transition the resulting instant can fall on the other side,
 * so the offset is re-read and applied again.
 *
 * Ambiguous and skipped times still exist and cannot be resolved from the data
 * alone: 02:30 on a spring-forward morning never happens, and on a fall-back
 * morning happens twice. This resolves forward (the later offset), which is
 * what most calendar clients do. A recurring 9am appointment is never near a
 * 2am transition, so this is a correctness note rather than a live concern.
 */
export function wallClockToInstant(w: WallClock, tz: string): Date {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  const off1 = zoneOffsetMs(guess, tz);
  let ts = guess - off1;
  const off2 = zoneOffsetMs(ts, tz);
  if (off2 !== off1) ts = guess - off2;
  return new Date(ts);
}

/** An instant → its wall-clock reading in a named zone. */
export function instantToWallClock(utcMs: number, tz: string): WallClock {
  const shifted = utcMs + zoneOffsetMs(utcMs, tz);
  const d = new Date(shifted);
  return {
    y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(),
    h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(),
  };
}

// ─── Date parsing ────────────────────────────────────────────────────────────

export interface ICalDate {
  /** The instant, as an ISO-8601 UTC string. Null when unparseable. */
  iso: string | null;
  /** True for VALUE=DATE (a whole day, no time). */
  allDay: boolean;
  /**
   * The zone this value was expressed in: the TZID when given, 'UTC' for a Z
   * stamp, otherwise the caller's defaultTz. Recurrence expansion needs it.
   */
  tz: string;
  /** The wall-clock reading, which is what an RRULE actually recurs on. */
  wall: WallClock | null;
}

const DATE_ONLY = /^(\d{4})(\d{2})(\d{2})$/;
const DATE_TIME = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/;

/**
 * Parse any RFC 5545 DATE or DATE-TIME value.
 *
 * @param defaultTz zone for floating values and all-day dates — the client's
 *                  configured timezone, not the device's.
 */
export function parseICalDate(
  value: string,
  params: Record<string, string> = {},
  defaultTz = 'UTC',
): ICalDate {
  const raw = (value || '').trim();
  const empty: ICalDate = { iso: null, allDay: false, tz: defaultTz, wall: null };
  if (!raw) return empty;

  const dOnly = raw.match(DATE_ONLY);
  if (dOnly || params.VALUE === 'DATE') {
    const m = dOnly ?? raw.match(DATE_ONLY);
    if (!m) return empty;
    const wall: WallClock = { y: +m[1], mo: +m[2], d: +m[3], h: 0, mi: 0, s: 0 };
    // An all-day event is midnight in the zone the calendar belongs to. Storing
    // it as midnight UTC would land it on the previous day for anyone west of
    // Greenwich — which is how "your appointment is tomorrow" becomes wrong.
    const tz = params.TZID || defaultTz;
    return { iso: wallClockToInstant(wall, tz).toISOString(), allDay: true, tz, wall };
  }

  const dt = raw.match(DATE_TIME);
  if (!dt) return empty;

  const wall: WallClock = {
    y: +dt[1], mo: +dt[2], d: +dt[3], h: +dt[4], mi: +dt[5], s: +dt[6],
  };
  const isUtc = dt[7] === 'Z';
  // Precedence per RFC 5545: a Z designator wins, then TZID, then floating.
  const tz = isUtc ? 'UTC' : (params.TZID || defaultTz);
  const instant = isUtc
    ? new Date(Date.UTC(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s))
    : wallClockToInstant(wall, tz);

  return {
    iso: Number.isFinite(instant.getTime()) ? instant.toISOString() : null,
    allDay: false,
    tz,
    wall,
  };
}

// ─── Emitting ────────────────────────────────────────────────────────────────

/**
 * ISO instant → iCal UTC stamp (YYYYMMDDTHHMMSSZ).
 *
 * The character class is a NEGATED digit/T match rather than the more obvious
 * "dash colon dot" set, and that is not a style preference.
 *
 * Tailwind's JIT scans every file matching its content globs looking for class
 * names, and it cannot tell a regex character class from an arbitrary-property
 * utility. A bracket expression whose first character is a valid CSS property
 * start and which contains a colon parses as property/value, and Tailwind
 * emits a rule for it — producing invalid CSS. esbuild's minifier passed that
 * through silently; lightningcss, which Vite 8 uses instead, rejects it and
 * fails the whole build with "Unexpected token Semicolon" pointing at
 * generated CSS with no obvious source file.
 *
 * This file currently sits outside those globs (`./src/**`), so it is not at
 * risk today — but src/lib/ical.ts re-exports it and IS scanned, and the glob
 * list is one edit away from including supabase/. Rule of thumb: in any file
 * Tailwind might scan, avoid a bracket expression that both starts with a
 * letter or dash and contains a colon. Negated classes are safe, because a
 * leading caret is not a valid property name.
 */
export const toICalStamp = (iso: string): string =>
  new Date(iso).toISOString().replace(/[^\dT]/g, '').slice(0, 15) + 'Z';

/** ISO instant → iCal DATE (YYYYMMDD) in a given zone. */
export function toICalDate(iso: string, tz = 'UTC'): string {
  const w = instantToWallClock(new Date(iso).getTime(), tz);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${w.y}${p(w.mo)}${p(w.d)}`;
}

/**
 * Split a VCALENDAR body into its VEVENT blocks.
 *
 * Both parsers open-coded this same regex. Kept here so "what counts as an
 * event" has one answer.
 */
export function splitVEvents(raw: string): string[] {
  return unfoldICal(raw).match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/gi) ?? [];
}
