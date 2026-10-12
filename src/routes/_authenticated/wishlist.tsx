import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getWishlist } from "@/features/wishlist/wishlist.functions";
import { useSession } from "@/features/auth/auth-context";
import { ProductCardSkeleton, ProductGrid } from "@/components/store/product-card";
import { EmptyState, ErrorState } from "@/components/store/states";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/wishlist")({
  head: () => ({
    meta: [
      { title: "Wishlist — LEZIVA" },
      { name: "description", content: "Pieces you've saved at LEZIVA." },
      { property: "og:title", content: "Wishlist — LEZIVA" },
      { property: "og:description", content: "Pieces you've saved at LEZIVA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Wishlist,
});

function Wishlist() {
  const { session } = useSession();
  const fetchList = useServerFn(getWishlist);
  const q = useQuery({
    queryKey: ["wishlist", "items", session?.user.id],
    queryFn: () => fetchList(),
    enabled: !!session,
  });
  return (
    <main className="mx-auto max-w-wide px-4 py-12 md:px-10">
      <p className="eyebrow">Saved</p>
      <h1 className="mt-3 text-5xl">Wishlist</h1>
      <div className="mt-10">
        {q.isError ? (
          <ErrorState onRetry={() => q.refetch()} />
        ) : !q.data ? (
          <div className="grid grid-cols-2 gap-6 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : q.data.length === 0 ? (
          <EmptyState
            title="Nothing saved yet"
            body="Tap the heart on any piece to keep it here."
            action={
              <Button asChild variant="outline">
                <Link to="/shop">Explore the collection</Link>
              </Button>
            }
          />
        ) : (
          <ProductGrid
            items={q.data.map((p) => ({
              ...p,
              hoverImageUrl: null,
              colors: [],
              sizes: [],
              inStock: true,
            }))}
          />
        )}
      </div>
    </main>
  );
}
