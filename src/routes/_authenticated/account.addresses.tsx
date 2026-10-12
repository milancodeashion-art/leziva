import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  deleteAddress,
  listAddresses,
  saveAddress,
} from "@/features/addresses/addresses.functions";
import { addressSchema, INDIAN_STATES } from "@/features/addresses/schemas";
import { useSession } from "@/features/auth/auth-context";
import { AccountShell } from "@/components/store/account-nav";
import { ErrorState } from "@/components/store/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/account/addresses")({
  head: () => ({
    meta: [
      { title: "Addresses — LEZIVA" },
      { name: "description", content: "Manage your saved delivery addresses." },
      { property: "og:title", content: "Addresses — LEZIVA" },
      { property: "og:description", content: "Manage your saved delivery addresses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Addresses,
});

type Addr = Awaited<ReturnType<typeof listAddresses>>[number];

function Addresses() {
  const { session } = useSession();
  const qc = useQueryClient();
  const list = useServerFn(listAddresses);
  const save = useServerFn(saveAddress);
  const del = useServerFn(deleteAddress);
  const q = useQuery({
    queryKey: ["addresses", session?.user.id],
    queryFn: () => list(),
    enabled: !!session,
  });
  const [editing, setEditing] = useState<Addr | "new" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const parsed = addressSchema.safeParse({
      fullName: fd.get("fullName"),
      phone: fd.get("phone"),
      line1: fd.get("line1"),
      line2: fd.get("line2") ?? "",
      city: fd.get("city"),
      state: fd.get("state"),
      pincode: fd.get("pincode"),
      isDefault: fd.get("isDefault") === "on",
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    const res = await save({
      data: { ...parsed.data, ...(editing && editing !== "new" ? { id: editing.id } : {}) },
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Address saved");
    setEditing(null);
    qc.invalidateQueries({ queryKey: ["addresses"] });
  }

  async function onDelete(id: string) {
    if (!confirm("Remove this address?")) return;
    const res = await del({ data: { id } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Address removed");
    qc.invalidateQueries({ queryKey: ["addresses"] });
  }

  const e = editing && editing !== "new" ? editing : null;
  return (
    <AccountShell title="Addresses">
      {q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <>
          {editing === null && (
            <>
              {q.data.length === 0 && (
                <p className="text-sm text-muted-foreground">You haven't saved an address yet.</p>
              )}
              <ul className="grid gap-4 sm:grid-cols-2">
                {q.data.map((a) => (
                  <li key={a.id} className="border p-5 text-sm">
                    <p className="font-medium">
                      {a.full_name}
                      {a.is_default && (
                        <span className="ml-2 text-xs text-accent-strong">Default</span>
                      )}
                    </p>
                    <p className="mt-2 text-muted-foreground">
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}
                      <br />
                      {a.city}, {a.state} {a.pincode}
                      <br />
                      {a.phone}
                    </p>
                    <div className="mt-4 flex gap-4 text-xs uppercase tracking-[0.14em]">
                      <button
                        onClick={() => setEditing(a)}
                        className="underline-offset-4 hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => onDelete(a.id)}
                        className="text-destructive underline-offset-4 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <Button variant="outline" className="mt-6" onClick={() => setEditing("new")}>
                Add address
              </Button>
            </>
          )}
          {editing !== null && (
            <form onSubmit={onSubmit} noValidate className="grid max-w-xl gap-4 sm:grid-cols-2">
              <Field
                name="fullName"
                label="Full name"
                def={e?.full_name}
                err={errors["fullName"]}
                auto="name"
                span
              />
              <Field
                name="phone"
                label="Mobile number"
                def={e?.phone}
                err={errors["phone"]}
                auto="tel-national"
                inputMode="numeric"
              />
              <Field
                name="pincode"
                label="PIN code"
                def={e?.pincode}
                err={errors["pincode"]}
                auto="postal-code"
                inputMode="numeric"
              />
              <Field
                name="line1"
                label="House, street, area"
                def={e?.line1}
                err={errors["line1"]}
                auto="address-line1"
                span
              />
              <Field
                name="line2"
                label="Landmark (optional)"
                def={e?.line2 ?? ""}
                err={errors["line2"]}
                auto="address-line2"
                span
              />
              <Field
                name="city"
                label="City"
                def={e?.city}
                err={errors["city"]}
                auto="address-level2"
              />
              <div className="space-y-1.5">
                <Label htmlFor="state">State</Label>
                <select
                  id="state"
                  name="state"
                  defaultValue={e?.state ?? ""}
                  aria-invalid={!!errors["state"]}
                  className="h-11 w-full border border-input bg-transparent px-3 text-sm"
                >
                  <option value="" disabled>
                    Choose
                  </option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                {errors["state"] && <p className="text-xs text-destructive">{errors["state"]}</p>}
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  name="isDefault"
                  defaultChecked={e?.is_default}
                  className="accent-primary"
                />{" "}
                Make this my default address
              </label>
              <div className="flex gap-3 sm:col-span-2">
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save address"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditing(null);
                    setErrors({});
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </AccountShell>
  );
}

function Field({
  name,
  label,
  def,
  err,
  auto,
  span,
  inputMode,
}: {
  name: string;
  label: string;
  def?: string | null | undefined;
  err?: string | undefined;
  auto?: string;
  span?: boolean;
  inputMode?: "numeric";
}) {
  return (
    <div className={span ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        defaultValue={def ?? ""}
        autoComplete={auto}
        inputMode={inputMode}
        aria-invalid={!!err}
        aria-describedby={err ? `${name}-err` : undefined}
        className="h-11"
      />
      {err && (
        <p id={`${name}-err`} className="text-xs text-destructive">
          {err}
        </p>
      )}
    </div>
  );
}
