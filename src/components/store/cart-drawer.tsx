import { Link } from "@tanstack/react-router";
import { Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { useResolvedCart } from "@/features/cart/use-resolved-cart";
import { MAX_QTY_PER_LINE } from "@/features/cart/cart.types";
import type { ApiResult } from "@/lib/errors";
import { formatINR } from "@/lib/money";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

export function CartLines({ compact }: { compact?: boolean }) {
  const { cart, data, isLoading, isError, refetch } = useResolvedCart();
  if (!cart.hydrated || (isLoading && !data)) {
    return (
      <div className="space-y-4">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="py-10 text-center text-sm">
        We couldn't load your bag.{" "}
        <button className="underline" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  }
  const lines = data?.lines ?? [];
  if (lines.length === 0) return null;
  return (
    <ul className="divide-y">
      {lines.map((l) => (
        <li key={l.variantId} className="flex gap-4 py-5">
          <Link
            to="/products/$slug"
            params={{ slug: l.productSlug }}
            onClick={() => cart.setOpen(false)}
            className="shrink-0"
          >
            {l.imageUrl && (
              <img
                src={l.imageUrl}
                alt={l.imageAlt}
                width={96}
                height={120}
                loading="lazy"
                className={compact ? "h-28 w-22 object-cover" : "h-36 w-28 object-cover"}
              />
            )}
          </Link>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex justify-between gap-3">
              <Link
                to="/products/$slug"
                params={{ slug: l.productSlug }}
                onClick={() => cart.setOpen(false)}
                className="font-display text-lg leading-tight"
              >
                {l.name}
              </Link>
              <button
                aria-label={`Remove ${l.name}`}
                disabled={cart.pending}
                onClick={() => notify(cart.remove(l.variantId))}
                className="grid size-8 place-items-center rounded-full hover:bg-secondary"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {l.color} · {l.size}
            </p>
            {l.issue === "unavailable" ? (
              <p className="mt-2 text-xs text-destructive">
                No longer available — please remove this item.
              </p>
            ) : l.issue === "out_of_stock" ? (
              <p className="mt-2 text-xs text-destructive">Sold out — please remove this item.</p>
            ) : l.issue === "insufficient_stock" ? (
              <p className="mt-2 text-xs text-destructive">Only {l.available} available.</p>
            ) : null}
            {l.priceChanged && l.previousUnitPricePaise !== null && (
              <p className="mt-1 text-xs text-muted-foreground">
                Price updated from {formatINR(l.previousUnitPricePaise)} to{" "}
                {formatINR(l.unitPricePaise)}.
              </p>
            )}
            <div className="mt-auto flex items-center justify-between pt-3">
              <div
                className="flex items-center border"
                role="group"
                aria-label={`Quantity for ${l.name}`}
              >
                <button
                  className="grid size-9 place-items-center disabled:opacity-40"
                  aria-label="Decrease quantity"
                  disabled={l.requestedQty <= 1 || cart.pending}
                  onClick={() => notify(cart.setQty(l.variantId, l.requestedQty - 1))}
                >
                  <Minus className="size-3.5" />
                </button>
                <span className="w-8 text-center text-sm" aria-live="polite">
                  {l.requestedQty}
                </span>
                <button
                  className="grid size-9 place-items-center disabled:opacity-40"
                  aria-label="Increase quantity"
                  disabled={
                    cart.pending || l.requestedQty >= Math.min(l.available, MAX_QTY_PER_LINE)
                  }
                  onClick={() => notify(cart.setQty(l.variantId, l.requestedQty + 1))}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
              <span className="text-sm font-medium">{formatINR(l.lineTotalPaise)}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function notify(p: Promise<ApiResult<unknown>>) {
  p.then((r) => {
    if (!r.ok) toast.error(r.error.message);
  }).catch(() => toast.error("We couldn't update your bag. Please try again."));
}

export function CartDrawer() {
  const { cart, data } = useResolvedCart();
  const empty = cart.hydrated && cart.items.length === 0;
  return (
    <Sheet open={cart.open} onOpenChange={cart.setOpen}>
      <SheetContent side="right" className="flex w-full flex-col bg-background sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl font-normal">Your bag</SheetTitle>
          <SheetDescription className="sr-only">Items in your shopping bag</SheetDescription>
        </SheetHeader>
        <div className="-mx-6 flex-1 overflow-y-auto px-6">
          {empty ? (
            <div className="py-16 text-center">
              <p className="font-display text-2xl">Your bag is empty</p>
              <Button
                asChild
                variant="outline"
                className="mt-6"
                onClick={() => cart.setOpen(false)}
              >
                <Link to="/shop">Continue shopping</Link>
              </Button>
            </div>
          ) : (
            <CartLines compact />
          )}
        </div>
        {!empty && (
          <div className="border-t pt-5">
            <div className="flex justify-between text-sm">
              <span>Subtotal</span>
              <span className="font-medium">{data ? formatINR(data.subtotalPaise) : "—"}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Shipping and taxes are calculated at checkout.
            </p>
            <div className="mt-5 grid gap-2">
              <Button asChild size="lg" onClick={() => cart.setOpen(false)}>
                <Link to="/cart">View bag</Link>
              </Button>
              <Button variant="ghost" onClick={() => cart.setOpen(false)}>
                Continue shopping
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
