import { queryOptions } from "@tanstack/react-query";
import {
  getFacets,
  getListingContext,
  getNavigation,
  getProduct,
  listProducts,
} from "./catalog.functions";
import type { ListInput, ListingSearch } from "./schemas";

export const navigationQuery = () =>
  queryOptions({ queryKey: ["nav"], queryFn: () => getNavigation(), staleTime: 5 * 60_000 });

export const facetsQuery = () =>
  queryOptions({ queryKey: ["facets"], queryFn: () => getFacets(), staleTime: 5 * 60_000 });

export const productsQuery = (input: ListInput) =>
  queryOptions({
    queryKey: ["products", input],
    queryFn: () => listProducts({ data: input }),
    staleTime: 60_000,
  });

export const listingContextQuery = (slug: string) =>
  queryOptions({
    queryKey: ["listing-ctx", slug],
    queryFn: () => getListingContext({ data: { slug } }),
    staleTime: 5 * 60_000,
  });

export const productQuery = (slug: string) =>
  queryOptions({
    queryKey: ["product", slug],
    queryFn: () => getProduct({ data: { slug } }),
    staleTime: 60_000,
  });

export function searchToInput(
  s: ListingSearch,
  scope: { category?: string; collection?: string; q?: string },
): ListInput {
  return {
    ...scope,
    sort: s.sort ?? "recommended",
    page: s.page ?? 1,
    ...(s.size ? { sizes: s.size } : {}),
    ...(s.color ? { colors: s.color } : {}),
    ...(s.min !== undefined ? { minPaise: s.min * 100 } : {}),
    ...(s.max !== undefined && (s.min === undefined || s.max >= s.min)
      ? { maxPaise: s.max * 100 }
      : {}),
    ...(s.instock ? { inStock: true } : {}),
  };
}
