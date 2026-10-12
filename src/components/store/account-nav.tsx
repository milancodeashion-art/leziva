import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const links = [
  { to: "/account", label: "Overview" },
  { to: "/account/orders", label: "Orders" },
  { to: "/account/addresses", label: "Addresses" },
  { to: "/wishlist", label: "Wishlist" },
] as const;

export function AccountShell({ title, children }: { title: string; children: React.ReactNode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  return (
    <main className="mx-auto grid max-w-content gap-10 px-4 py-12 md:grid-cols-12 md:px-10">
      <aside className="md:col-span-3">
        <p className="eyebrow">Account</p>
        <nav aria-label="Account" className="mt-4">
          <ul className="flex gap-5 overflow-x-auto text-sm md:flex-col md:gap-3">
            {links.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  activeOptions={{ exact: true }}
                  className="whitespace-nowrap data-[status=active]:text-primary data-[status=active]:underline underline-offset-4"
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <button
                className="whitespace-nowrap text-muted-foreground hover:text-foreground"
                onClick={async () => {
                  await supabase.auth.signOut();
                  qc.clear();
                  navigate({ to: "/" });
                }}
              >
                Sign out
              </button>
            </li>
          </ul>
        </nav>
      </aside>
      <section className="md:col-span-9">
        <h1 className="text-5xl">{title}</h1>
        <div className="rule-coral mt-6" />
        <div className="mt-8">{children}</div>
      </section>
    </main>
  );
}
