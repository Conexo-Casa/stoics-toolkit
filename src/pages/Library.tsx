import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, BookOpen, Search, Trash2 } from "lucide-react";
import { PageHeader, QuoteBlock } from "@/components/common";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QUOTES, quoteForDate } from "@/lib/quotes";
import { refLink } from "@/content/lessons";
import { searchLibrary, WORKS, type Hit } from "@/lib/library";
import { useBookmarks, useLastRead } from "@/lib/local";

function todayLocal() {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export default function Library() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [bookmarks, setBookmarks] = useBookmarks();
  const [last] = useLastRead();
  const quote = quoteForDate(todayLocal());

  useEffect(() => {
    if (q.trim().length < 3) { setHits(null); return; }
    const t = setTimeout(() => searchLibrary(q).then(setHits), 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div>
      <PageHeader title="Stoic's Library" subtitle={`The classic texts, free and offline. ${QUOTES.length} daily quotes drawn from them.`} />
      <div className="space-y-4 px-4">
        <QuoteBlock text={quote.text} cite={`Today · ${quote.ref}`} to={refLink(quote)} />

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search all texts (e.g. anger, death, morning)" className="h-11 pl-9" aria-label="Search the library" />
        </div>

        {hits ? (
          <section aria-live="polite">
            <p className="mb-2 text-sm text-muted-foreground">{hits.length === 60 ? "60+ passages" : `${hits.length} passages`}</p>
            <ul className="space-y-2">
              {hits.map((h) => (
                <li key={`${h.work}-${h.section}-${h.n}`}>
                  <Link to={refLink(h)} className="block rounded-lg border bg-card p-3 shadow-sm hover:border-bronze">
                    <p className="text-xs text-muted-foreground">{h.workTitle} · {h.sectionTitle} · {h.n}</p>
                    <p className="line-clamp-4 font-serif">{h.text}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Tabs defaultValue="books">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="books">Books</TabsTrigger>
              <TabsTrigger value="saved">Saved ({bookmarks.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="books" className="space-y-2">
              {WORKS.map((w) => (
                <Link key={w.id} to={`/library/${w.id}${last[w.id] ? `?${last[w.id]}` : ""}`} className="flex gap-3 rounded-lg border bg-card p-4 shadow-sm hover:border-bronze">
                  <BookOpen className="mt-1 h-6 w-6 shrink-0 text-bronze" aria-hidden />
                  <div>
                    <p className="font-serif text-lg leading-tight">{w.title}</p>
                    <p className="text-sm text-muted-foreground">{w.author}</p>
                    <p className="mt-1 text-sm">{w.blurb}</p>
                    {last[w.id] && <p className="mt-1 text-xs text-bronze">Continue reading →</p>}
                  </div>
                </Link>
              ))}
              <p className="pt-1 text-xs text-muted-foreground">All texts are public domain and come from Project Gutenberg. Modern translations are in the Mentor's reading list.</p>
            </TabsContent>
            <TabsContent value="saved" className="space-y-2">
              {!bookmarks.length && <p className="py-6 text-center text-sm text-muted-foreground"><Bookmark className="mx-auto mb-2 h-6 w-6" />Tap the bookmark on any passage to save it here.</p>}
              {bookmarks.map((b) => (
                <div key={`${b.work}-${b.section}-${b.n}`} className="flex gap-2 rounded-lg border bg-card p-3 shadow-sm">
                  <Link to={refLink(b)} className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">{b.label}</p>
                    <p className="line-clamp-3 font-serif">{b.text}</p>
                  </Link>
                  <button aria-label="Remove bookmark" className="p-2 text-muted-foreground hover:text-destructive" onClick={() => setBookmarks((all) => all.filter((x) => x !== b))}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}
