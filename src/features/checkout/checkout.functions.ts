import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError, ok, toFailure, type ApiResult } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { couponMessage, mapCheckoutError } from "./checkout.errors";
import type { CheckoutQuote, PlacedOrder, RazorpayParams } from "./checkout.types";

const method = z.enum(["razorpay", "cod"]);
const coupon = z
  .string()
  .trim()
  .max(30)
  .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .optional();

async function expireStale() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.rpc("expire_stale_orders");
}

/** Pricing/coupon/tax/shipping quote — always computed in the database. */
export const getCheckoutQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ coupon, paymentMethod: method }).strict().parse(d))
  .handler(async ({ data, context }): Promise<ApiResult<CheckoutQuote>> => {
    await expireStale().catch(() => undefined);
    const { data: q, error } = await context.supabase.rpc("checkout_quote", {
      _method: data.paymentMethod,
      ...(data.coupon ? { _coupon: data.coupon } : {}),
    });
    if (error) return toFailure(mapCheckoutError(error));
    const quote = q as unknown as CheckoutQuote;
    return ok({ ...quote, couponMessage: couponMessage(quote.couponError) });
  });

async function razorpayParamsFor(
  orderId: string,
  orderNumber: string,
  totalPaise: number,
  existingGatewayOrder: string | null,
  contact: { email: string; phone: string; name: string },
): Promise<RazorpayParams> {
  const { razorpay } = await import("@/integrations/razorpay/razorpay.server");
  let gatewayOrder = existingGatewayOrder;
  if (!gatewayOrder) {
    const g = await razorpay.createOrder(totalPaise, orderNumber, { order_number: orderNumber });
    if (g.amount !== totalPaise) throw new AppError("PAYMENT_FAILED", "Payment amount mismatch.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("attach_gateway_order", { _order: orderId, _gateway_order: g.id });
    if (error) throw new AppError("INTERNAL_ERROR", "Could not start payment.");
    gatewayOrder = g.id;
  }
  return {
    keyId: razorpay.publicKeyId(),
    orderId: gatewayOrder,
    amount: totalPaise,
    currency: "INR",
    prefill: { email: contact.email, contact: contact.phone, name: contact.name },
  };
}

/**
 * Creates the order (stock reserved, coupon claimed) in one DB transaction.
 * COD orders are confirmed immediately; online orders await a verified payment.
 * Safe to retry with the same idempotency key.
 */
export const placeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        addressId: z.string().uuid(),
        paymentMethod: method,
        coupon,
        idempotencyKey: z.string().regex(/^[A-Za-z0-9-]{16,64}$/),
      })
      .strict()
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<ApiResult<PlacedOrder>> => {
    try {
      const { enforceRateLimit } = await import("@/features/auth/rate-limit.server");
      await enforceRateLimit("checkout", context.userId);
      const { data: r, error } = await context.supabase.rpc("place_order", {
        _address: data.addressId,
        _method: data.paymentMethod,
        _coupon: data.coupon ?? "",
        _idempotency_key: data.idempotencyKey,
      });
      if (error) return toFailure(mapCheckoutError(error));
      const res = r as {
        orderId: string;
        orderNumber: string;
        totalPaise: number;
        status: string;
        paymentMethod: "razorpay" | "cod";
        razorpayOrderId: string | null;
      };
      const { notifyOrder } = await import("@/features/orders/notifications.server");
      if (res.paymentMethod === "cod") {
        await notifyOrder("order.cod_placed", res.orderNumber);
        return ok({ orderNumber: res.orderNumber, paymentMethod: "cod", status: res.status, razorpay: null });
      }
      if (res.status !== "pending_payment")
        return ok({ orderNumber: res.orderNumber, paymentMethod: "razorpay", status: res.status, razorpay: null });
      const { data: o } = await context.supabase
        .from("orders")
        .select("email, shipping_address")
        .eq("id", res.orderId)
        .single();
      const addr = (o?.shipping_address ?? {}) as { phone?: string; fullName?: string };
      try {
        const rz = await razorpayParamsFor(res.orderId, res.orderNumber, res.totalPaise, res.razorpayOrderId, {
          email: o?.email ?? "",
          phone: addr.phone ?? "",
          name: addr.fullName ?? "",
        });
        return ok({ orderNumber: res.orderNumber, paymentMethod: "razorpay", status: res.status, razorpay: rz });
      } catch (e) {
        logger.error("checkout.gateway_order_failed", { orderNumber: res.orderNumber });
        await context.supabase.rpc("cancel_pending_order", { _order: res.orderId });
        return toFailure(e instanceof AppError ? e : new AppError("PAYMENT_FAILED", "Could not start payment."));
      }
    } catch (e) {
      return toFailure(e);
    }
  });

