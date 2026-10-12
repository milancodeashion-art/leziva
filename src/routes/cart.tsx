import { createFileRoute, Link } from "@tanstack/react-router";
import { CartLines } from "@/components/store/cart-drawer";
import { EmptyState } from "@/components/store/states";
import { useResolvedCart } from "@/features/cart/use-resolved-cart";
import { formatINR } from "@/lib/money";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "Your bag — LEZIVA" },
      { name: "description", content: "Review the pieces in your LEZIVA shopping bag." },
      { property: "og:title", content: "Your bag — LEZIVA" },
      { property: "og:description", content: "Review the pieces in your LEZIVA shopping bag." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { cart, data } = useResolvedCart();
  const empty = cart.hydrated && cart.items.length === 0;
  const blocked = data?.lines.some((l) => l.available === 0 || l.qty < l.requestedQty) ?? false;
  return (
    <main className="mx-auto max-w-content px-4 py-12 md:px-10">
      <h1 className="text-5xl">Your bag</h1>
      {empty ? (
        <EmptyState
          title="Your bag is empty"
          body="Discover sarees, kurtis and dresses made with care."
          action={
            <Button asChild variant="outline">
              <Link to="/shop">Start shopping</Link>
            </Button>
          }
        />
      ) : (
        <div className="mt-10 grid gap-12 lg:grid-cols-12">
          <section className="lg:col-span-8" aria-label="Bag items">
            <CartLines />
          </section>
          <aside className="h-fit border bg-card p-6 lg:col-span-4">
            <h2 className="text-2xl">Summary</h2>
            <dl className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="font-medium">{data ? formatINR(data.subtotalPaise) : "—"}</dd>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <dt>Shipping</dt>
                <dd>At checkout</dd>
              </div>
            </dl>
            <p className="mt-6 text-xs text-muted-foreground">
              Coupon codes can be applied at checkout.
            </p>
            {blocked ? (
              <Button size="lg" className="mt-6 w-full" disabled>
                Checkout
              </Button>
            ) : (
              <Button asChild size="lg" className="mt-6 w-full">
                <Link to="/checkout">Checkout</Link>
              </Button>
            )}
            {blocked && (
              <p className="mt-3 text-xs text-destructive">
                Some items need attention before checkout.
              </p>
            )}
            <Button asChild variant="ghost" className="mt-2 w-full">
              <Link to="/shop">Continue shopping</Link>
            </Button>
          </aside>
        </div>
      )}
    </main>
  );
}
