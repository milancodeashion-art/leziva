import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Customer order reads; RLS limits rows to the caller's own orders. */
export const listMyOrders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("orders")
      .select("order_number, status, payment_method, payment_status, total_paise, placed_at, order_items(quantity)")
      .eq("user_id", context.userId)
      .order("placed_at", { ascending: false })
      .limit(50);
    return (data ?? []).map((o) => ({
      orderNumber: o.order_number,
      status: o.status,
      paymentMethod: o.payment_method,
      paymentStatus: o.payment_status,
      totalPaise: o.total_paise,
      placedAt: o.placed_at,
      itemCount: (o.order_items ?? []).reduce((s, i) => s + i.quantity, 0),
    }));
  });

export const getMyOrder = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderNumber: z.string().regex(/^LZ\d{6}-[A-Z0-9]{6}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: o } = await context.supabase
      .from("orders")
      .select(
        "order_number, status, payment_method, payment_status, subtotal_paise, discount_paise, shipping_paise, tax_paise, prices_include_tax, total_paise, coupon_code, shipping_address, placed_at, expires_at, order_items(sku, product_name, product_slug, size, color, image_url, unit_price_paise, quantity, line_total_paise, discount_paise, tax_rate, tax_paise), order_status_history(status, payment_status, note, created_at)",
      )
      .eq("order_number", data.orderNumber)
      .eq("user_id", context.userId)
      .maybeSingle();
    return o;
  });
