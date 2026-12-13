import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, LogIn, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHANNELS, thumb, watchUrl, type Video } from "@/content/videos";

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pb-3 pt-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}

export function QuoteBlock({ text, cite, to }: { text: string; cite: string; to?: string }) {
  return (
    <figure className="rounded-lg border-l-4 border-bronze bg-card px-4 py-3 shadow-sm">
      <blockquote className="quote text-[1.05rem]">“{text}”</blockquote>
      <figcaption className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">
        {to ? <Link to={to} className="underline-offset-2 hover:underline">{cite}</Link> : cite}
      </figcaption>
    </figure>
  );
}

export function VideoCard({ v }: { v: Video }) {
  const ch = CHANNELS[v.channel];
  return (
    <a
      href={watchUrl(v)}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex gap-3 rounded-lg border bg-card p-2 shadow-sm transition hover:border-bronze"
    >
      <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-md bg-muted">
        <img src={thumb(v)} alt="" loading="lazy" className="h-full w-full object-cover" />
        <PlayCircle className="absolute inset-0 m-auto h-9 w-9 text-white/90 drop-shadow" aria-hidden />
        <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 text-[10px] text-white">{v.minutes} min</span>
      </div>
      <div className="min-w-0 py-0.5">
        <p className="line-clamp-3 text-sm font-medium leading-snug">{v.title}</p>
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          {ch.name} <ExternalLink className="h-3 w-3" aria-hidden />
        </p>
      </div>
    </a>
  );
}

export function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="mx-4 rounded-xl border bg-card p-5 text-center shadow-sm">
      <p className="font-serif text-lg">{what}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        A free account keeps your checklist and plans private to you, and lets the assistant remember them.
      </p>
      <Button asChild className="mt-4 h-11 w-full">
        <Link to="/signin"><LogIn className="mr-2 h-4 w-4" /> Sign in or create an account</Link>
      </Button>
    </div>
  );
}

export const VIRTUE_LABEL: Record<string, string> = {
  wisdom: "Wisdom", justice: "Justice", courage: "Courage", temperance: "Temperance",
};

export const CONTROL_LABEL: Record<string, { label: string; cls: string }> = {
  in_control: { label: "In your control", cls: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300" },
  influence: { label: "You can influence", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  not_in_control: { label: "Not in your control", cls: "bg-slate-500/15 text-slate-700 dark:text-slate-300" },
};
