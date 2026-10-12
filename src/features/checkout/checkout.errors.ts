import { AppError } from "@/lib/errors";

const COUPON: Record<string, string> = {
  not_found: "That coupon code doesn't exist.",
  inactive: "That coupon is no longer active.",
  not_started: "That coupon isn't active yet.",
  expired: "That coupon has expired.",
  min_order: "Your bag doesn't meet this coupon's minimum order value.",
  usage_limit: "That coupon has reached its usage limit.",
  per_user_limit: "You've already used this coupon.",
};

export const couponMessage = (code: string | null | undefined) =>
  code ? (COUPON[code] ?? "That coupon can't be applied.") : null;

/** Maps checkout database exceptions to customer-safe errors. */
export function mapCheckoutError(err: { message?: string; details?: string | null } | null) {
  const m = err?.message ?? "";
  if (m.includes("COUPON_INVALID")) return new AppError("VALIDATION_ERROR", couponMessage(err?.details) ?? "Invalid coupon.");
  if (m.includes("INSUFFICIENT_STOCK") || m.includes("CART_HAS_ISSUES"))
    return new AppError("OUT_OF_STOCK", "Some items in your bag are no longer available in that quantity. Please review your bag.");
  if (m.includes("CART_EMPTY")) return new AppError("VALIDATION_ERROR", "Your bag is empty.");
  if (m.includes("ADDRESS_NOT_FOUND")) return new AppError("VALIDATION_ERROR", "Please choose a delivery address.");
  if (m.includes("COD_UNAVAILABLE")) return new AppError("VALIDATION_ERROR", "Cash on Delivery isn't available for this order.");
  if (m.includes("ONLINE_PAYMENT_UNAVAILABLE")) return new AppError("VALIDATION_ERROR", "Online payment is temporarily unavailable.");
  if (m.includes("UNAUTHORIZED")) return new AppError("UNAUTHORIZED", "Please sign in to check out.");
  if (m.includes("INVALID_REQUEST")) return new AppError("VALIDATION_ERROR", "Please try again.");
  return new AppError("INTERNAL_ERROR", "We couldn't place your order. Please try again.");
}
