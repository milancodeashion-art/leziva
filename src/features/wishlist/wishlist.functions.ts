import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError, ok, toFailure } from "@/lib/errors";

export const getWishlistIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("wishlist_items")
      .select("product_id")
      .eq("user_id", context.userId);
    return (data ?? []).map((r) => r.product_id);
  });

export const getWishlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("wishlist_items")
      .select(
        "created_at, product:products(id, slug, name, price_paise, compare_at_paise, images:product_images(url, alt, sort_order))",
      )
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    return (data ?? [])
      .filter((r) => r.product)
      .map((r) => {
        const p = r.product!;
        const img = [...(p.images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          pricePaise: p.price_paise,
          compareAtPaise: p.compare_at_paise,
          imageUrl: img?.url ?? null,
          imageAlt: img?.alt ?? p.name,
        };
      });
  });

export const setWishlisted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ productId: z.string().uuid(), wishlisted: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const q = context.supabase.from("wishlist_items");
    const { error } = data.wishlisted
      ? await q.upsert(
          { user_id: context.userId, product_id: data.productId },
          { onConflict: "user_id,product_id", ignoreDuplicates: true },
        )
      : await q.delete().eq("user_id", context.userId).eq("product_id", data.productId);
    if (error) return toFailure(new AppError("INTERNAL_ERROR", "Could not update wishlist."));
    return ok(data.wishlisted);
  });
