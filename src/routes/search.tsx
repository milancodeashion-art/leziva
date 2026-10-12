import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search as SearchIcon, X } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { productsQuery } from "@/features/catalog/queries";
import { ProductCardSkeleton, ProductGrid } from "@/components/store/product-card";
import { EmptyState, ErrorState } from "@/components/store/states";

export const Route = createFileRoute("/search")({
  validateSearch: z.object({ q: z.string().trim().max(100).optional().catch(undefined) }),
  head: () => ({
    meta: [
      { title: "Search — LEZIVA" },
      { name: "description", content: "Search LEZIVA sarees, dresses, kurtis and more." },
      { property: "og:title", content: "Search — LEZIVA" },
      { property: "og:description", content: "Search the LEZIVA collection." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [value, setValue] = useState(q);
  useEffect(() => setValue(q), [q]);
  useEffect(() => {
    const t = setTimeout(() => {
      const next = value.trim();
      if (next !== q) navigate({ search: next ? { q: next } : {}, replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [value, q, navigate]);

  const enabled = q.length >= 2;
  const res = useQuery({
    ...productsQuery({ q, sort: "recommended", pageSize: 24 }),
    enabled,
    placeholderData: (p) => p,
  });

  return (
    <main className="mx-auto max-w-wide px-4 py-12 md:px-10">
      <h1 className="sr-only">Search</h1>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="mx-auto max-w-2xl">
        <label htmlFor="q" className="eyebrow">
          Search the collection
        </label>
        <div className="mt-3 flex items-center gap-3 border-b border-foreground/50 pb-2">
          <SearchIcon className="size-5" strokeWidth={1.5} aria-hidden />
          <input
            id="q"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value.slice(0, 100))}
            placeholder="Silk saree, linen, kurta…"
            className="min-w-0 flex-1 bg-transparent font-display text-3xl outline-none placeholder:text-muted-foreground/60"
          />
          {value && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setValue("")}
              className="grid size-9 place-items-center rounded-full hover:bg-secondary"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </form>

      <section className="mt-12" aria-live="polite">
        {!enabled ? (
          <p className="text-center text-sm text-muted-foreground">
            Type at least two letters to search.
          </p>
        ) : res.isError ? (
          <ErrorState onRetry={() => res.refetch()} />
        ) : !res.data ? (
          <div className="grid grid-cols-2 gap-6 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : res.data.items.length === 0 ? (
          <EmptyState
            title={`No results for “${q}”`}
            body="Check the spelling or try a broader word like ‘saree’ or ‘linen’."
          />
        ) : (
          <>
            <p className="mb-8 text-sm text-muted-foreground">
              {res.data.total} {res.data.total === 1 ? "result" : "results"} for “{q}”
            </p>
            <ProductGrid items={res.data.items} />
          </>
        )}
      </section>
    </main>
  );
}
