import { Link } from "react-router-dom";
import { CheckCircle2, ChevronRight, Circle, ExternalLink } from "lucide-react";
import { PageHeader, VideoCard } from "@/components/common";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LESSONS, READING_LIST } from "@/content/lessons";
import { CHANNELS, VIDEOS } from "@/content/videos";
import { useLessonsDone } from "@/lib/local";

export default function Mentor() {
  const [done] = useLessonsDone();
  const pct = Math.round((done.length / LESSONS.length) * 100);
  return (
    <div>
      <PageHeader title="Stoic's Mentor" subtitle="Learn the practice of Marcus Aurelius, one idea at a time." />
      <Tabs defaultValue="path" className="px-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="path">Lessons</TabsTrigger>
          <TabsTrigger value="videos">Videos</TabsTrigger>
          <TabsTrigger value="reading">Reading</TabsTrigger>
        </TabsList>

        <TabsContent value="path" className="space-y-3">
          <div className="rounded-lg bg-card p-3 shadow-sm">
            <div className="mb-1 flex justify-between text-sm"><span>Your progress</span><span>{done.length}/{LESSONS.length}</span></div>
            <Progress value={pct} aria-label="Lessons completed" />
          </div>
          <ol className="space-y-2">
            {LESSONS.map((l, i) => {
              const isDone = done.includes(l.id);
              return (
                <li key={l.id}>
                  <Link to={`/mentor/${l.id}`} className="flex items-center gap-3 rounded-lg border bg-card p-3 shadow-sm transition hover:border-bronze">
                    {isDone ? <CheckCircle2 className="h-6 w-6 shrink-0 text-bronze" aria-label="Completed" /> : <Circle className="h-6 w-6 shrink-0 text-muted-foreground" aria-hidden />}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted-foreground">Lesson {i + 1}</p>
                      <p className="font-serif text-lg leading-tight">{l.title}</p>
                      <p className="text-sm text-muted-foreground">{l.tagline}</p>
                    </div>
                    <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ol>
        </TabsContent>

        <TabsContent value="videos" className="space-y-5">
          {(Object.keys(CHANNELS) as Array<keyof typeof CHANNELS>).map((c) => (
            <section key={c}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-lg font-semibold">{CHANNELS[c].name}</h2>
                <a className="flex items-center gap-1 text-xs text-bronze" href={CHANNELS[c].url} target="_blank" rel="noopener noreferrer">
                  Channel <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="mb-2 text-sm text-muted-foreground">{CHANNELS[c].blurb}</p>
              <div className="space-y-2">
                {Object.values(VIDEOS).filter((v) => v.channel === c).map((v) => <VideoCard key={v.id} v={v} />)}
              </div>
            </section>
          ))}
          <p className="pb-2 text-xs text-muted-foreground">
            Videos belong to their creators and open on YouTube. Stoic's Toolkit isn't affiliated with these channels. If you find them useful, please subscribe and support them.
          </p>
        </TabsContent>

        <TabsContent value="reading" className="space-y-5">
          {READING_LIST.map((g) => (
            <section key={g.heading}>
              <h2 className="mb-2 text-lg font-semibold">{g.heading}</h2>
              <ul className="space-y-2">
                {g.books.map((b) => (
                  <li key={b.title} className="rounded-lg border bg-card p-3 shadow-sm">
                    <p className="font-serif text-base leading-tight">{b.title}</p>
                    <p className="text-sm text-muted-foreground">{b.author}</p>
                    <p className="mt-1 text-sm">{b.note}</p>
                    {b.free && <Link to="/library" className="mt-1 inline-block text-sm text-bronze underline-offset-2 hover:underline">Read free in the Library →</Link>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
