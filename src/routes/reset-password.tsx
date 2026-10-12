import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — LEZIVA" },
      { name: "description", content: "Set a new password for your LEZIVA account." },
      { property: "og:title", content: "Choose a new password — LEZIVA" },
      { property: "og:description", content: "Set a new password for your LEZIVA account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => data.session && setReady(true));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pw = String(new FormData(e.currentTarget).get("password") ?? "");
    if (pw.length < 10 || pw.length > 128) {
      toast.error("Use 10–128 characters.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) {
      setBusy(false);
      {
        toast.error(error.message);
        return;
      }
    }
    // Invalidate every other session after a password change.
    await supabase.auth.signOut({ scope: "others" });
    toast.success("Password updated.");
    navigate({ to: "/account" });
  }

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm">
        <Link to="/" className="wordmark block text-center text-2xl">
          LEZIVA
        </Link>
        <h1 className="mt-10 text-center text-4xl">New password</h1>
        {!ready ? (
          <p className="mt-8 text-center text-sm text-muted-foreground">
            Open this page from the reset link in your email. Links expire after a short time.{" "}
            <Link to="/auth" search={{}} className="underline">
              Request a new link
            </Link>
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">New password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                minLength={10}
                maxLength={128}
                required
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Saving…" : "Save password"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
