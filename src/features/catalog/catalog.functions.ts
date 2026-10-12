import { createServerFn } from "@tanstack/react-start";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { listInputSchema, type ProductSummary } from "./schemas";

type Row = {
  id: string;
  slug: string;
  name: string;
  price_paise: number;
  compare_at_paise: number | null;
  image_url: string | null;
  image_alt: string | null;
  hover_image_url: string | null;
  colors: unknown;
  sizes: string[] | null;
  in_stock: boolean;
  total_count: number;
};

const toSummary = (r: Row): ProductSummary => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  pricePaise: r.price_paise,
  compareAtPaise: r.compare_at_paise,
  imageUrl: r.image_url,
  imageAlt: r.image_alt,
  hoverImageUrl: r.hover_image_url,
  colors: Array.isArray(r.colors) ? (r.colors as { name: string; hex: string | null }[]) : [],
  sizes: r.sizes ?? [],
  inStock: r.in_stock,
});

async function db() {
  const { createPublicClient } = await import("@/lib/supabase-public.server");
  return createPublicClient();
}

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => listInputSchema.parse(d))
  .handler(async ({ data }) => {
    const sb = await db();
    const args: Database["public"]["Functions"]["catalog_list"]["Args"] = {
      p_in_stock: data.inStock ?? false,
      p_sort: data.sort,
      p_limit: data.pageSize,
      p_offset: (data.page - 1) * data.pageSize,
    };
    if (data.category) args.p_category = data.category;
    if (data.collection) args.p_collection = data.collection;
    if (data.q) args.p_q = data.q;
    if (data.sizes?.length) args.p_sizes = data.sizes;
    if (data.colors?.length) args.p_colors = data.colors;
    if (data.minPaise !== undefined) args.p_min = data.minPaise;
    if (data.maxPaise !== undefined) args.p_max = data.maxPaise;
    if (data.featured !== undefined) args.p_featured = data.featured;
    const { data: rows, error } = await sb.rpc("catalog_list", args);
    if (error) throw new Error("Could not load products");
    const list = (rows ?? []) as Row[];
    return {
      items: list.map(toSummary),
      total: Number(list[0]?.total_count ?? 0),
      page: data.page,
      pageSize: data.pageSize,
    };
  });

/** Resolves a /shop/:slug to a category or collection. */
export const getListingContext = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().max(60) }).parse(d))
  .handler(async ({ data }) => {
    const sb = await db();
    const [{ data: cat }, { data: col }] = await Promise.all([
      sb.from("categories").select("slug, name, description").eq("slug", data.slug).maybeSingle(),
      sb.from("collections").select("slug, name, description").eq("slug", data.slug).maybeSingle(),
    ]);
    if (cat) return { kind: "category" as const, ...cat };
    if (col) return { kind: "collection" as const, ...col };
    return null;
  });

export const getFacets = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await db();
  const { data } = await sb
    .from("product_variants")
    .select("size, color, color_hex")
    .eq("is_active", true);
  const order = ["Free Size", "XS", "S", "M", "L", "XL", "XXL"];
  const sizes = [...new Set((data ?? []).map((v) => v.size))].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b),
  );
  const colorMap = new Map<string, string | null>();
  for (const v of data ?? []) if (!colorMap.has(v.color)) colorMap.set(v.color, v.color_hex);
  const colors = [...colorMap]
    .map(([name, hex]) => ({ name, hex }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { sizes, colors };
});

export const getNavigation = createServerFn({ method: "GET" }).handler(async () => {
  const sb = await db();
  const [{ data: categories }, { data: collections }] = await Promise.all([
    sb.from("categories").select("slug, name, description, image_url").order("sort_order"),
    sb.from("collections").select("slug, name").order("sort_order"),
  ]);
  return { categories: categories ?? [], collections: collections ?? [] };
});

export const getProduct = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z.object({ slug: z.string().regex(/^[a-z0-9-]{1,100}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    const sb = await db();
    const { data: p } = await sb
      .from("products")
      .select(
        "id, slug, name, short_description, description, fabric, care, seo_title, seo_description, price_paise, compare_at_paise, category:categories(slug, name), collections:collections(slug, name), images:product_images(url, alt, sort_order, is_primary, variant_id), variants:product_variants(id, sku, size, color, color_hex, stock_available, price_paise, compare_at_paise)",
      )
      .eq("slug", data.slug)
      .maybeSingle();
    if (!p) return null;
    const order = ["Free Size", "XS", "S", "M", "L", "XL", "XXL"];
    return {
      ...p,
      images: [...(p.images ?? [])].sort((a, b) => a.sort_order - b.sort_order),
      variants: [...(p.variants ?? [])]
        .sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size))
        .map((v) => ({ ...v, available: Math.max(0, v.stock_available ?? 0) })),
    };
  });
