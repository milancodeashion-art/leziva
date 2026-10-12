import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { useState, type FormEvent } from "react";
import { facetsQuery, productsQuery, searchToInput } from "@/features/catalog/queries";
import { PAGE_SIZE, SORTS, SORT_LABELS, type ListingSearch } from "@/features/catalog/schemas";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { ProductCardSkeleton, ProductGrid } from "./product-card";
import { EmptyState, ErrorState } from "./states";

type Props = {
  title: string;
  description?: string | null;
  crumbs: { label: string; to?: "/" | "/shop" }[];
  scope: { category?: string; collection?: string; q?: string };
  search: ListingSearch;
  onSearch: (next: ListingSearch) => void;
};

/** Removes empty keys so URLs stay clean. Any filter change resets the page. */
function clean(s: ListingSearch): ListingSearch {
  const out: ListingSearch = {};
  if (s.sort && s.sort !== "recommended") out.sort = s.sort;
  if (s.size?.length) out.size = s.size;
  if (s.color?.length) out.color = s.color;
  if (s.min !== undefined) out.min = s.min;
  if (s.max !== undefined) out.max = s.max;
  if (s.instock) out.instock = true;
  if (s.page && s.page > 1) out.page = s.page;
  return out;
}

export function Listing({ title, description, crumbs, scope, search, onSearch }: Props) {
  const input = searchToInput(search, scope);
  // First render suspends (matches SSR); later filter changes keep the previous grid visible.
  const first = useSuspenseQuery(productsQuery(input));
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);
  const live = useQuery({ ...productsQuery(input), placeholderData: keepPreviousData });
  const q = { ...live, data: live.data ?? first.data };
  const [filtersOpen, setFiltersOpen] = useState(false);
  const update = (patch: Partial<ListingSearch>, keepPage = false) =>
    onSearch(clean({ ...search, ...patch, ...(keepPage ? {} : { page: undefined }) }));

  const activeCount =
    (search.size?.length ?? 0) +
    (search.color?.length ?? 0) +
    (search.min !== undefined || search.max !== undefined ? 1 : 0) +
    (search.instock ? 1 : 0);
  const page = search.page ?? 1;
  const total = q.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="mx-auto max-w-wide px-4 pb-10 pt-8 md:px-10 md:pt-12">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex flex-wrap gap-2">
          {crumbs.map((c, i) => (
            <li key={c.label} className="flex gap-2">
              {c.to ? (
                <Link to={c.to} className="hover:text-foreground">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page">{c.label}</span>
              )}
              {i < crumbs.length - 1 && <span aria-hidden>/</span>}
            </li>
          ))}
        </ol>
      </nav>
      <header className="mt-6 max-w-2xl">
        <h1 className="text-5xl md:text-6xl">{title}</h1>
        {description && <p className="mt-4 text-muted-foreground">{description}</p>}
      </header>

      <div className="sticky top-16 z-30 -mx-4 mt-10 flex items-center justify-between gap-3 border-y bg-background/95 px-4 py-3 md:top-20 md:-mx-10 md:px-10">
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className="flex items-center gap-2 text-[0.75rem] uppercase tracking-[0.18em]"
        >
          <SlidersHorizontal className="size-4" strokeWidth={1.5} /> Filter
          {activeCount > 0 && ` (${activeCount})`}
        </button>
        <p className="hidden text-xs text-muted-foreground sm:block" aria-live="polite">
          {q.data ? `${total} ${total === 1 ? "piece" : "pieces"}` : ""}
        </p>
        <label className="flex items-center gap-2 text-[0.75rem] uppercase tracking-[0.18em]">
          <span className="sr-only sm:not-sr-only">Sort</span>
          <select
            value={search.sort ?? "recommended"}
            onChange={(e) => update({ sort: e.target.value as ListingSearch["sort"] })}
            className="cursor-pointer bg-transparent py-1 text-[0.75rem] uppercase tracking-[0.12em] outline-none"
          >
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="mt-10" aria-busy={q.isFetching}>
        {q.isError && !q.data ? (
          <ErrorState onRetry={() => q.refetch()} />
        ) : !q.data ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6">
            {Array.from({ length: 6 }, (_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </div>
        ) : q.data.items.length === 0 ? (
          <EmptyState
            title="Nothing matches yet"
            body="Try removing a filter or browse the full collection."
            action={
              activeCount > 0 ? (
                <Button variant="outline" onClick={() => onSearch(clean({ sort: search.sort }))}>
                  Clear filters
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link to="/shop">Shop all</Link>
                </Button>
              )
            }
          />
        ) : (
          <div className={cn("transition-opacity", q.isFetching && "opacity-60")}>
            <ProductGrid items={q.data.items} eagerCount={3} />
          </div>
        )}
      </section>

      {pages > 1 && (
        <nav
          aria-label="Pagination"
          className="mt-16 flex items-center justify-center gap-6 text-sm"
        >
          <Button
            variant="ghost"
            disabled={page <= 1}
            onClick={() => update({ page: page - 1 }, true)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button
            variant="ghost"
            disabled={page >= pages}
            onClick={() => update({ page: page + 1 }, true)}
          >
            Next
          </Button>
        </nav>
      )}

      <FiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        search={search}
        onApply={(s) => {
          onSearch(clean({ ...s, sort: search.sort }));
          setFiltersOpen(false);
        }}
      />
    </main>
  );
}

function FiltersSheet({
  open,
  onOpenChange,
  search,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  search: ListingSearch;
  onApply: (s: ListingSearch) => void;
}) {
  const { data: facets } = useSuspenseQuery(facetsQuery());
  const [sizes, setSizes] = useState<string[]>(search.size ?? []);
  const [colors, setColors] = useState<string[]>(search.color ?? []);
  const toggle = (arr: string[], v: string) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const num = (k: string) => {
      const v = String(fd.get(k) ?? "").trim();
      const n = Number(v);
      return v && Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
    };
    let min = num("min");
    let max = num("max");
    if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
    onApply({
      size: sizes,
      color: colors,
      min,
      max,
      instock: fd.get("instock") === "on" || undefined,
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setSizes(search.size ?? []);
          setColors(search.color ?? []);
        }
        onOpenChange(o);
      }}
    >
      <SheetContent side="left" className="flex w-[88vw] max-w-sm flex-col bg-background">
        <SheetHeader>
          <SheetTitle className="font-display text-3xl font-normal">Filter</SheetTitle>
          <SheetDescription className="sr-only">Refine products</SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="flex flex-1 flex-col overflow-y-auto">
          <fieldset className="mt-6">
            <legend className="eyebrow">Size</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {facets.sizes.map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={sizes.includes(s)}
                  onClick={() => setSizes(toggle(sizes, s))}
                  className={cn(
                    "min-w-11 border px-3 py-2 text-sm transition",
                    sizes.includes(s)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:border-foreground",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-8">
            <legend className="eyebrow">Colour</legend>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {facets.colors.map((c) => (
                <button
                  type="button"
                  key={c.name}
                  aria-pressed={colors.includes(c.name)}
                  onClick={() => setColors(toggle(colors, c.name))}
                  className={cn(
                    "flex items-center gap-2 border px-3 py-2 text-left text-sm transition",
                    colors.includes(c.name)
                      ? "border-primary"
                      : "border-border hover:border-foreground",
                  )}
                >
                  <span
                    className="size-3.5 shrink-0 rounded-full border border-foreground/20"
                    style={{ backgroundColor: c.hex ?? undefined }}
                  />
                  {c.name}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-8">
            <legend className="eyebrow">Price (₹)</legend>
            <div className="mt-3 flex items-center gap-3">
              <input
                name="min"
                inputMode="numeric"
                aria-label="Minimum price"
                placeholder="Min"
                defaultValue={search.min ?? ""}
                className="h-11 w-full border bg-transparent px-3 text-sm"
              />
              <span aria-hidden>–</span>
              <input
                name="max"
                inputMode="numeric"
                aria-label="Maximum price"
                placeholder="Max"
                defaultValue={search.max ?? ""}
                className="h-11 w-full border bg-transparent px-3 text-sm"
              />
            </div>
          </fieldset>
          <label className="mt-8 flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="instock"
              defaultChecked={!!search.instock}
              className="size-4 accent-primary"
            />{" "}
            In stock only
          </label>
          <div className="mt-auto grid gap-2 pt-8">
            <Button type="submit" size="lg">
              Show results
            </Button>
            <Button type="button" variant="ghost" onClick={() => onApply({})}>
              Clear all
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
