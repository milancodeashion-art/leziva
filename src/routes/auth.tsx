import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { guardAuthAttempt } from "@/features/auth/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const search = z.object({
  next: z.string().optional(),
  mode: z.enum(["signin", "signup", "forgot"]).optional().catch(undefined),
});
const safeNext = (n?: string) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/account");

export const Route = createFileRoute("/auth")({
  validateSearch: search,
  head: () => ({
    meta: [
      { title: "Sign in — LEZIVA" },
      { name: "description", content: "Sign in or create your LEZIVA account." },
      { property: "og:title", content: "Sign in — LEZIVA" },
      { property: "og:description", content: "Sign in or create your LEZIVA account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";
const emailSchema = z.string().trim().toLowerCase().email().max(254);
const passwordSchema = z.string().min(10, "Use at least 10 characters").max(128);

function AuthPage() {
  const { next, mode: initialMode } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(initialMode ?? "signin");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);
    const form = new FormData(e.currentTarget);
    const email = emailSchema.safeParse(form.get("email"));
    if (!email.success) {
      toast.error("Enter a valid email address.");
      return;
    }
    const action = mode === "signin" ? "login" : mode === "signup" ? "register" : "password_reset";
    setBusy(true);
    try {
      const guard = await guardAuthAttempt({ data: { action, email: email.data } });
      if (!guard.ok) {
        toast.error(guard.error.message);
        return;
      }

      if (mode === "forgot") {
        await supabase.auth.resetPasswordForEmail(email.data, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        // Same message whether or not the account exists.
        setNotice("If an account exists for that email, a reset link is on its way.");
        return;
      }
      const pw = passwordSchema.safeParse(form.get("password"));
      if (!pw.success) {
        toast.error(pw.error.issues[0]?.message ?? "Invalid password");
        return;
      }

      if (mode === "signup") {
        const name = String(form.get("name") ?? "")
          .trim()
          .slice(0, 80);
        const { error } = await supabase.auth.signUp({
          email: email.data,
          password: pw.data,
          options: {
            emailRedirectTo: `${window.location.origin}/account`,
            data: { display_name: name || null },
          },
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        setNotice("Check your inbox to verify your email, then sign in.");
        setMode("signin");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: email.data,
        password: pw.data,
      });
      if (error) {
        toast.error("Email or password is incorrect, or email not yet verified.");
        return;
      }
      navigate({ to: safeNext(next) });
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error("Google sign-in failed.");
      return;
    }
    if (result.redirected) return;
    navigate({ to: safeNext(next) });
  }

  const title =
    mode === "signin"
      ? "Welcome back"
      : mode === "signup"
        ? "Create your account"
        : "Reset password";

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-6 py-16">
      <div className="w-full max-w-sm">
        <Link to="/" className="wordmark block text-center text-2xl">
          LEZIVA
        </Link>
        <h1 className="mt-10 text-center text-4xl">{title}</h1>
        <div className="rule-coral mx-auto mt-5" />

        {notice && (
          <p role="status" className="mt-6 border bg-card p-3 text-sm text-card-foreground">
            {notice}
          </p>
        )}

        <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
          {mode === "signup" && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Name (optional)</Label>
              <Input id="name" name="name" maxLength={80} autoComplete="name" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
            />
          </div>
          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                minLength={10}
                maxLength={128}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
              />
            </div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
          </Button>
        </form>

        {mode !== "forgot" && (
          <>
            <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> or{" "}
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button type="button" variant="outline" className="w-full" onClick={google}>
              Continue with Google
            </Button>
          </>
        )}

        <div className="mt-8 flex flex-col items-center gap-2 text-sm">
          {mode === "signin" && (
            <>
              <button
                type="button"
                className="underline-offset-4 hover:underline"
                onClick={() => setMode("signup")}
              >
                New to LEZIVA? Create an account
              </button>
              <button
                type="button"
                className="text-muted-foreground underline-offset-4 hover:underline"
                onClick={() => setMode("forgot")}
              >
                Forgot password?
              </button>
            </>
          )}
          {mode !== "signin" && (
            <button
              type="button"
              className="underline-offset-4 hover:underline"
              onClick={() => setMode("signin")}
            >
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
