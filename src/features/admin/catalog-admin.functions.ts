import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { AppError, ok, toFailure } from "@/lib/errors";
import {
  categoryInput,
  collectionInput,
  imageInput,
  inventoryInput,
  PRODUCT_PATCHABLE,
  productCollectionsInput,
  productInput,
  productUpdateInput,
  statusInput,
  variantInput,
} from "@/features/catalog/admin-schemas";

/**
 * Catalog management (backend only; the admin dashboard UI is a later phase).
 * Every call: signed in → catalog role verified → rate limited → RLS enforces
 * the same role again → DB triggers write the audit log.
 */
type Sb = SupabaseClient<Database>;

async function guard(sb: Sb, userId: string) {
  const { data } = await sb.rpc("is_catalog_admin", { _user_id: userId });
  if (data !== true) throw new AppError("FORBIDDEN", "You don't have permission to manage the catalog.");
  const { enforceRateLimit } = await import("@/features/auth/rate-limit.server");
  await enforceRateLimit("admin_action", userId);
}

function dbFail(error: { code?: string; message?: string }): never {
  if (error.code === "23505") throw new AppError("CONFLICT", "That slug or SKU is already in use.");
  if (error.code === "23503") throw new AppError("CONFLICT", "This record is still in use.");
  if (error.message?.includes("PUBLISH_REQUIRES_VARIANT"))
    throw new AppError("VALIDATION_ERROR", "Add at least one active variant before publishing.");
  if (error.message?.includes("CATEGORY_CYCLE"))
    throw new AppError("VALIDATION_ERROR", "A category can't be inside itself.");
  if (error.message?.includes("INSUFFICIENT_STOCK"))
    throw new AppError("VALIDATION_ERROR", "Stock can't go below zero or below reserved units.");
  if (error.code === "23514") throw new AppError("VALIDATION_ERROR", "Values failed validation.");
  if (error.code === "42501") throw new AppError("FORBIDDEN", "Not allowed.");
  throw new AppError("INTERNAL_ERROR", "Could not save changes.");
}

export const createProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => productInput.parse(d))
  .handler(async ({ data: d, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const { data, error } = await context.supabase
        .from("products")
        .insert({
          name: d.name,
          slug: d.slug,
          category_id: d.categoryId,
          short_description: d.shortDescription ?? null,
          description: d.description ?? null,
          fabric: d.fabric ?? null,
          care: d.care ?? null,
          seo_title: d.seoTitle ?? null,
          seo_description: d.seoDescription ?? null,
          is_featured: d.isFeatured,
          is_new_arrival: d.isNewArrival,
          recommended_rank: d.recommendedRank,
          price_paise: d.pricePaise,
          compare_at_paise: d.compareAtPaise ?? null,
          status: "draft",
        })
        .select("id, slug")
        .single();
      if (error) dbFail(error);
      return ok(data);
    } catch (e) {
      return toFailure(e);
    }
  });

export const updateProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => {
    const { id, patch } = productUpdateInput.parse(d);
    // Validate the patch against the same rules as create, allow-listing fields.
    const allowed = productInput.innerType().partial().strict().parse(patch);
    return { id, patch: allowed };
  })
  .handler(async ({ data, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const row: Database["public"]["Tables"]["products"]["Update"] = {};
      for (const [k, v] of Object.entries(data.patch))
        (row as Record<string, unknown>)[PRODUCT_PATCHABLE[k as keyof typeof PRODUCT_PATCHABLE]] = v;
      const { error } = await context.supabase.from("products").update(row).eq("id", data.id);
      if (error) dbFail(error);
      return ok(true);
    } catch (e) {
      return toFailure(e);
    }
  });

/** Publish / unpublish / archive. Products are archived, never hard-deleted. */
export const setProductStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => statusInput.parse(d))
  .handler(async ({ data, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const { error } = await context.supabase
        .from("products")
        .update({ status: data.status })
        .eq("id", data.id);
      if (error) dbFail(error);
      return ok(data.status);
    } catch (e) {
      return toFailure(e);
    }
  });

