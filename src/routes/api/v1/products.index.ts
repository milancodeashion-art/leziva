import { createFileRoute } from "@tanstack/react-router";
import { publicJson } from "@/lib/api-response.server";
import { listProductsService, parseListQuery } from "@/features/catalog/catalog.server";

/** GET /api/v1/products — published products; search, filters, sort, bounded pagination. */
export const Route = createFileRoute("/api/v1/products/")({
  server: {
    handlers: {
      GET: ({ request }) => publicJson(() => listProductsService(parseListQuery(new URL(request.url)))),
    },
  },
});
