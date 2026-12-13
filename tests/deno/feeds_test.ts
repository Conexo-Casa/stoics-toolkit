import { assertEquals } from "jsr:@std/assert@1";
import { parseFeed } from "../../supabase/functions/_shared/feeds.ts";

Deno.test("feed parser handles RSS (CDATA, entities) and Atom", () => {
  const rss = `<rss><channel><title>X</title><item><title><![CDATA[Stars &amp; dust]]></title><link>https://ex.org/a</link><description>&lt;p&gt;Big &quot;news&quot;&lt;/p&gt;</description><pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate></item><item><title>No https</title><link>http://ex.org/b</link></item></channel></rss>`;
  const r = parseFeed(rss, "T");
  assertEquals(r.length, 1);
  assertEquals(r[0].title, "Stars & dust");
  assertEquals(r[0].summary, 'Big "news"');
  assertEquals(r[0].published, Date.parse("2026-12-11T10:00:00Z"));
  const atom = `<feed><entry><title>Comet</title><link href="https://ex.org/c"/><updated>2026-12-12T00:00:00Z</updated><summary>Ice</summary></entry></feed>`;
  assertEquals(parseFeed(atom, "A")[0].url, "https://ex.org/c");
});
