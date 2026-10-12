import { z } from "zod";

export const SORTS = ["recommended", "newest", "price_asc", "price_desc", "name"] as const;
export const SORT_LABELS: Record<(typeof SORTS)[number], string> = {
  recommended: "Recommended",
  newest: "Newest",
  price_asc: "Price: low to high",
  price_desc: "Price: high to low",
  name: "Name: A to Z",
};
export const PAGE_SIZE = 12;

const csv = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => {
    if (!v) return undefined;
    const arr = (Array.isArray(v) ? v : v.split(","))
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const uniq = [...new Set(arr.map((s) => s.slice(0, 40)))];
    return uniq.length ? uniq : undefined;
  });

const rupees = z.coerce.number().int().min(0).max(1_000_000).optional().catch(undefined);

/** URL search params for listing pages. Invalid values are dropped, never thrown. */
export const listingSearchSchema = z.object({
  sort: z.enum(SORTS).optional().catch(undefined),
  size: csv.catch(undefined),
  color: csv.catch(undefined),
  min: rupees,
  max: rupees,
  instock: z.coerce.boolean().optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
});
export type ListingSearch = z.infer<typeof listingSearchSchema>;

export const listInputSchema = z.object({
  category: z
    .string()
    .regex(/^[a-z0-9-]{1,60}$/)
    .optional(),
  collection: z
    .string()
    .regex(/^[a-z0-9-]{1,60}$/)
    .optional(),
  q: z.string().trim().max(100).optional(),
  sizes: z.array(z.string().max(40)).max(12).optional(),
  colors: z.array(z.string().max(40)).max(12).optional(),
  minPaise: z.number().int().min(0).optional(),
  maxPaise: z.number().int().min(0).optional(),
  inStock: z.boolean().optional(),
  featured: z.boolean().optional(),
  sort: z.enum(SORTS).default("recommended"),
  page: z.number().int().min(1).max(500).default(1),
  pageSize: z.number().int().min(1).max(48).default(PAGE_SIZE),
}).refine((v) => v.minPaise === undefined || v.maxPaise === undefined || v.minPaise <= v.maxPaise, {
  message: "Minimum price must not exceed maximum price",
  path: ["minPaise"],
});
export type ListInput = z.input<typeof listInputSchema>;

export type ProductSummary = {
  id: string;
  slug: string;
  name: string;
  pricePaise: number;
  compareAtPaise: number | null;
  imageUrl: string | null;
  imageAlt: string | null;
  hoverImageUrl: string | null;
  colors: { name: string; hex: string | null }[];
  sizes: string[];
  inStock: boolean;
};
