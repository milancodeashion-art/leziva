import { createFileRoute, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Listing } from "@/components/store/listing";
import {
  facetsQuery,
  listingContextQuery,
  productsQuery,
  searchToInput,
} from "@/features/catalog/queries";
import { listingSearchSchema } from "@/features/catalog/schemas";

export const Route = createFileRoute("/shop/$slug")({
  validateSearch: listingSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps }) => {
    const ctx = await context.queryClient.ensureQueryData(listingContextQuery(params.slug));
    if (!ctx) throw notFound();
    const scope = ctx.kind === "category" ? { category: ctx.slug } : { collection: ctx.slug };
    await Promise.all([
      context.queryClient.ensureQueryData(productsQuery(searchToInput(deps, scope))),
      context.queryClient.ensureQueryData(facetsQuery()),
    ]);
    return { name: ctx.name, description: ctx.description };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.name} — LEZIVA` : "Collection — LEZIVA";
    const desc = loaderData?.description ?? "Shop LEZIVA womenswear.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  notFoundComponent: () => (
    <main className="mx-auto max-w-md py-32 text-center">
      <h1 className="text-4xl">Collection not found</h1>
      <a href="/shop" className="mt-6 inline-block underline">
        Shop all
      </a>
    </main>
  ),
  component: CategoryPage,
});

function CategoryPage() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: ctx } = useSuspenseQuery(listingContextQuery(slug));
  if (!ctx) return null;
  const scope = ctx.kind === "category" ? { category: ctx.slug } : { collection: ctx.slug };
  return (
    <Listing
      key={slug}
      title={ctx.name}
      description={ctx.description}
      crumbs={[{ label: "Home", to: "/" }, { label: "Shop", to: "/shop" }, { label: ctx.name }]}
      scope={scope}
      search={search}
      onSearch={(s) => navigate({ search: s })}
    />
  );
}
