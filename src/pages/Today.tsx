import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CalendarDays, ChevronDown, Download, ExternalLink, Globe, Loader2, Moon, RefreshCw, Sunrise } from "lucide-react";
import { downloadIcs, googleCalendarUrl, type NewEvent } from "@/lib/calendarLinks";
import { toast } from "sonner";
import { PageHeader, QuoteBlock, SignInPrompt, CONTROL_LABEL, VIRTUE_LABEL } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { callFn, supabase } from "@/lib/supabase";
import { quoteForDate } from "@/lib/quotes";
import { refLink } from "@/content/lessons";
import { cn } from "@/lib/utils";

interface Task {
  id: string; title: string; source: "calendar" | "checklist" | "suggested"; time: string | null;
  relevance: number; importance: number; control: string; virtue: string; approach: string; topic: string;
}
interface Plan {
  date: string; greeting: string; focus_virtue: string; morning_intention: string; tasks: Task[];
  perspective: { title: string; text: string; sources: { title: string; url: string }[] };
  evening_questions: string[]; quote: { text: string; ref: string };
  /** writable is false for a read-only Google/iCal link; absent on older plans (CalDAV, writable). */
  calendar: { connected: boolean; writable?: boolean; error?: string; events: number };
}
interface PlanRow { plan: Plan; done: string[]; evening_note: string | null }

const localToday = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const prettyDate = () => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date());

function Score({ label, n }: { label: string; n: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground" aria-label={`${label} ${n} of 5`}>
      {label}
      <span className="flex gap-0.5">{[1, 2, 3, 4, 5].map((i) => <span key={i} className={cn("h-1.5 w-2.5 rounded-sm", i <= n ? "bg-bronze" : "bg-muted")} />)}</span>
    </span>
  );
}

