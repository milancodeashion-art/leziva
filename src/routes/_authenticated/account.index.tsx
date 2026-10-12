import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  getMe,
  getDeletionRequests,
  requestDataDeletion,
} from "@/features/account/account.functions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/account/")({
  head: () => ({
    meta: [
      { title: "Your account — LEZIVA" },
      { name: "description", content: "Manage your LEZIVA account, sessions and privacy." },
      { property: "og:title", content: "Your account — LEZIVA" },
      { property: "og:description", content: "Manage your LEZIVA account, sessions and privacy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Account,
});

function Account() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const me = useServerFn(getMe);
  const listDeletion = useServerFn(getDeletionRequests);
  const reqDeletion = useServerFn(requestDataDeletion);
  const [busy, setBusy] = useState(false);

  const meQ = useQuery({ queryKey: ["me"], queryFn: () => me() });
  const delQ = useQuery({ queryKey: ["deletion-requests"], queryFn: () => listDeletion() });

  async function signOut(scope: "local" | "global") {
    await supabase.auth.signOut({ scope });
    qc.clear();
    navigate({ to: "/" });
  }

  async function onDeletion() {
    if (!confirm("Request deletion of your account data? Our team will review it.")) return;
    setBusy(true);
    const res = await reqDeletion({ data: {} });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Request received.");
    delQ.refetch();
  }

  const data = meQ.data?.ok ? meQ.data.data : null;
  const openReq = delQ.data?.ok
    ? delQ.data.data.find((r) => r.status === "pending" || r.status === "in_review")
    : undefined;

  return (
    <main className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-content items-center justify-between px-6 py-6">
        <Link to="/" className="wordmark text-xl">
          LEZIVA
        </Link>
        <Button variant="ghost" onClick={() => signOut("local")}>
          Sign out
        </Button>
      </header>
      <section className="mx-auto max-w-prose px-6 py-10">
        <p className="eyebrow">Account</p>
        <h1 className="mt-3 text-5xl">{data?.profile.display_name || "Hello"}</h1>
        <div className="rule-coral mt-6" />

        {meQ.isLoading && <Skeleton className="mt-8 h-24 w-full" />}
        {meQ.isError || (meQ.data && !meQ.data.ok) ? (
          <p role="alert" className="mt-8 text-sm text-destructive">
            We couldn't load your account. Please refresh.
          </p>
        ) : null}
        {data && (
          <dl className="mt-8 grid grid-cols-[8rem_1fr] gap-y-3 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd>{data.profile.email}</dd>
            <dt className="text-muted-foreground">Verified</dt>
            <dd>{data.profile.email_verified_at ? "Yes" : "Not yet"}</dd>
            <dt className="text-muted-foreground">Member since</dt>
            <dd>{new Date(data.profile.created_at).toLocaleDateString("en-IN")}</dd>
            <dt className="text-muted-foreground">Access</dt>
            <dd className="capitalize">{data.roles.map((r) => r.replace("_", " ")).join(", ")}</dd>
          </dl>
        )}

        <div className="mt-12 space-y-4 border-t pt-8">
          <h2 className="text-2xl">Security</h2>
          <p className="text-sm text-muted-foreground">
            Sign out of LEZIVA on every device, including this one.
          </p>
          <Button variant="outline" onClick={() => signOut("global")}>
            Sign out everywhere
          </Button>
        </div>

        <div className="mt-12 space-y-4 border-t pt-8">
          <h2 className="text-2xl">Privacy</h2>
          {openReq ? (
            <p className="text-sm">
              Your data deletion request is <strong>{openReq.status.replace("_", " ")}</strong>{" "}
              (submitted {new Date(openReq.created_at).toLocaleDateString("en-IN")}).
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                You can ask us to delete your personal data. Records we must keep by law (such as
                invoices) are retained.
              </p>
              <Button variant="outline" onClick={onDeletion} disabled={busy}>
                {busy ? "Submitting…" : "Request data deletion"}
              </Button>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
