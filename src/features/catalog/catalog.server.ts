import type { Database } from "@/integrations/supabase/types";
import { AppError } from "@/lib/errors";
import { createPublicClient } from "@/lib/supabase-public.server";
import { listInputSchema, type ProductSummary } from "./schemas";
import { z } from "zod";

/**
 * Public catalog service shared by server functions and the /api/v1 REST routes.
 * Always reads as anon, so RLS guarantees only published data is returned.
 */
type Row = Database["public"]["Functions"]["catalog_list"]["Returns"][number];

export const toSummary = (r: Row): ProductSummary & { isNewArrival: boolean; isFeatured: boolean } => ({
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
  isNewArrival: r.is_new_arrival,
  isFeatured: r.is_featured,
});

export type ListInputParsed = z.output<typeof listInputSchema>;

export async function listProductsService(data: ListInputParsed) {
  const sb = createPublicClient();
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
  if (error) throw new AppError("INTERNAL_ERROR", "Could not load products");
  const list = rows ?? [];
  const total = Number(list[0]?.total_count ?? 0);
  return {
    items: list.map(toSummary),
    total,
    page: data.page,
    pageSize: data.pageSize,
    hasMore: data.page * data.pageSize < total,
  };
}

const SIZE_ORDER = ["Free Size", "XS", "S", "M", "L", "XL", "XXL"];

export async function getProductService(slug: string) {
  const sb = createPublicClient();
  const { data: p } = await sb
    .from("products")
    .select(
      "id, slug, name, short_description, description, fabric, care, seo_title, seo_description, price_paise, compare_at_paise, category:categories(slug, name), collections:collections(slug, name), images:product_images(url, alt, sort_order, is_primary, variant_id), variants:product_variants(id, sku, size, color, color_hex, stock_available, price_paise, compare_at_paise)",
    )
    .eq("slug", slug)
    .maybeSingle();
  if (!p) return null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    shortDescription: p.short_description,
    description: p.description,
    fabric: p.fabric,
    care: p.care,
    seoTitle: p.seo_title,
    seoDescription: p.seo_description,
    pricePaise: p.price_paise,
    compareAtPaise: p.compare_at_paise,
    category: p.category,
    collections: p.collections ?? [],
    images: [...(p.images ?? [])]
      .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
      .map((i) => ({ url: i.url, alt: i.alt, variantId: i.variant_id })),
    variants: [...(p.variants ?? [])]
      .sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size))
      .map((v) => {
        const available = Math.max(0, v.stock_available ?? 0);
        return {
          id: v.id,
          sku: v.sku,
          size: v.size,
          color: v.color,
          colorHex: v.color_hex,
          pricePaise: v.price_paise ?? p.price_paise,
          compareAtPaise: v.price_paise ? v.compare_at_paise : p.compare_at_paise,
          // Public availability is coarse; exact counts only when low.
          availability: available === 0 ? "out_of_stock" : available <= 3 ? "low_stock" : "in_stock",
          available: available <= 3 ? available : null,
        };
      }),
  };
}

export async function listCategoriesService() {
  const sb = createPublicClient();
  const { data, error } = await sb
    .from("categories")
    .select("slug, name, description, image_url, parent_id, sort_order")
    .order("sort_order")
    .order("slug");
  if (error) throw new AppError("INTERNAL_ERROR", "Could not load categories");
  return data ?? [];
}

export async function getCategoryService(slug: string) {
  const sb = createPublicClient();
  const { data } = await sb
    .from("categories")
    .select("slug, name, description, image_url")
    .eq("slug", slug)
    .maybeSingle();
  return data;
}

export async function listCollectionsService() {
  const sb = createPublicClient();
  const { data, error } = await sb
    .from("collections")
    .select("slug, name, description, image_url, sort_order")
    .order("sort_order")
    .order("slug");
  if (error) throw new AppError("INTERNAL_ERROR", "Could not load collections");
  return data ?? [];
}

export async function getCollectionService(slug: string) {
  const sb = createPublicClient();
  const { data } = await sb
    .from("collections")
    .select("slug, name, description, image_url")
    .eq("slug", slug)
    .maybeSingle();
  return data;
}

/** Parses REST query params into the validated listing input (throws VALIDATION_ERROR). */
export function parseListQuery(url: URL, scope: { category?: string; collection?: string } = {}) {
  const sp = url.searchParams;
  const csv = (k: string) => {
    const v = sp.get(k);
    return v ? v.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 12) : undefined;
  };
  const num = (k: string) => (sp.has(k) ? Number(sp.get(k)) : undefined);
  const bool = (k: string) => (sp.has(k) ? sp.get(k) === "true" || sp.get(k) === "1" : undefined);
  const raw = {
    ...scope,
    ...(sp.get("category") && !scope.category ? { category: sp.get("category")! } : {}),
    ...(sp.get("collection") && !scope.collection ? { collection: sp.get("collection")! } : {}),
    ...(sp.get("q") ? { q: sp.get("q")! } : {}),
    sizes: csv("size"),
    colors: csv("color"),
    minPaise: num("min_paise"),
    maxPaise: num("max_paise"),
    inStock: bool("in_stock"),
    featured: bool("featured"),
    sort: sp.get("sort") ?? undefined,
    page: num("page"),
    pageSize: num("page_size"),
  };
  const r = listInputSchema.safeParse(raw);
  if (!r.success) {
    const details: Record<string, string> = {};
    for (const i of r.error.issues) details[i.path.join(".") || "query"] = i.message;
    throw new AppError("VALIDATION_ERROR", "Invalid listing parameters", details);
  }
  return r.data;
}
