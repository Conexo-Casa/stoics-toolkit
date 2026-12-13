// Unit tests for edge-function shared code. Run: deno test -A tests/deno
import { assert, assertEquals, assertRejects, assertThrows } from "jsr:@std/assert@1";
import { encrypt, decrypt } from "../../supabase/functions/_shared/crypto.ts";
import { validateCalendarUrl } from "../../supabase/functions/_shared/caldav.ts";
import { parseJsonObject } from "../../supabase/functions/_shared/llm.ts";
import { localDate, localMinutes } from "../../supabase/functions/_shared/common.ts";
import { quoteForDate, QUOTES } from "../../supabase/functions/_shared/quotes.ts";

Deno.test("AES-GCM round-trips and uses a fresh IV", async () => {
  Deno.env.set("CALDAV_ENC_KEY", "a".repeat(64));
  const a = await encrypt("s3cret-pässword"), b = await encrypt("s3cret-pässword");
  assert(a !== b, "same plaintext must not give same ciphertext");
  assertEquals(await decrypt(a), "s3cret-pässword");
  Deno.env.set("CALDAV_ENC_KEY", "b".repeat(64));
  await assertRejects(() => decrypt(a)); // wrong key fails, never returns garbage
});

Deno.test("calendar URL guard: https only, no private hosts", () => {
  assertEquals(validateCalendarUrl("https://cloud.example.com/remote.php/dav/calendars/bob/personal"),
    "https://cloud.example.com/remote.php/dav/calendars/bob/personal/");
  for (const bad of ["http://cloud.example.com/cal/", "https://localhost/cal/", "https://10.0.0.5/cal/",
    "https://192.168.1.2/", "https://172.20.0.1/", "https://169.254.169.254/", "not a url"]) {
    assertThrows(() => validateCalendarUrl(bad), Error, undefined, bad);
  }
});

Deno.test("parseJsonObject tolerates fences and prose", () => {
  assertEquals(parseJsonObject<{ a: number }>("```json\n{\"a\":1}\n```")?.a, 1);
  assertEquals(parseJsonObject<{ a: number }>("Here you go: {\"a\":2} hope it helps")?.a, 2);
  assertEquals(parseJsonObject("nope"), null);
});

Deno.test("local date/time follow the user's zone, not UTC", () => {
  const at = new Date("2026-12-14T05:30:00Z"); // 22:30 on the 13th in Phoenix
  assertEquals(localDate("America/Phoenix", at), "2026-12-13");
  assertEquals(localDate("UTC", at), "2026-12-14");
  assertEquals(localMinutes("America/Phoenix", at), 22 * 60 + 30);
});

Deno.test("quote of the day is deterministic and varies", () => {
  assert(QUOTES.length > 100);
  assertEquals(quoteForDate("2026-12-13"), quoteForDate("2026-12-13"));
  const distinct = new Set(Array.from({ length: 30 }, (_, i) => quoteForDate(`2026-01-${String(i + 1).padStart(2, "0")}`).ref));
  assert(distinct.size > 20, `only ${distinct.size} distinct quotes in 30 days`);
});
