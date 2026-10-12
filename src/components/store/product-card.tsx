import { Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import type { ProductSummary } from "@/features/catalog/schemas";
import { useWishlist } from "@/features/wishlist/use-wishlist";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Price } from "./price";

export function WishlistButton({
  productId,
  name,
  className,
}: {
  productId: string;
  name: string;
  className?: string;
}) {
  const w = useWishlist();
  const on = w.has(productId);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        w.toggle(productId);
      }}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      className={cn(
        "grid size-10 place-items-center rounded-full bg-background/85 text-foreground transition hover:bg-background",
        className,
      )}
    >
      <Heart
        className={cn("size-[18px] transition", on && "fill-accent text-accent")}
        strokeWidth={1.5}
      />
    </button>
  );
}

export function ProductCard({ p, eager }: { p: ProductSummary; eager?: boolean }) {
  return (
    <article className="group relative">
      <Link
        to="/products/$slug"
        params={{ slug: p.slug }}
        className="block focus-visible:outline-offset-4"
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-muted">
          {p.imageUrl && (
            <img
              src={p.imageUrl}
              alt={p.imageAlt ?? p.name}
              width={960}
              height={1200}
              loading={eager ? "eager" : "lazy"}
              className="size-full object-cover transition-transform duration-700 ease-editorial group-hover:scale-[1.03]"
            />
          )}
          {!p.inStock && (
            <span className="absolute bottom-3 left-3 bg-background/90 px-2 py-1 text-[0.65rem] uppercase tracking-[0.2em]">
              Sold out
            </span>
          )}
        </div>
        <div className="mt-4 space-y-1.5 pr-2">
          <h3 className="font-display text-lg leading-tight">{p.name}</h3>
          <Price price={p.pricePaise} compareAt={p.compareAtPaise} />
          {p.colors.length > 0 && (
            <div
              className="flex items-center gap-1.5 pt-1"
              aria-label={`Colours: ${p.colors.map((c) => c.name).join(", ")}`}
            >
              {p.colors.slice(0, 4).map((c) => (
                <span
                  key={c.name}
                  className="size-3 rounded-full border border-foreground/20"
                  style={{ backgroundColor: c.hex ?? undefined }}
                />
              ))}
            </div>
          )}
        </div>
      </Link>
      <WishlistButton productId={p.id} name={p.name} className="absolute right-3 top-3" />
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden>
      <Skeleton className="aspect-[4/5] w-full rounded-none" />
      <Skeleton className="mt-4 h-5 w-3/4" />
      <Skeleton className="mt-2 h-4 w-1/3" />
    </div>
  );
}

export function ProductGrid({
  items,
  eagerCount = 0,
}: {
  items: ProductSummary[];
  eagerCount?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:gap-y-14">
      {items.map((p, i) => (
        <li key={p.id}>
          <ProductCard p={p} eager={i < eagerCount} />
        </li>
      ))}
    </ul>
  );
}
