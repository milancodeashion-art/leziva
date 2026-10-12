import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AccountShell } from "@/components/store/account-nav";
import { EmptyState, ErrorState } from "@/components/store/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/features/auth/auth-context";
import { listMyOrders } from "@/features/orders/orders.functions";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/features/orders/order-labels";
import { formatINR } from "@/lib/money";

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
  component: Orders,
});

function Orders() {
  const { session } = useSession();
  const fetchOrders = useServerFn(listMyOrders);
  const q = useQuery({ queryKey: ["orders", session?.user.id], queryFn: () => fetchOrders() });
  return (
    <AccountShell title="Orders">
      {q.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState
          title="No orders yet"
          body="When you place an order, it will appear here with its status."
          action={
            <Button asChild variant="outline">
              <Link to="/shop">Start shopping</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y border">
          {q.data.map((o) => (
            <li key={o.orderNumber}>
              <Link
                to="/account/orders/$orderNumber"
                params={{ orderNumber: o.orderNumber }}
                className="flex flex-wrap items-center justify-between gap-3 p-5 hover:bg-card"
              >
                <span>
                  <span className="font-medium">{o.orderNumber}</span>
                  <span className="block text-xs text-muted-foreground">
                    {new Date(o.placedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })} · {o.itemCount} item
                    {o.itemCount === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="text-right text-sm">
                  {formatINR(o.totalPaise)}
                  <span className="block text-xs text-muted-foreground">
                    {ORDER_STATUS_LABEL[o.status]} · {PAYMENT_STATUS_LABEL[o.paymentStatus]}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AccountShell>
  );
}
