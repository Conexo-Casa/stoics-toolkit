import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadWork, type Work } from "@/lib/library";
import { useBookmarks, useLastRead } from "@/lib/local";

export default function Reader() {
  const { work: workId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const [work, setWork] = useState<Work | null>(null);
  const [err, setErr] = useState("");
  const [bookmarks, setBookmarks] = useBookmarks();
  const [, setLast] = useLastRead();
  const target = useRef<HTMLLIElement | null>(null);

  useEffect(() => { loadWork(workId).then(setWork).catch((e) => setErr(e.message)); }, [workId]);

  const sIdx = useMemo(() => {
    if (!work) return 0;
    const i = work.sections.findIndex((s) => s.id === params.get("s"));
    return i < 0 ? 0 : i;
  }, [work, params]);
  const focus = Number(params.get("p")) || 0;
  const section = work?.sections[sIdx];

  useEffect(() => {
    if (!section) return;
    setLast((l) => ({ ...l, [workId]: `s=${section.id}` }));
    if (focus && target.current) target.current.scrollIntoView({ block: "center" });
    else window.scrollTo({ top: 0 });
  }, [section?.id, focus]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <p className="p-6">{err}</p>;
  if (!work || !section) return <p className="p-6 text-muted-foreground">Opening the book…</p>;

  const go = (i: number) => setParams({ s: work.sections[i].id });
  const isSaved = (n: number) => bookmarks.some((b) => b.work === work.id && b.section === section.id && b.n === n);
  const label = (n: number) => (work.id === "meditations" ? `Meditations ${sIdx + 1}.${n}` : work.id === "enchiridion" ? `Enchiridion ${n}` : `${section.title} §${n}`);

  const toggle = (n: number, text: string) => {
    if (isSaved(n)) setBookmarks((all) => all.filter((b) => !(b.work === work.id && b.section === section.id && b.n === n)));
    else { setBookmarks((all) => [{ work: work.id, section: section.id, n, label: label(n), text: text.slice(0, 600), at: Date.now() }, ...all]); toast("Saved to your Library"); }
  };
  const share = async (n: number, text: string) => {
    const msg = `“${text.length > 500 ? text.slice(0, 500) + "…" : text}” (${label(n)})`;
    try {
      if (navigator.share) await navigator.share({ text: msg, url: location.href });
      else { await navigator.clipboard.writeText(msg); toast("Copied to clipboard"); }
    } catch { /* cancelled */ }
  };

  return (
    <article className="px-4 pb-6 pt-4">
      <Link to="/library" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Library</Link>
      <header className="mt-2">
        <h1 className="text-2xl font-semibold leading-tight">{work.title}</h1>
        <p className="text-sm text-muted-foreground">{work.author} · tr. {work.translator}</p>
      </header>

      {work.sections.length > 1 && (
        <div className="sticky top-0 z-10 -mx-4 mt-3 flex items-center gap-2 bg-background/95 px-4 py-2 backdrop-blur">
          <Button size="icon" variant="outline" aria-label="Previous section" disabled={sIdx === 0} onClick={() => go(sIdx - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <Select value={section.id} onValueChange={(v) => setParams({ s: v })}>
            <SelectTrigger className="h-10 flex-1" aria-label="Choose section"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-80">
              {work.sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="icon" variant="outline" aria-label="Next section" disabled={sIdx === work.sections.length - 1} onClick={() => go(sIdx + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}

      <h2 className="mt-4 text-xl font-semibold">{section.title}</h2>
      <ol className="mt-3 space-y-5">
        {section.passages.map((p) => (
          <li
            key={p.n}
            id={`p${p.n}`}
            ref={p.n === focus ? target : undefined}
            className={p.n === focus ? "-mx-2 rounded-lg bg-bronze/10 px-2 py-1 ring-1 ring-bronze/40" : ""}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-bronze">{p.n}</span>
              <span className="flex">
                <button aria-label="Share passage" className="p-2 text-muted-foreground hover:text-foreground" onClick={() => share(p.n, p.text)}><Share2 className="h-4 w-4" /></button>
                <button aria-label={isSaved(p.n) ? "Remove bookmark" : "Bookmark passage"} className="p-2 text-muted-foreground hover:text-bronze" onClick={() => toggle(p.n, p.text)}>
                  {isSaved(p.n) ? <BookmarkCheck className="h-4 w-4 text-bronze" /> : <Bookmark className="h-4 w-4" />}
                </button>
              </span>
            </div>
            {p.text.split("\n\n").map((para, i) => <p key={i} className="mb-2 font-serif text-[1.06rem] leading-relaxed">{para}</p>)}
          </li>
        ))}
      </ol>
      <p className="mt-8 text-xs text-muted-foreground">
        {work.license}. Source: <a className="underline" href={work.source} target="_blank" rel="noopener noreferrer">{work.source}</a>
      </p>
    </article>
  );
}
