import { z } from "zod";

/** Strict schemas: unknown keys are rejected (mass-assignment protection). Money in integer paise. */
const slug = z.string().regex(/^[a-z0-9-]{1,100}$/, "Use lowercase letters, numbers and hyphens");
const paise = z.number().int().positive().max(100_000_000);
const optText = (max: number) => z.string().trim().max(max).nullable().optional();

export const priceFields = z
  .object({ pricePaise: paise, compareAtPaise: paise.nullable().optional() })
  .refine((v) => v.compareAtPaise == null || v.compareAtPaise > v.pricePaise, {
    message: "Compare-at price must be higher than the selling price",
    path: ["compareAtPaise"],
  });

export const productInput = z
  .object({
    name: z.string().trim().min(2).max(140),
    slug,
    categoryId: z.string().uuid(),
    shortDescription: optText(300),
    description: optText(5000),
    fabric: optText(200),
    care: optText(500),
    seoTitle: optText(70),
    seoDescription: optText(170),
    isFeatured: z.boolean().default(false),
    isNewArrival: z.boolean().default(false),
    recommendedRank: z.number().int().min(0).max(10000).default(100),
    pricePaise: paise,
    compareAtPaise: paise.nullable().optional(),
  })
  .strict()
  .refine((v) => v.compareAtPaise == null || v.compareAtPaise > v.pricePaise, {
    message: "Compare-at price must be higher than the selling price",
    path: ["compareAtPaise"],
  });

export const productUpdateInput = z
  .object({ id: z.string().uuid(), patch: z.record(z.string(), z.unknown()) })
  .strict();

export const statusInput = z
  .object({ id: z.string().uuid(), status: z.enum(["draft", "published", "archived"]) })
  .strict();

export const variantInput = z
  .object({
    id: z.string().uuid().optional(),
    productId: z.string().uuid(),
    sku: z.string().regex(/^[A-Za-z0-9._-]{2,40}$/),
    size: z.string().trim().min(1).max(20).default("Free Size"),
    color: z.string().trim().min(1).max(40),
    colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
    pricePaise: paise.nullable().optional(),
    compareAtPaise: paise.nullable().optional(),
    weightGrams: z.number().int().min(1).max(50000).nullable().optional(),
    lengthMm: z.number().int().positive().nullable().optional(),
    widthMm: z.number().int().positive().nullable().optional(),
    heightMm: z.number().int().positive().nullable().optional(),
    lowStockThreshold: z.number().int().min(0).max(1000).default(3),
    isActive: z.boolean().default(true),
  })
  .strict()
  .refine(
    (v) => v.compareAtPaise == null || (v.pricePaise != null && v.compareAtPaise > v.pricePaise),
    { message: "Compare-at needs a lower variant price", path: ["compareAtPaise"] },
  );

export const inventoryInput = z
  .object({
    variantId: z.string().uuid(),
    delta: z.number().int().min(-100000).max(100000).refine((n) => n !== 0, "Change cannot be zero"),
    reason: z.enum(["initial", "restock", "correction", "damage", "return"]),
    note: z.string().trim().max(300).optional(),
  })
  .strict();

export const categoryInput = z
  .object({
    id: z.string().uuid().optional(),
    slug: z.string().regex(/^[a-z0-9-]{1,60}$/),
    name: z.string().trim().min(1).max(80),
    description: optText(500),
    imageUrl: z.string().url().startsWith("https://").nullable().optional(),
    parentId: z.string().uuid().nullable().optional(),
    sortOrder: z.number().int().min(0).max(10000).default(0),
    isPublished: z.boolean().default(true),
  })
  .strict();

export const collectionInput = categoryInput.omit({ parentId: true });

export const productCollectionsInput = z
  .object({ productId: z.string().uuid(), collectionIds: z.array(z.string().uuid()).max(20) })
  .strict();

/** Media metadata only: binaries live in storage, never in Postgres. */
export const imageInput = z
  .object({
    productId: z.string().uuid(),
    url: z.string().url().startsWith("https://"),
    alt: z.string().trim().min(3).max(200),
    sortOrder: z.number().int().min(0).max(100).default(0),
    isPrimary: z.boolean().default(false),
    variantId: z.string().uuid().nullable().optional(),
  })
  .strict();

/** Fields an admin may patch on a product; status goes through setProductStatus. */
export const PRODUCT_PATCHABLE = {
  name: "name",
  slug: "slug",
  categoryId: "category_id",
  shortDescription: "short_description",
  description: "description",
  fabric: "fabric",
  care: "care",
  seoTitle: "seo_title",
  seoDescription: "seo_description",
  isFeatured: "is_featured",
  isNewArrival: "is_new_arrival",
  recommendedRank: "recommended_rank",
  pricePaise: "price_paise",
  compareAtPaise: "compare_at_paise",
} as const;
