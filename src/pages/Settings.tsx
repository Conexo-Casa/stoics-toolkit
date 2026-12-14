import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { Bell, CalendarDays, Github, Heart, LogOut, Moon, Smartphone, Sun, User } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { callFn, supabase } from "@/lib/supabase";

const REPO = "https://github.com/Conexo-Casa/stoics-toolkit";

function Card({ id, title, icon: Icon, children }: { id?: string; title: string; icon: typeof Bell; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-xl border bg-card p-4 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Icon className="h-5 w-5 text-bronze" /> {title}</h2>
      {children}
    </section>
  );
}

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

function Reminders({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const profile = useQuery({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
      if (error) throw error;
      return data as { timezone: string; reminder_time: string; reminders_enabled: boolean; display_name: string | null };
    },
  });
  const [time, setTime] = useState("07:00");
  const [tz, setTz] = useState("");
  useEffect(() => { if (profile.data) { setTime(profile.data.reminder_time.slice(0, 5)); setTz(profile.data.timezone); } }, [profile.data]);

  const update = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      const { error } = await supabase.from("profiles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile", userId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const enable = useMutation({
    mutationFn: async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error(isIOS() && !isStandalone() ? "On iPhone, first add this app to your Home Screen (Share → Add to Home Screen), then open it from there." : "This browser doesn't support notifications.");
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error("Notifications are blocked. Allow them in your browser settings.");
      const { key } = await callFn<{ key: string }>("push", { action: "vapid" });
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
      const j = sub.toJSON();
      const { error } = await supabase.from("push_subscriptions").upsert({ user_id: userId, endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth }, { onConflict: "endpoint" });
      if (error) throw error;
      await update.mutateAsync({ reminders_enabled: true, timezone: tz || Intl.DateTimeFormat().resolvedOptions().timeZone });
    },
    onSuccess: () => toast.success("Daily reminders are on"),
    onError: (e: Error) => toast.error(e.message),
  });

  const test = useMutation({ mutationFn: () => callFn("push", { action: "test" }), onSuccess: () => toast("Test sent. It should arrive in a few seconds."), onError: (e: Error) => toast.error(e.message) });

  if (!profile.data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const on = profile.data.reminders_enabled;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div><p className="font-medium">Morning reminder</p><p className="text-sm text-muted-foreground">Your plan, focus virtue and a quote, every day.</p></div>
        <Switch checked={on} disabled={enable.isPending} aria-label="Daily reminder" onCheckedChange={(v) => (v ? enable.mutate() : update.mutate({ reminders_enabled: false }))} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label htmlFor="rt">Time</Label><Input id="rt" type="time" className="h-11" value={time} onChange={(e) => setTime(e.target.value)} onBlur={() => time !== profile.data!.reminder_time.slice(0, 5) && update.mutate({ reminder_time: time })} /></div>
        <div><Label htmlFor="tz">Time zone</Label><Input id="tz" className="h-11" value={tz} onChange={(e) => setTz(e.target.value)} onBlur={() => tz !== profile.data!.timezone && update.mutate({ timezone: tz })} /></div>
      </div>
      {on && <Button variant="outline" size="sm" onClick={() => test.mutate()} disabled={test.isPending}>Send a test notification</Button>}
      {isIOS() && !isStandalone() && <p className="flex gap-2 text-xs text-muted-foreground"><Smartphone className="h-4 w-4 shrink-0" />On iPhone, reminders work after you add the app to your Home Screen (Share → Add to Home Screen).</p>}
    </div>
  );
}

type CalStatus = { connected: boolean; kind?: "caldav" | "ics"; writable?: boolean; url?: string; username?: string };

