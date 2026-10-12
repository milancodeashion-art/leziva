import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AccountShell } from "@/components/store/account-nav";
import { ErrorState } from "@/components/store/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { resumePayment, verifyPayment } from "@/features/checkout/checkout.functions";
import { openRazorpay } from "@/features/checkout/razorpay-checkout";
import { getMyOrder } from "@/features/orders/orders.functions";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/features/orders/order-labels";
import { formatINR } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/account/orders/$orderNumber")({
  head: ({ params }) => ({
    meta: [
      { title: `Order ${params.orderNumber} — LEZIVA` },
      { name: "description", content: "Your LEZIVA order details and payment status." },
      { property: "og:title", content: `Order ${params.orderNumber} — LEZIVA` },
      { property: "og:description", content: "Your LEZIVA order details and payment status." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderPage,
});

type Addr = { fullName: string; phone: string; line1: string; line2?: string | null; city: string; state: string; pincode: string };

function OrderPage() {
  const { orderNumber } = Route.useParams();
  const fetchOrder = useServerFn(getMyOrder);
  const resume = useServerFn(resumePayment);
  const verify = useServerFn(verifyPayment);
  const q = useQuery({ queryKey: ["order", orderNumber], queryFn: () => fetchOrder({ data: { orderNumber } }) });

  const pay = useMutation({
    mutationFn: async () => {
      const r = await resume({ data: { orderNumber } });
      if (!r.ok) throw new Error(r.error.message);
      const res = await openRazorpay(r.data, orderNumber, (m) => toast.error(m));
      if (res.status !== "success") return;
      const v = await verify({
        data: {
          razorpayOrderId: res.payload.razorpay_order_id,
          razorpayPaymentId: res.payload.razorpay_payment_id,
          signature: res.payload.razorpay_signature,
        },
      });
      if (!v.ok) throw new Error(v.error.message);
    },
    onSettled: () => q.refetch(),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Payment failed."),
  });

  return (
    <AccountShell title={`Order ${orderNumber}`}>
      {q.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <p>
          Order not found. <Link to="/account/orders" className="underline">See all orders</Link>
        </p>
      ) : (
        <OrderBody o={q.data} onPay={() => pay.mutate()} paying={pay.isPending} />
      )}
    </AccountShell>
  );
}

function OrderBody({
  o,
  onPay,
  paying,
}: {
  o: NonNullable<Awaited<ReturnType<typeof getMyOrder>>>;
  onPay: () => void;
  paying: boolean;
}) {
  const a = o.shipping_address as unknown as Addr;
  const confirmed = o.status === "confirmed";
  return (
    <div className="space-y-8">
      <div className="border bg-card p-6" role="status">
        <p className="text-2xl">
          {confirmed
            ? o.payment_method === "cod"
              ? "Thank you — your order is confirmed. Pay in cash on delivery."
              : "Thank you — your payment is received and your order is confirmed."
            : ORDER_STATUS_LABEL[o.status]}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Status: {ORDER_STATUS_LABEL[o.status]} · Payment: {PAYMENT_STATUS_LABEL[o.payment_status]} · Placed{" "}
          {new Date(o.placed_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
        </p>
        {o.status === "pending_payment" && (
          <div className="mt-4">
            <p className="text-sm">
              Your items are held until{" "}
              {o.expires_at ? new Date(o.expires_at).toLocaleTimeString("en-IN", { timeStyle: "short" }) : "soon"}.
            </p>
            <Button className="mt-3" onClick={onPay} disabled={paying}>
              {paying ? "Opening payment…" : `Pay ${formatINR(o.total_paise)}`}
            </Button>
          </div>
        )}
        {o.payment_status === "needs_review" && (
          <p className="mt-3 text-sm">
            We received your payment after the hold expired. Our team will confirm or refund it — no action needed.
          </p>
        )}
      </div>

      <section>
        <h2 className="text-2xl">Items</h2>
        <ul className="mt-4 divide-y">
          {o.order_items.map((i) => (
            <li key={i.sku} className="flex gap-4 py-4">
              {i.image_url && <img src={i.image_url} alt={i.product_name} width={64} height={80} className="h-20 w-16 object-cover" />}
              <div className="flex-1 text-sm">
                <p className="font-medium">{i.product_name}</p>
                <p className="text-muted-foreground">
                  {i.color} · {i.size} · Qty {i.quantity} · {formatINR(i.unit_price_paise)} each
                </p>
                <p className="text-xs text-muted-foreground">GST {i.tax_rate}% included: {formatINR(i.tax_paise)}</p>
              </div>
              <span className="text-sm">{formatINR(i.line_total_paise)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="text-2xl">Delivery address</h2>
          <p className="mt-3 text-sm">
            {a.fullName} · {a.phone}
            <br />
            {a.line1}
            {a.line2 ? `, ${a.line2}` : ""}
            <br />
            {a.city}, {a.state} {a.pincode}
          </p>
        </section>
        <section>
          <h2 className="text-2xl">Payment summary</h2>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(o.subtotal_paise)}</dd></div>
            {o.discount_paise > 0 && (
              <div className="flex justify-between"><dt>Discount ({o.coupon_code})</dt><dd>− {formatINR(o.discount_paise)}</dd></div>
            )}
            <div className="flex justify-between"><dt>Delivery</dt><dd>{o.shipping_paise ? formatINR(o.shipping_paise) : "Free"}</dd></div>
            <div className="flex justify-between text-muted-foreground"><dt>GST included</dt><dd>{formatINR(o.tax_paise)}</dd></div>
            <div className="flex justify-between border-t pt-2 font-medium"><dt>Total</dt><dd>{formatINR(o.total_paise)}</dd></div>
          </dl>
        </section>
      </div>
      <p className="text-xs text-muted-foreground">Shipping and tracking details will appear here once your order is dispatched.</p>
    </div>
  );
}
