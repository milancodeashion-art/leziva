import { AppError } from "@/lib/errors";

/** Maps database cart exceptions to customer-safe AppErrors. Unknown errors stay generic. */
export function mapCartError(err: { message?: string; details?: string | null } | null): AppError {
  const msg = err?.message ?? "";
  if (msg.includes("INSUFFICIENT_STOCK")) {
    const left = Number.parseInt(err?.details ?? "", 10);
    return new AppError(
      "OUT_OF_STOCK",
      Number.isFinite(left) && left > 0
        ? `Only ${left} left in this size.`
        : "This size is out of stock.",
    );
  }
  if (msg.includes("INVALID_QUANTITY"))
    return new AppError("VALIDATION_ERROR", "Choose a quantity between 1 and 10.");
  if (msg.includes("MAX_QUANTITY"))
    return new AppError("VALIDATION_ERROR", "You can add up to 10 of each item.");
  if (msg.includes("CART_FULL"))
    return new AppError("VALIDATION_ERROR", "Your bag is full. Remove an item to add more.");
  if (msg.includes("VARIANT_UNAVAILABLE"))
    return new AppError("NOT_FOUND", "This item is no longer available.");
  if (msg.includes("LINE_NOT_FOUND")) return new AppError("NOT_FOUND", "That item isn't in your bag.");
  if (msg.includes("UNAUTHORIZED")) return new AppError("UNAUTHORIZED", "Please sign in.");
  return new AppError("INTERNAL_ERROR", "We couldn't update your bag. Please try again.");
}
