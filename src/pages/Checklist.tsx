import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Loader2, Pencil, Plus, RotateCcw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, SignInPrompt } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { callFn, supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export interface Item { id: string; kind: string; title: string; detail: string | null; priority: number; status: string; source: string }
interface Msg { role: "user" | "assistant"; content: string }

export const KIND_GROUPS: { kind: string; label: string; hint: string }[] = [
  { kind: "value", label: "Values", hint: "What matters most: your character, not your possessions." },
  { kind: "role", label: "Roles", hint: "The parts you play: parent, friend, worker, citizen." },
  { kind: "goal", label: "Goals", hint: "Longer-term aims." },
  { kind: "objective", label: "Objectives", hint: "Concrete next steps toward a goal." },
  { kind: "habit", label: "Daily habits", hint: "Small practices that keep you on course." },
  { kind: "in_control", label: "In my control", hint: "My judgments, effort and choices. Act on these." },
  { kind: "influence", label: "I can influence", hint: "Own the effort, release the outcome." },
  { kind: "not_in_control", label: "Not in my control", hint: "Accept these with equanimity." },
  { kind: "fact", label: "About me", hint: "Context that helps the assistant plan." },
];

function Coach() {
  const qc = useQueryClient();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const history = useQuery({
    queryKey: ["coach"],
    queryFn: async () => {
      const { data, error } = await supabase.from("coach_messages").select("role, content").order("id", { ascending: true }).limit(200);
      if (error) throw error;
      return data as Msg[];
    },
  });

  const send = useMutation({
    mutationFn: (message: string) => callFn<{ reply: string; changes: { action: string; title: string }[] }>("stoic-coach", { message }),
    onMutate: (m) => setPending(m),
    onSuccess: (r) => {
      if (r.changes?.length) toast(`Checklist: ${r.changes.map((c) => `${c.action} “${c.title}”`).join(", ")}`);
      qc.invalidateQueries({ queryKey: ["coach"] });
      qc.invalidateQueries({ queryKey: ["items"] });
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setPending(null),
  });

  const reset = useMutation({
    mutationFn: () => callFn("stoic-coach", { reset: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coach"] }),
  });

  // Open the conversation automatically the first time.
  const started = useRef(false);
  useEffect(() => {
    if (history.data && history.data.length === 0 && !started.current && !send.isPending) {
      started.current = true;
      send.mutate("");
    }
  }, [history.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [history.data, pending]);

  const msgs = history.data ?? [];
  const submit = () => { const m = input.trim(); if (!m || send.isPending) return; setInput(""); send.mutate(m); };

  return (
    <div className="flex flex-col">
      <div className="space-y-3 pb-3" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={cn("max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[0.97rem] leading-relaxed shadow-sm",
            m.role === "user" ? "ml-auto rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-card")}>
            {m.content}
          </div>
        ))}
        {pending && <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary/70 px-4 py-2.5 text-primary-foreground">{pending}</div>}
        {send.isPending && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Thinking…</div>}
        <div ref={end} />
      </div>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] -mx-4 flex items-end gap-2 border-t bg-background/95 px-4 py-2 backdrop-blur">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder="Type your answer…"
          rows={1}
          className="max-h-32 min-h-[44px] resize-none"
          aria-label="Message the coach"
        />
        <Button size="icon" className="h-11 w-11 shrink-0" onClick={submit} disabled={!input.trim() || send.isPending} aria-label="Send"><Send className="h-4 w-4" /></Button>
      </div>
      {msgs.length > 6 && (
        <button className="mx-auto mt-2 flex items-center gap-1 text-xs text-muted-foreground" onClick={() => reset.mutate()}>
          <RotateCcw className="h-3 w-3" /> Start a fresh conversation (your checklist is kept)
        </button>
      )}
    </div>
  );
}

function ItemEditor({ item, open, onClose }: { item: Partial<Item> | null; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [f, setF] = useState<Partial<Item>>({});
  useEffect(() => { setF(item ?? {}); }, [item]);
  const save = useMutation({
    mutationFn: async () => {
      const payload = { kind: f.kind || "goal", title: (f.title || "").trim(), detail: f.detail?.trim() || null, priority: f.priority || 3, updated_at: new Date().toISOString() };
      if (!payload.title) throw new Error("Please enter a title.");
      const q = f.id ? supabase.from("checklist_items").update(payload).eq("id", f.id) : supabase.from("checklist_items").insert({ ...payload, user_id: user!.id });
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["items"] }); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{f.id ? "Edit item" : "Add to checklist"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div><Label>Type</Label>
            <Select value={f.kind || "goal"} onValueChange={(v) => setF({ ...f, kind: v })}>
              <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
              <SelectContent>{KIND_GROUPS.map((g) => <SelectItem key={g.kind} value={g.kind}>{g.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label htmlFor="t">Title</Label><Input id="t" className="h-11" value={f.title || ""} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={200} /></div>
          <div><Label htmlFor="d">Notes (optional)</Label><Textarea id="d" value={f.detail || ""} onChange={(e) => setF({ ...f, detail: e.target.value })} maxLength={2000} /></div>
          <div><Label>Importance</Label>
            <div className="mt-1 flex gap-1">{[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setF({ ...f, priority: n })} aria-label={`Importance ${n}`}
                className={cn("h-10 flex-1 rounded-md border text-sm", (f.priority || 3) >= n ? "border-bronze bg-bronze/20" : "")}>{n}</button>
            ))}</div>
          </div>
        </div>
        <DialogFooter><Button className="h-11 w-full" onClick={() => save.mutate()} disabled={save.isPending}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MyList() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<Item> | null>(null);
  const items = useQuery({
    queryKey: ["items"],
    queryFn: async () => {
      const { data, error } = await supabase.from("checklist_items").select("*").neq("status", "archived").order("priority", { ascending: false }).order("created_at");
      if (error) throw error;
      return data as Item[];
    },
  });
  const archive = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("checklist_items").update({ status: "archived", updated_at: new Date().toISOString() }).eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });

  const all = items.data ?? [];
  return (
    <div className="space-y-5">
      <Button variant="outline" className="h-11 w-full" onClick={() => setEditing({ kind: "goal", priority: 3 })}><Plus className="mr-2 h-4 w-4" /> Add an item yourself</Button>
      {items.isLoading && <p className="text-muted-foreground">Loading…</p>}
      {!items.isLoading && !all.length && <p className="text-center text-sm text-muted-foreground">Your checklist is empty. The Coach tab will help you build it in a few minutes.</p>}
      {KIND_GROUPS.map((g) => {
        const list = all.filter((i) => i.kind === g.kind);
        if (!list.length) return null;
        return (
          <section key={g.kind}>
            <h2 className="text-lg font-semibold">{g.label}</h2>
            <p className="mb-2 text-xs text-muted-foreground">{g.hint}</p>
            <ul className="space-y-2">
              {list.map((i) => (
                <li key={i.id} className="flex items-start gap-2 rounded-lg border bg-card p-3 shadow-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{i.title}</p>
                    {i.detail && <p className="mt-0.5 text-sm text-muted-foreground">{i.detail}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">{"●".repeat(i.priority)}{"○".repeat(5 - i.priority)}{i.source === "coach" ? " · from coach" : ""}</p>
                  </div>
                  <button className="p-2 text-muted-foreground hover:text-foreground" aria-label={`Edit ${i.title}`} onClick={() => setEditing(i)}><Pencil className="h-4 w-4" /></button>
                  <button className="p-2 text-muted-foreground hover:text-destructive" aria-label={`Archive ${i.title}`} onClick={() => archive.mutate(i.id)}><Archive className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <ItemEditor item={editing} open={!!editing} onClose={() => setEditing(null)} />
    </div>
  );
}

export default function Checklist() {
  const { user, loading } = useAuth();
  return (
    <div>
      <PageHeader title="Stoic's Checklist" subtitle="Your values, goals, and what is and isn't in your control." />
      {loading ? null : !user ? (
        <SignInPrompt what="Build your personal Stoic checklist with an AI coach." />
      ) : (
        <Tabs defaultValue="coach" className="px-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="coach"><Sparkles className="mr-1.5 h-4 w-4" /> Coach</TabsTrigger>
            <TabsTrigger value="list">My checklist</TabsTrigger>
          </TabsList>
          <TabsContent value="coach"><Coach /></TabsContent>
          <TabsContent value="list"><MyList /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}
