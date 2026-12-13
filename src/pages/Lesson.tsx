import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Check, Dumbbell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuoteBlock, VideoCard } from "@/components/common";
import { LESSONS, refLink } from "@/content/lessons";
import { VIDEOS } from "@/content/videos";
import { useLessonsDone } from "@/lib/local";


export default function Lesson() {
  const { id } = useParams();
  const nav = useNavigate();
  const idx = LESSONS.findIndex((l) => l.id === id);
  const [done, setDone] = useLessonsDone();
  if (idx < 0) return <p className="p-6">Lesson not found. <Link className="text-bronze" to="/mentor">Back to lessons</Link></p>;
  const l = LESSONS[idx];
  const next = LESSONS[idx + 1];
  const isDone = done.includes(l.id);

  return (
    <article className="space-y-5 px-4 pb-6 pt-4">
      <Link to="/mentor" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Lessons</Link>
      <header>
        <p className="text-xs uppercase tracking-wide text-bronze">Lesson {idx + 1} of {LESSONS.length}</p>
        <h1 className="text-3xl font-semibold leading-tight">{l.title}</h1>
        <p className="text-muted-foreground">{l.tagline}</p>
      </header>

      <QuoteBlock text={l.quote.text} cite={l.quote.ref.label} to={refLink(l.quote.ref)} />

      <section className="prose prose-neutral max-w-none dark:prose-invert prose-p:leading-relaxed">
        {l.summary.map((p, i) => <p key={i}>{p}</p>)}
      </section>

      <section className="rounded-xl border border-bronze/40 bg-bronze/10 p-4">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><Dumbbell className="h-5 w-5 text-bronze" /> Practice</h2>
        <p>{l.practice}</p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Watch</h2>
        <div className="space-y-2">{l.videos.map((k) => VIDEOS[k] && <VideoCard key={k} v={VIDEOS[k]} />)}</div>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold"><BookOpen className="h-5 w-5" /> Read in the original</h2>
        <ul className="flex flex-wrap gap-2">
          {l.read.map((r) => (
            <li key={r.label}><Link to={refLink(r)} className="inline-block rounded-full border bg-card px-3 py-1.5 text-sm hover:border-bronze">{r.label}</Link></li>
          ))}
        </ul>
      </section>

      <div className="flex gap-2 pt-2">
        <Button
          variant={isDone ? "secondary" : "default"}
          className="h-12 flex-1"
          onClick={() => setDone((d) => (isDone ? d.filter((x) => x !== l.id) : [...d, l.id]))}
        >
          <Check className="mr-2 h-4 w-4" /> {isDone ? "Completed" : "Mark complete"}
        </Button>
        {next && (
          <Button variant="outline" className="h-12 flex-1" onClick={() => nav(`/mentor/${next.id}`)}>
            Next <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        )}
      </div>
    </article>
  );
}
