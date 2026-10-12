import { createFileRoute, Link } from "@tanstack/react-router";
import { AccountShell } from "@/components/store/account-nav";
import { EmptyState } from "@/components/store/states";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/account/orders")({
  head: () => ({
    meta: [
      { title: "Orders — LEZIVA" },
      { name: "description", content: "Your LEZIVA order history." },
      { property: "og:title", content: "Orders — LEZIVA" },
      { property: "og:description", content: "Your LEZIVA order history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AccountShell title="Orders">
      {/* Orders are created once checkout is live; there is nothing to list until then. */}
      <EmptyState
        title="No orders yet"
        body="When you place an order, it will appear here with its status and tracking."
        action={
          <Button asChild variant="outline">
            <Link to="/shop">Start shopping</Link>
          </Button>
        }
      />
    </AccountShell>
  ),
});
