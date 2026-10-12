import { createFileRoute } from "@tanstack/react-router";
import { AppError } from "@/lib/errors";
import { publicJson, SLUG_RE } from "@/lib/api-response.server";
import { getCategoryService, listProductsService, parseListQuery } from "@/features/catalog/catalog.server";

/** GET /api/v1/categories/:slug — category plus its first page of products (same filters as /products). */
export const Route = createFileRoute("/api/v1/categories/$slug")({
  server: {
    handlers: {
      GET: ({ params, request }) =>
        publicJson(async () => {
          if (!SLUG_RE.test(params.slug)) throw new AppError("VALIDATION_ERROR", "Invalid slug");
          const category = await getCategoryService(params.slug);
          if (!category) return null;
          const products = await listProductsService(parseListQuery(new URL(request.url), { category: params.slug }));
          return { category, products };
        }, "Category not found"),
    },
  },
});
