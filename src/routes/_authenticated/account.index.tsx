import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  getMe,
  getDeletionRequests,
  requestDataDeletion,
  updateDisplayName,
} from "@/features/account/account.functions";
import { AccountShell } from "@/components/store/account-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const rename = useServerFn(updateDisplayName);
  const listDeletion = useServerFn(getDeletionRequests);
  const reqDeletion = useServerFn(requestDataDeletion);
  const [busy, setBusy] = useState(false);

  const meQ = useQuery({ queryKey: ["me"], queryFn: () => me() });
  const delQ = useQuery({ queryKey: ["deletion-requests"], queryFn: () => listDeletion() });

  async function onRename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name || name.length > 80) {
      toast.error("Enter a name up to 80 characters.");
      return;
    }
    const res = await rename({ data: { displayName: name } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Name updated");
    qc.invalidateQueries({ queryKey: ["me"] });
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
    <AccountShell
      title={data?.profile.display_name ? `Hello, ${data.profile.display_name}` : "Your account"}
    >
      {meQ.isLoading && <Skeleton className="h-24 w-full" />}
      {(meQ.isError || (meQ.data && !meQ.data.ok)) && (
        <p role="alert" className="text-sm text-destructive">
          We couldn't load your account. Please refresh.
        </p>
      )}
      {data && (
        <>
          <dl className="grid grid-cols-[8rem_1fr] gap-y-3 text-sm">
            <dt className="text-muted-foreground">Email</dt>
            <dd>{data.profile.email}</dd>
            <dt className="text-muted-foreground">Verified</dt>
            <dd>{data.profile.email_verified_at ? "Yes" : "Not yet"}</dd>
            <dt className="text-muted-foreground">Member since</dt>
            <dd>{new Date(data.profile.created_at).toLocaleDateString("en-IN")}</dd>
          </dl>
          <form onSubmit={onRename} className="mt-10 flex max-w-md items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="name">Display name</Label>
              <Input
                id="name"
                name="name"
                maxLength={80}
                defaultValue={data.profile.display_name ?? ""}
                className="h-11"
              />
            </div>
            <Button type="submit" variant="outline">
              Save
            </Button>
          </form>
        </>
      )}

      <div className="mt-12 space-y-4 border-t pt-8">
        <h2 className="text-2xl">Security</h2>
        <p className="text-sm text-muted-foreground">
          Sign out of LEZIVA on every device, including this one.
        </p>
        <Button
          variant="outline"
          onClick={async () => {
            await supabase.auth.signOut({ scope: "global" });
            qc.clear();
            navigate({ to: "/" });
          }}
        >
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
    </AccountShell>
  );
}
