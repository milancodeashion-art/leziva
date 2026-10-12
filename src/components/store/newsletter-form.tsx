import { useServerFn } from "@tanstack/react-start";
import { useId, useState, type FormEvent } from "react";
import { z } from "zod";
import {
  NEWSLETTER_CONSENT,
  subscribeNewsletter,
} from "@/features/newsletter/newsletter.functions";
import { cn } from "@/lib/utils";

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; msg: string }
  | { kind: "error"; msg: string };

export function NewsletterForm({ tone = "light" }: { tone?: "light" | "dark" }) {
  const id = useId();
  const subscribe = useServerFn(subscribeNewsletter);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = z.string().trim().toLowerCase().email().max(254).safeParse(fd.get("email"));
    if (!email.success)
      return setStatus({ kind: "error", msg: "Please enter a valid email address." });
    if (fd.get("consent") !== "on")
      return setStatus({ kind: "error", msg: "Please tick the box to agree to emails." });
    setStatus({ kind: "loading" });
    try {
      const res = await subscribe({ data: { email: email.data, consent: true } });
      if (!res.ok) return setStatus({ kind: "error", msg: res.error.message });
      setStatus({
        kind: "ok",
        msg: res.data.alreadySubscribed
          ? "You're already on our list — thank you."
          : "Thank you. You're subscribed.",
      });
    } catch {
      setStatus({ kind: "error", msg: "Something went wrong. Please try again." });
    }
  }

  const dark = tone === "dark";
  return (
    <form onSubmit={onSubmit} noValidate className="max-w-sm">
      <label
        htmlFor={`${id}-email`}
        className="text-[0.7rem] uppercase tracking-[0.24em] opacity-80"
      >
        Newsletter
      </label>
      <div
        className={cn(
          "mt-3 flex border-b",
          dark ? "border-surface-ink-foreground/50" : "border-foreground/40",
        )}
      >
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="Your email"
          className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:opacity-60"
        />
        <button
          type="submit"
          disabled={status.kind === "loading"}
          className="px-2 text-[0.7rem] uppercase tracking-[0.2em] disabled:opacity-50"
        >
          {status.kind === "loading" ? "Joining…" : "Join"}
        </button>
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs opacity-80">
        <input type="checkbox" name="consent" className="mt-0.5 accent-current" />
        <span>{NEWSLETTER_CONSENT}</span>
      </label>
      <p
        aria-live="polite"
        className={cn(
          "mt-3 min-h-5 text-xs",
          status.kind === "error" && (dark ? "text-accent" : "text-destructive"),
        )}
      >
        {status.kind === "ok" || status.kind === "error" ? status.msg : ""}
      </p>
    </form>
  );
}
