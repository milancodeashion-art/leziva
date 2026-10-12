import { createFileRoute } from "@tanstack/react-router";
import { publicJson } from "@/lib/api-response.server";
import { listCollectionsService } from "@/features/catalog/catalog.server";

export const Route = createFileRoute("/api/v1/collections/")({
  server: { handlers: { GET: () => publicJson(listCollectionsService) } },
});
