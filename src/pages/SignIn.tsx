import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { supabase, supabaseConfigured } from "@/lib/supabase";

export default function SignIn() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) nav("/", { replace: true }); }, [user, nav]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseConfigured) { toast.error("This build has no backend configured."); return; }
    setBusy(true);
    const { data, error } = mode === "in"
      ? await supabase.auth.signInWithPassword({ email, password: pw })
      : await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin + import.meta.env.BASE_URL } });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (mode === "up" && !data.session) toast.success("Check your email to confirm your account.");
  };

  return (
    <div className="px-4 pt-4">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Back</Link>
      <div className="mt-6 text-center">
        <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="mx-auto h-20 w-20 rounded-2xl shadow" />
        <h1 className="mt-3 text-2xl font-semibold">Stoic's Toolkit</h1>
        <p className="quote mt-1 text-muted-foreground">“Begin the morning by saying to thyself…”</p>
      </div>
      <Tabs value={mode} onValueChange={(v) => setMode(v as "in" | "up")} className="mt-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="in">Sign in</TabsTrigger>
          <TabsTrigger value="up">Create account</TabsTrigger>
        </TabsList>
      </Tabs>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div><Label htmlFor="em">Email</Label><Input id="em" type="email" autoComplete="email" required className="h-12" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><Label htmlFor="pw">Password</Label><Input id="pw" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={8} required className="h-12" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>{busy ? "…" : mode === "in" ? "Sign in" : "Create free account"}</Button>
      </form>
      {mode === "in" && (
        <button type="button" className="mt-3 w-full text-center text-sm text-bronze underline-offset-2 hover:underline" disabled={busy}
          onClick={async () => {
            if (!email) { toast.error("Enter your email address first."); return; }
            setBusy(true);
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + import.meta.env.BASE_URL });
            setBusy(false);
            if (error) toast.error(error.message); else toast.success("If that address has an account, a reset link is on its way.");
          }}>
          Forgot your password?
        </button>
      )}
      <p className="mt-4 text-center text-xs text-muted-foreground">Free, no ads, no tracking. Your data is private to your account.</p>
    </div>
  );
}
