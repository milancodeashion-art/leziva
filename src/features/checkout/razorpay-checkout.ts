import type { RazorpayParams } from "./checkout.types";

/** Browser-only: loads Razorpay Checkout and resolves with the handler payload. */
type Success = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => {
  open: () => void;
  on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void;
};

let loading: Promise<void> | null = null;
function load() {
  if ((window as unknown as { Razorpay?: RazorpayCtor }).Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Could not load the payment window."));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export async function openRazorpay(p: RazorpayParams, orderNumber: string, onFailedAttempt?: (msg: string) => void) {
  await load();
  const Rz = (window as unknown as { Razorpay: RazorpayCtor }).Razorpay;
  // A failed attempt keeps the window open so the customer can retry; we resolve on success or close.
  return new Promise<{ status: "success"; payload: Success } | { status: "dismissed" }>(
    (resolve) => {
      const rz = new Rz({
        key: p.keyId,
        order_id: p.orderId,
        amount: p.amount,
        currency: p.currency,
        name: "LEZIVA",
        description: `Order ${orderNumber}`,
        prefill: p.prefill,
        theme: { color: "#226192" }, // brand editorial blue (Razorpay needs a literal hex)
        handler: (payload: Success) => resolve({ status: "success", payload }),
        modal: { ondismiss: () => resolve({ status: "dismissed" }) },
      });
      rz.on("payment.failed", (r) => onFailedAttempt?.(r.error?.description ?? "Payment failed."));
      rz.open();
    },
  );
}
