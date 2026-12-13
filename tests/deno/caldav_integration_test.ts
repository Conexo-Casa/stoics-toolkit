// Integration test against a real CalDAV server. Skipped unless CALDAV_TEST_URL
// is set. Example (throwaway Radicale):
//   docker run -d --name radicale -p 5232:5232 tomsquest/docker-radicale
//   CALDAV_TEST_URL=http://host:5232/test/cal/ CALDAV_TEST_USER=test CALDAV_TEST_PASS=x deno test -A
import { assert, assertEquals } from "jsr:@std/assert@1";
import { addEvent, fetchEvents, testCalendar } from "../../supabase/functions/_shared/caldav.ts";

const url = Deno.env.get("CALDAV_TEST_URL");
const creds = { url: url ?? "", username: Deno.env.get("CALDAV_TEST_USER") ?? "test", password: Deno.env.get("CALDAV_TEST_PASS") ?? "x" };

Deno.test({
  name: "CalDAV: test, add an event, read it back on the right local day (incl. a recurring one)",
  ignore: !url,
  async fn() {
    const t = await testCalendar(creds);
    assert(t.ok, JSON.stringify(t));

    // 07:30 in Phoenix = 14:30Z
    await addEvent(creds, { title: "Morning walk", startIso: "2026-12-14T14:30:00Z", endIso: "2026-12-14T15:00:00Z", description: "a, b; c" });
    // A weekly recurring event, first instance last week — the server must expand it.
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//t//t//EN", "BEGIN:VEVENT", "UID:weekly-1", "DTSTAMP:20261201T000000Z",
      "DTSTART:20261207T170000Z", "DTEND:20261207T180000Z", "RRULE:FREQ=WEEKLY", "SUMMARY:Weekly call", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
    const put = await fetch(new URL("weekly-1.ics", creds.url), { method: "PUT", body: ics, headers: { "Content-Type": "text/calendar", Authorization: "Basic " + btoa(`${creds.username}:${creds.password}`) } });
    assert([200, 201, 204].includes(put.status), `PUT ${put.status}`);

    // Phoenix day 2026-12-14 = 07:00Z..07:00Z next day
    const evs = await fetchEvents(creds, "2026-12-14T07:00:00Z", "2026-12-15T07:00:00Z", "America/Phoenix");
    const titles = evs.map((e) => e.title).sort();
    assertEquals(titles, ["Morning walk", "Weekly call"]);
    assertEquals(evs.find((e) => e.title === "Morning walk")!.start, "2026-12-14T14:30:00.000Z");
    assertEquals(evs.find((e) => e.title === "Weekly call")!.start, "2026-12-14T17:00:00.000Z");

    const none = await fetchEvents(creds, "2026-12-16T07:00:00Z", "2026-12-17T07:00:00Z", "America/Phoenix");
    assertEquals(none.length, 0);

    const bad = await testCalendar({ ...creds, password: "wrong" });
    assert(!bad.ok);
  },
});
