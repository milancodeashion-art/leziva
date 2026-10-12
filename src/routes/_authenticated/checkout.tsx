import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { listAddresses } from "@/features/addresses/addresses.functions";
import { useSession } from "@/features/auth/auth-context";
import { useCart } from "@/features/cart/cart-context";
import { getCheckoutQuote, placeOrder, verifyPayment } from "@/features/checkout/checkout.functions";
import { openRazorpay } from "@/features/checkout/razorpay-checkout";
import type { PaymentMethod } from "@/features/checkout/checkout.types";
import { formatINR } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/store/states";

export const Route = createFileRoute("/_authenticated/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — LEZIVA" },
      { name: "description", content: "Secure checkout for your LEZIVA order." },
      { property: "og:title", content: "Checkout — LEZIVA" },
      { property: "og:description", content: "Secure checkout for your LEZIVA order." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

const newKey = () => crypto.randomUUID();
const paise = (n: number) => formatINR(n);

function Checkout() {
  const { session } = useSession();
  const cart = useCart();
  const navigate = useNavigate();
  const fetchAddresses = useServerFn(listAddresses);
  const quoteFn = useServerFn(getCheckoutQuote);
  const placeFn = useServerFn(placeOrder);
  const verifyFn = useServerFn(verifyPayment);

  const addresses = useQuery({ queryKey: ["addresses", session?.user.id], queryFn: () => fetchAddresses() });
  const [addressId, setAddressId] = useState<string | null>(null);
  useEffect(() => {
    if (!addressId && addresses.data?.length) setAddressId(addresses.data[0]!.id);
  }, [addresses.data, addressId]);

  const [method, setMethod] = useState<PaymentMethod>("razorpay");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState("");
  // One key per checkout attempt: retries of the same click never create duplicate orders.
  const [idemKey, setIdemKey] = useState(newKey);
  useEffect(() => setIdemKey(newKey()), [method, coupon, addressId, cart.summary?.subtotalPaise]);

  const quote = useQuery({
    queryKey: ["checkout-quote", method, coupon, cart.summary?.subtotalPaise, cart.count],
    queryFn: async () => {
      const r = await quoteFn({ data: { paymentMethod: method, ...(coupon ? { coupon } : {}) } });
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
  });
  const q = quote.data;
  useEffect(() => {
    if (q?.couponError && coupon) toast.error(q.couponMessage ?? "Coupon can't be applied.");
  }, [q?.couponError, q?.couponMessage, coupon]);

  const place = useMutation({
    mutationFn: async () => {
      if (!addressId) throw new Error("Please choose a delivery address.");
      const r = await placeFn({
        data: { addressId, paymentMethod: method, idempotencyKey: idemKey, ...(q?.couponCode ? { coupon: q.couponCode } : {}) },
      });
      if (!r.ok) throw new Error(r.error.message);
      const order = r.data;
      if (order.paymentMethod === "cod" || !order.razorpay) return order.orderNumber;
      const result = await openRazorpay(order.razorpay, order.orderNumber, (m) => toast.error(m));
      if (result.status === "dismissed") {
        toast.message("Payment not completed. You can pay from your order page within 30 minutes.");
        return order.orderNumber;
      }
      const v = await verifyFn({
        data: {
          razorpayOrderId: result.payload.razorpay_order_id,
          razorpayPaymentId: result.payload.razorpay_payment_id,
          signature: result.payload.razorpay_signature,
        },
      });
      if (!v.ok) toast.error(v.error.message);
      return order.orderNumber;
    },
    onSuccess: (orderNumber) => {
      cart.refetch();
      navigate({ to: "/account/orders/$orderNumber", params: { orderNumber } });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "We couldn't place your order.");
      quote.refetch();
      cart.refetch();
    },
  });

  const selected = useMemo(() => addresses.data?.find((a) => a.id === addressId), [addresses.data, addressId]);

  if (cart.hydrated && cart.count === 0 && !place.isPending && !place.isSuccess)
    return (
      <main className="mx-auto max-w-md py-24 text-center">
        <h1 className="text-4xl">Your bag is empty</h1>
        <Button asChild variant="outline" className="mt-6">
          <Link to="/shop">Continue shopping</Link>
        </Button>
      </main>
    );

  return (
    <main className="mx-auto max-w-content px-4 py-12 md:px-10">
      <h1 className="text-5xl">Checkout</h1>
      <div className="mt-10 grid gap-12 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <section aria-labelledby="addr-h">
            <h2 id="addr-h" className="text-2xl">1. Delivery address</h2>
            {addresses.isLoading ? (
              <Skeleton className="mt-4 h-24 w-full" />
            ) : addresses.isError ? (
              <ErrorState onRetry={() => addresses.refetch()} />
            ) : addresses.data?.length ? (
              <fieldset className="mt-4 space-y-3">
                <legend className="sr-only">Choose a delivery address</legend>
                {addresses.data.map((a) => (
                  <label
                    key={a.id}
                    className={`flex cursor-pointer gap-3 border p-4 ${addressId === a.id ? "border-primary bg-card" : ""}`}
                  >
                    <input type="radio" name="addr" checked={addressId === a.id} onChange={() => setAddressId(a.id)} className="mt-1" />
                    <span className="text-sm">
                      <span className="font-medium">{a.full_name}</span> · {a.phone}
                      <br />
                      {a.line1}
                      {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">You have no saved addresses yet.</p>
            )}
            <Button asChild variant="link" className="mt-2 px-0">
              <Link to="/account/addresses">Add or edit addresses</Link>
            </Button>
            <p className="text-xs text-muted-foreground">Billing address is the same as the delivery address.</p>
          </section>

          <section aria-labelledby="pay-h">
            <h2 id="pay-h" className="text-2xl">2. Payment</h2>
            <fieldset className="mt-4 space-y-3">
              <legend className="sr-only">Payment method</legend>
              <PayOption
                checked={method === "razorpay"}
                onChange={() => setMethod("razorpay")}
                disabled={q ? !q.razorpayAvailable : false}
                title="Pay online — UPI, cards, netbanking, wallets"
                note={q ? (q.prepaidShippingPaise === 0 ? "Free delivery" : `Delivery ${paise(q.prepaidShippingPaise)}`) : ""}
              />
              <PayOption
                checked={method === "cod"}
                onChange={() => setMethod("cod")}
                disabled={q ? !q.codAvailable : false}
                title="Cash on Delivery"
                note={q ? `Delivery charge ${paise(q.codShippingPaise)}` : ""}
              />
            </fieldset>
          </section>

          <section aria-labelledby="cp-h">
            <h2 id="cp-h" className="text-2xl">3. Coupon</h2>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setCoupon(couponInput.trim().toUpperCase());
              }}
            >
              <Label htmlFor="coupon" className="sr-only">Coupon code</Label>
              <Input id="coupon" value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="Enter code" maxLength={30} />
              <Button type="submit" variant="outline">Apply</Button>
              {coupon && (
                <Button type="button" variant="ghost" onClick={() => { setCoupon(""); setCouponInput(""); }}>
                  Remove
                </Button>
              )}
            </form>
            {q?.couponCode && <p className="mt-2 text-sm text-primary">Coupon {q.couponCode} applied.</p>}
            {coupon && q?.couponMessage && <p className="mt-2 text-sm text-destructive">{q.couponMessage}</p>}
          </section>
        </div>

        <aside className="h-fit border bg-card p-6 lg:col-span-5" aria-labelledby="sum-h">
          <h2 id="sum-h" className="text-2xl">Order summary</h2>
          {quote.isLoading || !q ? (
            quote.isError ? <ErrorState onRetry={() => quote.refetch()} /> : <Skeleton className="mt-6 h-48 w-full" />
          ) : (
            <>
              <ul className="mt-6 divide-y text-sm">
                {q.lines.map((l) => (
                  <li key={l.variantId} className="flex justify-between gap-3 py-3">
                    <span>
                      {l.name} <span className="text-muted-foreground">· {l.color} · {l.size} × {l.quantity}</span>
                    </span>
                    <span>{paise(l.lineTotalPaise)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-4 space-y-2 border-t pt-4 text-sm">
                <Row k="Subtotal" v={paise(q.subtotalPaise)} />
                {q.discountPaise > 0 && <Row k={`Discount (${q.couponCode})`} v={`− ${paise(q.discountPaise)}`} />}
                <Row k="Delivery" v={q.shippingPaise === 0 ? "Free" : paise(q.shippingPaise)} />
                <Row k={q.pricesIncludeTax ? "GST included in prices" : "GST"} v={paise(q.taxPaise)} muted />
                <div className="flex justify-between border-t pt-3 text-base font-medium">
                  <dt>Total</dt>
                  <dd>{paise(q.totalPaise)}</dd>
                </div>
              </dl>
              {q.hasIssues && (
                <p className="mt-4 text-sm text-destructive">
                  Some items changed availability. <Link to="/cart" className="underline">Review your bag</Link>.
                </p>
              )}
              <Button
                size="lg"
                className="mt-6 w-full"
                disabled={!selected || q.hasIssues || place.isPending || (method === "cod" ? !q.codAvailable : !q.razorpayAvailable)}
                onClick={() => place.mutate()}
              >
                {place.isPending ? "Placing order…" : method === "cod" ? `Place COD order · ${paise(q.totalPaise)}` : `Pay ${paise(q.totalPaise)}`}
              </Button>
              <p className="mt-3 text-xs text-muted-foreground">
                Totals are calculated securely on our server. Online payments are processed by Razorpay.
              </p>
            </>
          )}
        </aside>
      </div>
    </main>
  );
}

function Row({ k, v, muted }: { k: string; v: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${muted ? "text-muted-foreground" : ""}`}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function PayOption(p: { checked: boolean; onChange: () => void; disabled: boolean; title: string; note: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 border p-4 ${p.checked ? "border-primary bg-card" : ""} ${p.disabled ? "opacity-50" : ""}`}>
      <input type="radio" name="pay" checked={p.checked} onChange={p.onChange} disabled={p.disabled} className="mt-1" />
      <span className="text-sm">
        <span className="font-medium">{p.title}</span>
        <br />
        <span className="text-muted-foreground">{p.disabled ? "Not available for this order" : p.note}</span>
      </span>
    </label>
  );
}
