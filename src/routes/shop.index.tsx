import { createFileRoute } from "@tanstack/react-router";
import { Listing } from "@/components/store/listing";
import { facetsQuery, productsQuery, searchToInput } from "@/features/catalog/queries";
import { listingSearchSchema } from "@/features/catalog/schemas";

export const Route = createFileRoute("/shop/")({
  validateSearch: listingSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(productsQuery(searchToInput(deps, {}))),
      context.queryClient.ensureQueryData(facetsQuery()),
    ]),
  head: () => ({
    meta: [
      { title: "Shop all — LEZIVA" },
      {
        name: "description",
        content: "Shop sarees, dresses, kurtis, co-ord sets and festive wear from LEZIVA.",
      },
      { property: "og:title", content: "Shop all — LEZIVA" },
      {
        property: "og:description",
        content: "Sarees, dresses, kurtis, co-ord sets and festive wear.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ShopAll,
});

function ShopAll() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Listing
      title="Shop all"
      description="The full LEZIVA wardrobe — from handwoven sarees to everyday linen."
      crumbs={[{ label: "Home", to: "/" }, { label: "Shop" }]}
      scope={{}}
      search={search}
      onSearch={(s) => navigate({ search: s })}
    />
  );
}
