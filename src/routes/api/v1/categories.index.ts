import { createFileRoute } from "@tanstack/react-router";
import { publicJson } from "@/lib/api-response.server";
import { listCategoriesService } from "@/features/catalog/catalog.server";

export const Route = createFileRoute("/api/v1/categories/")({
  server: { handlers: { GET: () => publicJson(listCategoriesService) } },
});
