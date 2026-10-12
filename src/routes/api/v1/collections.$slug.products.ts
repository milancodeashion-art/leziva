import { createFileRoute } from "@tanstack/react-router";
import { AppError } from "@/lib/errors";
import { publicJson, SLUG_RE } from "@/lib/api-response.server";
import { getCollectionService, listProductsService, parseListQuery } from "@/features/catalog/catalog.server";

/** GET /api/v1/collections/:slug/products */
export const Route = createFileRoute("/api/v1/collections/$slug/products")({
  server: {
    handlers: {
      GET: ({ params, request }) =>
        publicJson(async () => {
          if (!SLUG_RE.test(params.slug)) throw new AppError("VALIDATION_ERROR", "Invalid slug");
          const collection = await getCollectionService(params.slug);
          if (!collection) return null;
          const products = await listProductsService(parseListQuery(new URL(request.url), { collection: params.slug }));
          return { collection, products };
        }, "Collection not found"),
    },
  },
});