/** writable: a CalDAV calendar we can add to directly. Otherwise offer Google's add-event page and an .ics file. */
function AddToCalendar({ task, writable, onClose }: { task: Task | null; writable: boolean; onClose: () => void }) {
  const [when, setWhen] = useState("");
  const [mins, setMins] = useState(30);
  useEffect(() => {
    if (!task) return;
    const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1);
    if (task.time) { const [h, m] = task.time.split(":").map(Number); d.setHours(h, m); }
    const p = (n: number) => String(n).padStart(2, "0");
    setWhen(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`);
  }, [task]);
  const event = (): NewEvent => {
    const start = new Date(when);
    return {
      title: task!.title,
      description: `${task!.approach}\n\nReflect: ${task!.topic}\n\n(Stoic's Toolkit · https://stoic.conexo.casa)`,
      start, end: new Date(start.getTime() + mins * 60000),
    };
  };
  const valid = !!when && !isNaN(new Date(when).getTime());
  const add = useMutation({
    mutationFn: () => {
      const ev = event();
      return callFn("calendar", { action: "add", title: ev.title, description: ev.description, start: ev.start.toISOString(), end: ev.end.toISOString() });
    },
    onSuccess: () => { toast.success("Added to your calendar"); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Add to calendar</DialogTitle></DialogHeader>
        <p className="font-medium">{task?.title}</p>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="w">Start</Label><Input id="w" type="datetime-local" className="h-11" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
          <div><Label htmlFor="m">Minutes</Label><Input id="m" type="number" min={5} step={5} className="h-11" value={mins} onChange={(e) => setMins(Number(e.target.value) || 30)} /></div>
        </div>
        {writable ? (
          <DialogFooter><Button className="h-11 w-full" disabled={!valid || add.isPending} onClick={() => add.mutate()}>{add.isPending ? "Adding…" : "Add event"}</Button></DialogFooter>
        ) : (
          <div className="space-y-2">
            <Button asChild className="h-11 w-full" disabled={!valid}>
              <a href={valid ? googleCalendarUrl(event()) : undefined} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(onClose, 300)}>
                <ExternalLink className="mr-2 h-4 w-4" /> Open in Google Calendar
              </a>
            </Button>
            <Button variant="outline" className="h-11 w-full" disabled={!valid} onClick={() => { downloadIcs(event()); onClose(); }}>
              <Download className="mr-2 h-4 w-4" /> Apple Calendar / Outlook (.ics)
            </Button>
            <p className="text-center text-xs text-muted-foreground">Google opens with the task filled in. Tap <span className="font-medium">Save</span> there.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TaskCard({ t, done, onToggle, onCalendar }: { t: Task; done: boolean; onToggle: () => void; onCalendar?: () => void }) {
  const [open, setOpen] = useState(false);
  const c = CONTROL_LABEL[t.control] ?? CONTROL_LABEL.in_control;
  return (
    <li className={cn("rounded-xl border bg-card shadow-sm transition", done && "opacity-60")}>
      <div className="flex items-start gap-3 p-3">
        <Checkbox checked={done} onCheckedChange={onToggle} className="mt-1 h-6 w-6" aria-label={`Mark “${t.title}” done`} />
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {t.time && <span className="font-semibold text-foreground">{t.time}</span>}
            {t.source === "calendar" && <CalendarDays className="h-3.5 w-3.5" aria-label="From your calendar" />}
            <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", c.cls)}>{c.label}</span>
          </div>
          <p className={cn("mt-1 font-medium leading-snug", done && "line-through")}>{t.title}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            <Score label="Relevance" n={t.relevance} />
            <Score label="Importance" n={t.importance} />
          </div>
        </button>
        <ChevronDown className={cn("mt-1 h-5 w-5 shrink-0 text-muted-foreground transition", open && "rotate-180")} aria-hidden />
      </div>
      {open && (
        <div className="space-y-2 border-t px-4 py-3 text-sm">
          <p><span className="font-semibold text-bronze">{VIRTUE_LABEL[t.virtue] ?? t.virtue}. </span>{t.approach}</p>
          {t.topic && <p className="text-muted-foreground"><span className="font-medium text-foreground">Reflect: </span>{t.topic}</p>}
          {onCalendar && t.source !== "calendar" && (
            <Button variant="outline" size="sm" className="mt-1" onClick={onCalendar}><CalendarPlus className="mr-1.5 h-4 w-4" /> Add to calendar</Button>
          )}
        </div>
      )}
    </li>
  );
}

function SignedOutToday() {
  const q = quoteForDate(localToday());
  return (
    <div className="space-y-4">
      <div className="px-4">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Stoic's Toolkit — Applied Stoicism" className="mx-auto mb-2 w-full max-w-sm dark:hidden md:!hidden" />
        <img src={`${import.meta.env.BASE_URL}logo-dark.svg`} alt="Stoic's Toolkit — Applied Stoicism" className="mx-auto mb-2 hidden w-full max-w-sm dark:block md:!hidden" />
      </div>
      <div className="px-4"><QuoteBlock text={q.text} cite={q.ref} to={refLink(q)} /></div>
      <SignInPrompt what="Get a daily plan with a Stoic approach to every task." />
      <div className="mx-4 rounded-xl border bg-card p-4 text-sm shadow-sm">
        <p className="font-serif text-lg">New to Stoicism?</p>
        <p className="mt-1 text-muted-foreground">Start with the Mentor's first lesson, or open the <em>Meditations</em> in the Library. No account needed.</p>
        <div className="mt-3 flex gap-2">
          <Button asChild variant="outline" className="h-11 flex-1"><Link to="/mentor">Mentor</Link></Button>
          <Button asChild variant="outline" className="h-11 flex-1"><Link to="/library">Library</Link></Button>
        </div>
      </div>
    </div>
  );
}

export default function Today() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const date = localToday();
  const [calTask, setCalTask] = useState<Task | null>(null);
  const [note, setNote] = useState("");

  const plan = useQuery({
    queryKey: ["plan", date, user?.id],
    enabled: !!user,
    staleTime: Infinity,
    queryFn: () => callFn<PlanRow>("daily-plan", { date }),
  });
  // Current calendar connection (not the one recorded in a cached plan): decides direct add vs Google link.
  const cal = useQuery({
    queryKey: ["cal"],
    enabled: !!user,
    queryFn: () => callFn<{ connected: boolean; writable?: boolean }>("calendar", { action: "status" }),
  });
  useEffect(() => { setNote(plan.data?.evening_note ?? ""); }, [plan.data?.evening_note]);

  const regen = useMutation({
    mutationFn: () => callFn<PlanRow>("daily-plan", { date, regenerate: true }),
    onSuccess: (d) => qc.setQueryData(["plan", date, user?.id], d),
    onError: (e: Error) => toast.error(e.message),
  });

  const saveRow = useMutation({
    mutationFn: async (patch: Partial<Pick<PlanRow, "done" | "evening_note">>) => {
      const { error } = await supabase.from("daily_plans").update({ ...patch, updated_at: new Date().toISOString() }).eq("user_id", user!.id).eq("plan_date", date);
      if (error) throw error;
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = (id: string) => {
    const row = plan.data!;
    const done = row.done.includes(id) ? row.done.filter((x) => x !== id) : [...row.done, id];
    qc.setQueryData(["plan", date, user?.id], { ...row, done });
    saveRow.mutate({ done });
  };

  if (loading) return null;
  return (
    <div>
      <PageHeader
        title="Today"
        subtitle={prettyDate()}
        right={user && plan.data ? (
          <Button variant="ghost" size="icon" aria-label="Rebuild today's plan" disabled={regen.isPending} onClick={() => regen.mutate()}>
            <RefreshCw className={cn("h-5 w-5", regen.isPending && "animate-spin")} />
          </Button>
        ) : undefined}
      />
      {!user ? <SignedOutToday /> : plan.isLoading || regen.isPending ? (
        <div className="mx-4 flex flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center shadow-sm">
          <Loader2 className="h-8 w-8 animate-spin text-bronze" />
          <p className="font-serif text-lg">Preparing your day…</p>
          <p className="text-sm text-muted-foreground">Reading your checklist and calendar, and checking the wider world. This takes about 15 seconds.</p>
        </div>
      ) : plan.isError ? (
        <div className="mx-4 rounded-xl border bg-card p-5 shadow-sm">
          <p className="font-medium">Couldn't prepare your plan.</p>
          <p className="mt-1 text-sm text-muted-foreground">{(plan.error as Error).message}</p>
          <Button className="mt-3" onClick={() => plan.refetch()}>Try again</Button>
        </div>
      ) : plan.data && (
        <div className="space-y-5 px-4 pb-4">
          {(() => {
            const p = plan.data.plan;
            const done = plan.data.done ?? [];
            const left = p.tasks.filter((t) => !done.includes(t.id)).length;
            return (
              <>
                <section className="rounded-xl bg-primary p-4 text-primary-foreground shadow">
                  <p className="flex items-center gap-2 text-xs uppercase tracking-wider opacity-80"><Sunrise className="h-4 w-4" /> Morning</p>
                  <p className="mt-1 font-serif text-xl leading-snug">{p.greeting}</p>
                  {p.morning_intention && <p className="mt-2 text-sm opacity-90">{p.morning_intention}</p>}
                  <p className="mt-3 text-xs">Focus virtue: <span className="font-semibold">{VIRTUE_LABEL[p.focus_virtue] ?? p.focus_virtue}</span> · {left} of {p.tasks.length} left</p>
                </section>

                {!p.calendar.connected && cal.data?.connected ? (
                  <button type="button" disabled={regen.isPending} onClick={() => regen.mutate()} className="flex w-full items-center gap-2 rounded-lg border border-dashed border-bronze p-3 text-left text-sm hover:bg-muted">
                    <RefreshCw className="h-4 w-4 shrink-0 text-bronze" /> Your calendar is connected. Tap to rebuild today's plan with your appointments.
                  </button>
                ) : !p.calendar.connected ? (
                  <Link to="/settings#calendar" className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground hover:border-bronze">
                    <CalendarDays className="h-4 w-4" /> Connect your calendar (Google, iCloud, Nextcloud…) so your plan includes your appointments.
                  </Link>
                ) : p.calendar.error ? (
                  <p className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">Calendar: {p.calendar.error}</p>
                ) : null}

                <section>
                  <h2 className="mb-2 text-lg font-semibold">Your tasks</h2>
                  <ul className="space-y-2">
                    {p.tasks.map((t) => (
                      <TaskCard key={t.id} t={t} done={done.includes(t.id)} onToggle={() => toggle(t.id)} onCalendar={() => setCalTask(t)} />
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">Tap a task to see the Stoic approach. Focus on what's in your control. For the rest, do your part and accept the outcome.</p>
                </section>

                <QuoteBlock text={p.quote.text} cite={p.quote.ref} />

                {p.perspective?.text && (
                  <section className="rounded-xl border bg-card p-4 shadow-sm">
                    <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground"><Globe className="h-4 w-4" /> The view from above</p>
                    <h2 className="mt-1 text-lg font-semibold">{p.perspective.title}</h2>
                    <p className="mt-1 text-[0.97rem] leading-relaxed">{p.perspective.text}</p>
                    {!!p.perspective.sources?.length && (
                      <ul className="mt-2 space-y-0.5 text-xs">
                        {p.perspective.sources.map((s) => (
                          <li key={s.url}><a className="text-bronze underline-offset-2 hover:underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                <section className="rounded-xl border bg-card p-4 shadow-sm">
                  <p className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground"><Moon className="h-4 w-4" /> Evening review</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.97rem]">
                    {p.evening_questions.map((q) => <li key={q}>{q}</li>)}
                  </ul>
                  <Textarea className="mt-3" rows={3} placeholder="A few honest lines… (the assistant reads this tomorrow)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Evening note" />
                  <Button variant="outline" className="mt-2 h-10" disabled={saveRow.isPending || note === (plan.data.evening_note ?? "")}
                    onClick={() => saveRow.mutate({ evening_note: note }, { onSuccess: () => { qc.setQueryData(["plan", date, user?.id], { ...plan.data, evening_note: note }); toast("Saved"); } })}>
                    Save reflection
                  </Button>
                </section>
              </>
            );
          })()}
        </div>
      )}
      <AddToCalendar task={calTask} writable={!!cal.data?.connected && cal.data.writable !== false} onClose={() => setCalTask(null)} />
    </div>
  );
}