/** Create or update a variant. Stock is never set here — use adjustInventory. */
export const upsertVariant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => variantInput.parse(d))
  .handler(async ({ data: d, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const row = {
        sku: d.sku,
        size: d.size,
        color: d.color,
        color_hex: d.colorHex ?? null,
        price_paise: d.pricePaise ?? null,
        compare_at_paise: d.compareAtPaise ?? null,
        weight_grams: d.weightGrams ?? null,
        length_mm: d.lengthMm ?? null,
        width_mm: d.widthMm ?? null,
        height_mm: d.heightMm ?? null,
        low_stock_threshold: d.lowStockThreshold,
        is_active: d.isActive,
      };
      const res = d.id
        ? await context.supabase.from("product_variants").update(row).eq("id", d.id).select("id").single()
        : await context.supabase
            .from("product_variants")
            .insert({ ...row, product_id: d.productId })
            .select("id")
            .single();
      if (res.error) dbFail(res.error);
      return ok(res.data);
    } catch (e) {
      return toFailure(e);
    }
  });

/** Atomic, logged stock change (conditional UPDATE in SQL; can't go negative). */
export const adjustInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => inventoryInput.parse(d))
  .handler(async ({ data, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const { data: onHand, error } = await context.supabase.rpc("adjust_inventory", {
        _variant: data.variantId,
        _delta: data.delta,
        _reason: data.reason,
        ...(data.note ? { _note: data.note } : {}),
        _request_id: crypto.randomUUID(),
      });
      if (error) dbFail(error);
      return ok({ stockOnHand: onHand as number });
    } catch (e) {
      return toFailure(e);
    }
  });

export const upsertCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => categoryInput.parse(d))
  .handler(async ({ data: d, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const row = {
        slug: d.slug,
        name: d.name,
        description: d.description ?? null,
        image_url: d.imageUrl ?? null,
        parent_id: d.parentId ?? null,
        sort_order: d.sortOrder,
        is_published: d.isPublished,
      };
      const res = d.id
        ? await context.supabase.from("categories").update(row).eq("id", d.id).select("id").single()
        : await context.supabase.from("categories").insert(row).select("id").single();
      if (res.error) dbFail(res.error);
      return ok(res.data);
    } catch (e) {
      return toFailure(e);
    }
  });

export const upsertCollection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => collectionInput.parse(d))
  .handler(async ({ data: d, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const row = {
        slug: d.slug,
        name: d.name,
        description: d.description ?? null,
        image_url: d.imageUrl ?? null,
        sort_order: d.sortOrder,
        is_published: d.isPublished,
      };
      const res = d.id
        ? await context.supabase.from("collections").update(row).eq("id", d.id).select("id").single()
        : await context.supabase.from("collections").insert(row).select("id").single();
      if (res.error) dbFail(res.error);
      return ok(res.data);
    } catch (e) {
      return toFailure(e);
    }
  });

export const setProductCollections = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => productCollectionsInput.parse(d))
  .handler(async ({ data, context }) => {
    try {
      await guard(context.supabase, context.userId);
      const del = await context.supabase
        .from("product_collections")
        .delete()
        .eq("product_id", data.productId);
      if (del.error) dbFail(del.error);
      if (data.collectionIds.length) {
        const ins = await context.supabase.from("product_collections").insert(
          [...new Set(data.collectionIds)].map((c) => ({ product_id: data.productId, collection_id: c })),
        );
        if (ins.error) dbFail(ins.error);
      }
      return ok(true);
    } catch (e) {
      return toFailure(e);
    }
  });

/** Registers an already-uploaded image (URL). Direct uploads arrive with the admin dashboard. */
export const addProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => imageInput.parse(d))
  .handler(async ({ data: d, context }) => {
    try {
      await guard(context.supabase, context.userId);
      if (d.isPrimary) {
        const clr = await context.supabase
          .from("product_images")
          .update({ is_primary: false })
          .eq("product_id", d.productId);
        if (clr.error) dbFail(clr.error);
      }
      const { data, error } = await context.supabase
        .from("product_images")
        .insert({
          product_id: d.productId,
          url: d.url,
          alt: d.alt,
          sort_order: d.sortOrder,
          is_primary: d.isPrimary,
          variant_id: d.variantId ?? null,
        })
        .select("id")
        .single();
      if (error) dbFail(error);
      return ok(data);
    } catch (e) {
      return toFailure(e);
    }
  });
