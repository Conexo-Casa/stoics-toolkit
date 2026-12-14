// Live check against a real Google Calendar iCal feed (public US holidays,
// same format as a private "secret address"). Opt-in: LIVE=1 deno test -A.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { fetchFeedEvents, testFeed } from "../../supabase/functions/_shared/icsfeed.ts";

const URL_ = "https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics";

Deno.test({ name: "Google feed: name + Christmas on the right Phoenix day", ignore: Deno.env.get("LIVE") !== "1", fn: async () => {
  const t = await testFeed(URL_);
  assert(t.ok, JSON.stringify(t));
  console.log("calendar name:", t.ok && t.name);
  const day = (d: string) => [`${d}T07:00:00.000Z`, new Date(new Date(`${d}T07:00:00Z`).getTime() + 86400000).toISOString()] as const;
  const xmas = await fetchFeedEvents(URL_, ...day("2026-12-25"), "America/Phoenix");
  console.log("2026-12-25:", xmas.map((e) => `${e.title} allDay=${e.allDay}`));
  assert(xmas.some((e) => /christmas/i.test(e.title) && e.allDay));
  const before = await fetchFeedEvents(URL_, ...day("2026-12-23"), "America/Phoenix");
  assertEquals(before.filter((e) => /christmas day/i.test(e.title)).length, 0);
} });
