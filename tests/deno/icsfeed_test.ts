// Read-only iCal feed (Google Calendar secret address): parsing and recurrence.
import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { eventsFromIcs, validateFeedUrl } from "../../supabase/functions/_shared/icsfeed.ts";

const cal = (...events: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "X-WR-CALNAME:Test", ...events, "END:VCALENDAR"].join("\r\n");
const ev = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");

// A day in Phoenix (UTC-7, no DST) and one in New York.
const PHX = "America/Phoenix", NY = "America/New_York";
const phxDay = (d: string) => ({ s: `${d}T07:00:00.000Z`, e: new Date(new Date(`${d}T07:00:00Z`).getTime() + 86400000).toISOString() });

Deno.test("single timed event, TZID", () => {
  const ics = cal(ev("UID:a", "SUMMARY:Dentist", "DTSTART;TZID=America/Phoenix:20261215T093000", "DTEND;TZID=America/Phoenix:20261215T103000", "LOCATION:Glendale"));
  const w = phxDay("2026-12-15");
  const out = eventsFromIcs(ics, w.s, w.e, PHX);
  assertEquals(out.length, 1);
  assertEquals(out[0].title, "Dentist");
  assertEquals(out[0].start, "2026-12-15T16:30:00.000Z");
  assertEquals(out[0].end, "2026-12-15T17:30:00.000Z");
  assertEquals(out[0].location, "Glendale");
  assertEquals(eventsFromIcs(ics, phxDay("2026-12-16").s, phxDay("2026-12-16").e, PHX).length, 0);
});

Deno.test("weekly series keeps its wall-clock time across a DST change", () => {
  // Every Tuesday 09:00 New York, started in summer (EDT, UTC-4).
  const ics = cal(ev("UID:w", "SUMMARY:Standup", "DTSTART;TZID=America/New_York:20260707T090000", "DTEND;TZID=America/New_York:20260707T091500", "RRULE:FREQ=WEEKLY;BYDAY=TU"));
  const day = (d: string) => ({ s: new Date(`${d}T05:00:00Z`).toISOString(), e: new Date(new Date(`${d}T05:00:00Z`).getTime() + 86400000).toISOString() });
  const w = day("2026-12-15"); // winter: EST, UTC-5
  const out = eventsFromIcs(ics, w.s, w.e, NY);
  assertEquals(out.length, 1);
  assertEquals(out[0].start, "2026-12-15T14:00:00.000Z"); // 09:00 EST, not 08:00
  assertEquals(eventsFromIcs(ics, day("2026-12-16").s, day("2026-12-16").e, NY).length, 0); // Wednesday
});

Deno.test("EXDATE removes one occurrence; RECURRENCE-ID moves one; cancelled are skipped", () => {
  const ics = cal(
    ev("UID:d", "SUMMARY:Walk", "DTSTART;TZID=America/Phoenix:20261201T070000", "DTEND;TZID=America/Phoenix:20261201T073000",
       "RRULE:FREQ=DAILY", "EXDATE;TZID=America/Phoenix:20261214T070000"),
    // the 16th moved to 18:00
    ev("UID:d", "RECURRENCE-ID;TZID=America/Phoenix:20261216T070000", "SUMMARY:Walk (evening)", "DTSTART;TZID=America/Phoenix:20261216T180000", "DTEND;TZID=America/Phoenix:20261216T183000"),
    // the 17th cancelled
    ev("UID:d", "RECURRENCE-ID;TZID=America/Phoenix:20261217T070000", "STATUS:CANCELLED", "SUMMARY:Walk", "DTSTART;TZID=America/Phoenix:20261217T070000"),
  );
  const on = (d: string) => eventsFromIcs(ics, phxDay(d).s, phxDay(d).e, PHX).map((e) => `${e.title}@${e.start}`);
  assertEquals(on("2026-12-13"), ["Walk@2026-12-13T14:00:00.000Z"]);
  assertEquals(on("2026-12-14"), []); // EXDATE
  assertEquals(on("2026-12-16"), ["Walk (evening)@2026-12-17T01:00:00.000Z"]); // moved, not doubled
  assertEquals(on("2026-12-17"), []); // cancelled instance
});

Deno.test("COUNT and UNTIL (UTC) end a series", () => {
  const ics = cal(
    ev("UID:c", "SUMMARY:Class", "DTSTART;TZID=America/Phoenix:20261210T180000", "DTEND;TZID=America/Phoenix:20261210T190000", "RRULE:FREQ=DAILY;COUNT=3"),
    ev("UID:u", "SUMMARY:Course", "DTSTART;TZID=America/Phoenix:20261210T200000", "DTEND;TZID=America/Phoenix:20261210T210000", "RRULE:FREQ=DAILY;UNTIL=20261213T030000Z"),
  );
  const titles = (d: string) => eventsFromIcs(ics, phxDay(d).s, phxDay(d).e, PHX).map((e) => e.title);
  assertEquals(titles("2026-12-12"), ["Class", "Course"]); // 3rd class; Course on the 12th 20:00 = 13th 03:00Z = UNTIL (inclusive)
  assertEquals(titles("2026-12-13"), []);
});

Deno.test("all-day events land on the right local day; VALARM text doesn't leak", () => {
  const ics = cal(ev("UID:h", "DTSTART;VALUE=DATE:20261225", "DTEND;VALUE=DATE:20261226", "SUMMARY:Christmas",
    "BEGIN:VALARM", "ACTION:DISPLAY", "SUMMARY:Reminder text", "TRIGGER:-PT15M", "END:VALARM"));
  const on = (d: string) => eventsFromIcs(ics, phxDay(d).s, phxDay(d).e, PHX);
  assertEquals(on("2026-12-24").length, 0);
  assertEquals(on("2026-12-25").map((e) => [e.title, e.allDay]), [["Christmas", true]]);
  assertEquals(on("2026-12-26").length, 0);
});

Deno.test("event running across midnight shows on both days; yearly birthday recurs", () => {
  const ics = cal(
    ev("UID:n", "SUMMARY:Night shift", "DTSTART:20261215T050000Z", "DTEND:20261215T090000Z"), // 22:00–02:00 Phoenix, 14th→15th
    ev("UID:b", "SUMMARY:Zoe's birthday", "DTSTART;VALUE=DATE:20000310", "DURATION:P1D", "RRULE:FREQ=YEARLY"),
  );
  const titles = (d: string) => eventsFromIcs(ics, phxDay(d).s, phxDay(d).e, PHX).map((e) => e.title);
  assertEquals(titles("2026-12-14"), ["Night shift"]);
  assertEquals(titles("2026-12-15"), ["Night shift"]);
  assertEquals(titles("2027-03-10"), ["Zoe's birthday"]);
});

Deno.test("feed URL validation", () => {
  assertEquals(validateFeedUrl("webcal://calendar.google.com/calendar/ical/x/private-y/basic.ics"), "https://calendar.google.com/calendar/ical/x/private-y/basic.ics");
  assertThrows(() => validateFeedUrl("http://calendar.google.com/x.ics"));
  assertThrows(() => validateFeedUrl("https://192.168.4.1/cal.ics"));
  assertThrows(() => validateFeedUrl("https://100.64.0.4/cal.ics"));
  assertThrows(() => validateFeedUrl("not a url"));
});
