import { createFileRoute } from "@tanstack/react-router";
import { AppError } from "@/lib/errors";
import { publicJson, SLUG_RE } from "@/lib/api-response.server";
import { getProductService } from "@/features/catalog/catalog.server";

/** GET /api/v1/products/:slug — published product with variants, prices and availability. */
export const Route = createFileRoute("/api/v1/products/$slug")({
  server: {
    handlers: {
      GET: ({ params }) =>
        publicJson(async () => {
          if (!SLUG_RE.test(params.slug)) throw new AppError("VALIDATION_ERROR", "Invalid slug");
          return getProductService(params.slug);
        }, "Product not found"),
    },
  },
});