function GoogleCalendarForm({ onSaved }: { onSaved: () => void }) {
  const [url, setUrl] = useState("");
  const save = useMutation({
    mutationFn: () => callFn<{ name: string }>("calendar", { action: "save", kind: "ics", url }),
    onSuccess: (r) => { toast.success(`Connected to “${r.name}”`); setUrl(""); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <p className="text-sm text-muted-foreground">Your plan will include your Google appointments. Google only lets apps <em>read</em> this way, so new tasks are added with an “Open in Google Calendar” button.</p>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm">
        <li>On a computer, open <a className="text-bronze underline" href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noopener noreferrer">Google Calendar settings</a>. (The phone app doesn't show this option.)</li>
        <li>On the left, under <span className="font-medium">Settings for my calendars</span>, click your calendar.</li>
        <li>Choose <span className="font-medium">Integrate calendar</span>, then copy the <span className="font-medium">Secret address in iCal format</span>.</li>
        <li>Paste it below.</li>
      </ol>
      <div><Label htmlFor="gu">Secret address in iCal format</Label><Input id="gu" className="h-11" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://calendar.google.com/calendar/ical/…/private-…/basic.ics" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
      <p className="text-xs text-muted-foreground">Keep this address private: anyone who has it can see your calendar. We store it encrypted. If you ever share it by mistake, use “Reset” next to it in Google and connect again. Work or school accounts may have this option turned off.</p>
      <Button type="submit" className="h-11 w-full" disabled={save.isPending || !url}>{save.isPending ? "Checking the calendar…" : "Connect Google Calendar"}</Button>
    </form>
  );
}

function CalDavForm({ onSaved }: { onSaved: () => void }) {
  const [f, setF] = useState({ url: "", username: "", password: "" });
  const save = useMutation({
    mutationFn: () => callFn<{ name: string }>("calendar", { action: "save", kind: "caldav", ...f }),
    onSuccess: (r) => { toast.success(`Connected to “${r.name}”`); setF({ url: "", username: "", password: "" }); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <p className="text-sm text-muted-foreground">Works with any CalDAV calendar: Nextcloud, Fastmail, iCloud, mailcow/SOGo, Radicale. Use an <em>app password</em> where your provider offers one. It's stored encrypted and used only to read and add events.</p>
      <div><Label htmlFor="cu">Calendar URL</Label><Input id="cu" className="h-11" inputMode="url" placeholder="https://cloud.example.com/remote.php/dav/calendars/me/personal/" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
      <div><Label htmlFor="cn">Username</Label><Input id="cn" className="h-11" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></div>
      <div><Label htmlFor="cp">App password</Label><Input id="cp" className="h-11" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
      <Button type="submit" className="h-11 w-full" disabled={save.isPending || !f.url || !f.username || !f.password}>{save.isPending ? "Testing connection…" : "Connect calendar"}</Button>
    </form>
  );
}

function Calendar() {
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["cal"], queryFn: () => callFn<CalStatus>("calendar", { action: "status" }) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["cal"] }); qc.invalidateQueries({ queryKey: ["plan"] }); };
  const remove = useMutation({ mutationFn: () => callFn("calendar", { action: "remove" }), onSuccess: refresh });

  if (status.isLoading) return <p className="text-sm text-muted-foreground">Checking…</p>;
  if (status.data?.connected) return (
    <div className="space-y-2 text-sm">
      {status.data.kind === "ics" ? (
        <>
          <p>Connected to <span className="font-medium">{status.data.url}</span> (read-only)</p>
          <p className="text-muted-foreground">Your plan includes your appointments. To add a task, use “Add to calendar” on Today; it opens Google Calendar with the details filled in.</p>
        </>
      ) : (
        <>
          <p>Connected as <span className="font-medium">{status.data.username}</span></p>
          <p className="break-all text-muted-foreground">{status.data.url}</p>
        </>
      )}
      <Button variant="outline" size="sm" onClick={() => remove.mutate()}>Disconnect</Button>
    </div>
  );
  return (
    <Tabs defaultValue="google">
      <TabsList className="mb-3 grid w-full grid-cols-2">
        <TabsTrigger value="google">Google Calendar</TabsTrigger>
        <TabsTrigger value="caldav">Other (CalDAV)</TabsTrigger>
      </TabsList>
      <TabsContent value="google"><GoogleCalendarForm onSaved={refresh} /></TabsContent>
      <TabsContent value="caldav"><CalDavForm onSaved={refresh} /></TabsContent>
    </Tabs>
  );
}

export default function Settings() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  useEffect(() => { if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); }, []);
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="space-y-4 px-4 pb-4">
        <Card title="Account" icon={User}>
          {user ? (
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm">{user.email}</p>
              <Button variant="outline" size="sm" onClick={() => signOut()}><LogOut className="mr-1.5 h-4 w-4" /> Sign out</Button>
            </div>
          ) : <Button asChild className="h-11 w-full"><Link to="/signin">Sign in or create an account</Link></Button>}
        </Card>
        {user && <Card title="Daily reminders" icon={Bell}><Reminders userId={user.id} /></Card>}
        {user && <Card id="calendar" title="Calendar" icon={CalendarDays}><Calendar /></Card>}
        <Card title="Appearance" icon={theme === "dark" ? Moon : Sun}>
          <div className="grid grid-cols-3 gap-2">
            {["light", "dark", "system"].map((t) => <Button key={t} variant={theme === t ? "default" : "outline"} className="capitalize" onClick={() => setTheme(t)}>{t}</Button>)}
          </div>
        </Card>
        <Card title="About" icon={Heart}>
          <div className="space-y-2 text-sm">
            <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Stoic's Toolkit — Applied Stoicism" className="mb-3 w-full max-w-xs dark:hidden" />
            <img src={`${import.meta.env.BASE_URL}logo-dark.svg`} alt="Stoic's Toolkit — Applied Stoicism" className="mb-3 hidden w-full max-w-xs dark:block" />
            <p><span className="font-serif text-base">Stoic's Toolkit</span> is free and open source, made by <a className="text-bronze underline" href="https://conexo.casa" target="_blank" rel="noopener noreferrer">Conexo Casa</a>, an Arizona 501(c)(3) nonprofit.</p>
            <p className="text-muted-foreground">
              Version {__APP_VERSION__} ·{" "}
              <a className="text-bronze underline" href="https://github.com/Conexo-Casa/stoics-toolkit/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer">What's new</a>
            </p>
            <p className="text-muted-foreground">Licensed under the GNU AGPL v3. You may use, study, share and improve it. If you run a modified version for others, you must share your source.</p>
            <p className="text-muted-foreground">The AI assistant can make mistakes, and it isn't medical, legal or financial advice. Your checklist, plans and calendar settings are private to your account, and you can delete them at any time.</p>
            <a className="inline-flex items-center gap-1.5 text-bronze underline" href={REPO} target="_blank" rel="noopener noreferrer"><Github className="h-4 w-4" /> Source code on GitHub</a>
          </div>
        </Card>
      </div>
    </div>
  );
}