/** Re-open payment for the customer's own unpaid order (same gateway order). */
export const resumePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().regex(/^LZ\d{6}-[A-Z0-9]{6}$/) }).parse(d))
  .handler(async ({ data, context }): Promise<ApiResult<RazorpayParams>> => {
    try {
      const { data: o } = await context.supabase
        .from("orders")
        .select("id, order_number, total_paise, status, razorpay_order_id, email, shipping_address, user_id")
        .eq("order_number", data.orderNumber)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!o || o.status !== "pending_payment")
        return toFailure(new AppError("VALIDATION_ERROR", "This order can no longer be paid. Please place a new order."));
      const addr = o.shipping_address as { phone?: string; fullName?: string };
      return ok(
        await razorpayParamsFor(o.id, o.order_number, o.total_paise, o.razorpay_order_id, {
          email: o.email,
          phone: addr.phone ?? "",
          name: addr.fullName ?? "",
        }),
      );
    } catch (e) {
      return toFailure(e);
    }
  });

/**
 * Confirms a payment the browser reports. The browser's word is never trusted:
 * the signature is verified and the payment is re-fetched from Razorpay.
 */
export const verifyPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        razorpayOrderId: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
        razorpayPaymentId: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
        signature: z.string().regex(/^[a-f0-9]{64}$/),
      })
      .strict()
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<ApiResult<{ orderNumber: string; status: string }>> => {
    try {
      const { data: o } = await context.supabase
        .from("orders")
        .select("order_number, total_paise, user_id")
        .eq("razorpay_order_id", data.razorpayOrderId)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!o) return toFailure(new AppError("NOT_FOUND", "Order not found."));
      const { razorpay, verifyCheckoutSignature } = await import("@/integrations/razorpay/razorpay.server");
      const valid = await verifyCheckoutSignature(data.razorpayOrderId, data.razorpayPaymentId, data.signature);
      if (!valid) {
        logger.warn("checkout.signature_invalid", { orderNumber: o.order_number });
        return toFailure(new AppError("PAYMENT_FAILED", "We couldn't verify this payment."));
      }
      let p = await razorpay.fetchPayment(data.razorpayPaymentId);
      if (p.order_id !== data.razorpayOrderId || p.amount !== o.total_paise || p.currency !== "INR")
        return toFailure(new AppError("PAYMENT_FAILED", "Payment details don't match this order."));
      if (p.status === "authorized") p = await razorpay.capture(p.id, o.total_paise);
      if (p.status !== "captured")
        return toFailure(new AppError("PAYMENT_FAILED", "Payment wasn't completed. You can try again."));
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: result, error } = await supabaseAdmin.rpc("mark_order_paid", {
        _gateway_order: data.razorpayOrderId,
        _payment_id: p.id,
        _amount: p.amount,
        _method: p.method ?? "",
        _signature_verified: true,
      });
      if (error) {
        logger.error("checkout.mark_paid_failed", { orderNumber: o.order_number });
        return toFailure(new AppError("INTERNAL_ERROR", "Payment received; we're confirming your order."));
      }
      const { notifyOrder } = await import("@/features/orders/notifications.server");
      await notifyOrder(result === "needs_review" ? "payment.needs_review" : "order.confirmed", o.order_number);
      return ok({ orderNumber: o.order_number, status: String(result) });
    } catch (e) {
      return toFailure(e);
    }
  });
