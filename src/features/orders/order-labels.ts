export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending_payment: "Awaiting payment",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  payment_failed: "Payment failed",
  expired: "Expired — not paid",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Not paid yet",
  paid: "Paid",
  failed: "Failed",
  cod_pending: "Pay on delivery",
  cod_collected: "Paid on delivery",
  refunded: "Refunded",
  needs_review: "Received — under review",
};
