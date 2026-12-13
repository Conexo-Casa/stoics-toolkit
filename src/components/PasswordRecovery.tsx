import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";

/**
 * Opens when the user arrives from a password-reset email. Supabase signs them
 * in with a recovery session and fires PASSWORD_RECOVERY; we then ask for the
 * new password.
 */
export function PasswordRecovery() {
  const [open, setOpen] = useState(() => location.hash.includes("type=recovery"));
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") setOpen(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) return toast.error("Use at least 8 characters.");
    if (pw !== pw2) return toast.error("The two passwords don't match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Password updated. You're signed in.");
    setOpen(false);
    history.replaceState(null, "", location.pathname);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <form onSubmit={save}>
          <DialogHeader>
            <DialogTitle>Choose a new password</DialogTitle>
            <DialogDescription>You followed a password-reset link. Set your new password below.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-3">
            <div><Label htmlFor="np">New password</Label><Input id="np" type="password" autoComplete="new-password" minLength={8} required className="h-12" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
            <div><Label htmlFor="np2">Repeat it</Label><Input id="np2" type="password" autoComplete="new-password" minLength={8} required className="h-12" value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          </div>
          <DialogFooter><Button type="submit" className="h-12 w-full" disabled={busy}>{busy ? "Saving…" : "Save new password"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
