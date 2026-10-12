import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const MAX_QTY_PER_LINE = 10;

/**
 * Re-prices a client cart from the database. Prices and stock always come from
 * the server; the client only stores variant ids and quantities.
 */
export const resolveCart = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        items: z
          .array(
            z.object({
              variantId: z.string().uuid(),
              qty: z.number().int().min(1).max(MAX_QTY_PER_LINE),
            }),
          )
          .max(30),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (data.items.length === 0) return { lines: [], subtotalPaise: 0 };
    const { createPublicClient } = await import("@/lib/supabase-public.server");
    const sb = createPublicClient();
    const { data: variants } = await sb
      .from("product_variants")
      .select(
        "id, size, color, stock_available, product:products(id, slug, name, price_paise, images:product_images(url, alt, sort_order))",
      )
      .in(
        "id",
        data.items.map((i) => i.variantId),
      );
    const byId = new Map((variants ?? []).map((v) => [v.id, v]));
    const lines = data.items.flatMap((i) => {
      const v = byId.get(i.variantId);
      if (!v || !v.product) return [];
      const available = Math.max(0, v.stock_available ?? 0);
      const img = [...(v.product.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
      const qty = Math.min(i.qty, available, MAX_QTY_PER_LINE);
      return [
        {
          variantId: v.id,
          productSlug: v.product.slug,
          name: v.product.name,
          size: v.size,
          color: v.color,
          unitPricePaise: v.product.price_paise,
          requestedQty: i.qty,
          qty,
          available,
          imageUrl: img?.url ?? null,
          imageAlt: img?.alt ?? v.product.name,
        },
      ];
    });
    const subtotalPaise = lines.reduce((s, l) => s + l.unitPricePaise * l.qty, 0);
    return { lines, subtotalPaise };
  });
