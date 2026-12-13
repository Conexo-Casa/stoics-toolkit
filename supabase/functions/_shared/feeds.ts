// Recent, reputable science/nature/space headlines from public RSS feeds.
// Used for the daily "view from above" note so the AI writes about something
// real and cites the actual article instead of inventing sources.

export interface FeedItem { title: string; url: string; summary: string; source: string; published: number }

export const FEEDS: { source: string; url: string }[] = [
  { source: "ScienceDaily", url: "https://www.sciencedaily.com/rss/top/science.xml" },
  { source: "NASA", url: "https://www.nasa.gov/news-release/feed/" },
  { source: "BBC Science", url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml" },
  { source: "Phys.org", url: "https://phys.org/rss-feed/" },
  { source: "Smithsonian", url: "https://www.smithsonianmag.com/rss/science-nature/" },
];

const entities = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");

// Feeds often HTML-escape markup inside <description>, so decode entities
// BEFORE stripping tags, or "&lt;p&gt;" survives as a literal "<p>".
const decode = (s: string) =>
  entities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ").trim();

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
};

/** Parse RSS 2.0 <item> or Atom <entry> blocks. Exported for tests. */
export function parseFeed(xml: string, source: string): FeedItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  const out: FeedItem[] = [];
  for (const b of blocks) {
    const title = tag(b, "title");
    let url = tag(b, "link");
    if (!url) url = b.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "";
    const date = tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date");
    const published = date ? Date.parse(date) : NaN;
    if (!title || !/^https:\/\//.test(url)) continue;
    out.push({ title, url, summary: (tag(b, "description") || tag(b, "summary")).slice(0, 280), source, published: Number.isFinite(published) ? published : 0 });
  }
  return out;
}

/** Items from the last `days` days across all feeds, newest first. Failures are skipped. */
export async function recentItems(days = 10, perFeed = 8): Promise<FeedItem[]> {
  const cutoff = Date.now() - days * 86400000;
  const results = await Promise.all(FEEDS.map(async (f) => {
    try {
      const r = await fetch(f.url, { headers: { "User-Agent": "StoicsToolkit/1.0 (+https://github.com/Conexo-Casa/stoics-toolkit)" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return [];
      return parseFeed(await r.text(), f.source).filter((i) => !i.published || i.published >= cutoff).slice(0, perFeed);
    } catch { return []; }
  }));
  return results.flat().sort((a, b) => b.published - a.published);
}
