import { Link } from "@tanstack/react-router";
import { Heart, Menu, Search, ShoppingBag, User } from "lucide-react";
import { useState } from "react";
import { SITE } from "@/config/site";
import { useCart } from "@/features/cart/cart-context";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

const iconBtn =
  "relative grid size-10 place-items-center rounded-full transition hover:bg-secondary";

export function SiteHeader() {
  const cart = useCart();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      {SITE.announcement.enabled && (
        <div className="bg-surface-ink px-4 py-2 text-center text-[0.7rem] uppercase tracking-[0.22em] text-surface-ink-foreground">
          <Link
            to="/shop/$slug"
            params={{ slug: SITE.announcement.slug }}
            className="block truncate hover:underline"
          >
            {SITE.announcement.text}
          </Link>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid h-16 max-w-wide grid-cols-[1fr_auto_1fr] items-center px-4 md:h-20 md:px-10">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={`${iconBtn} xl:hidden`}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu className="size-5" strokeWidth={1.5} />
            </button>
            <nav aria-label="Main" className="hidden xl:block">
              <ul className="flex items-center gap-6 whitespace-nowrap text-[0.74rem] uppercase tracking-[0.14em]">
                {SITE.mainNav.map((n) => (
                  <li key={n.label}>
                    <ShopLink
                      slug={n.slug}
                      className="border-b border-transparent py-1 transition hover:border-foreground data-[status=active]:border-primary data-[status=active]:text-primary"
                    >
                      {n.label}
                    </ShopLink>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <Link to="/" className="wordmark text-xl md:text-2xl" aria-label="LEZIVA home">
            LEZIVA
          </Link>

          <div className="flex items-center justify-end gap-0.5">
            <Link to="/search" className={iconBtn} aria-label="Search">
              <Search className="size-5" strokeWidth={1.5} />
            </Link>
            <Link to="/account" className={`${iconBtn} hidden sm:grid`} aria-label="Account">
              <User className="size-5" strokeWidth={1.5} />
            </Link>
            <Link to="/wishlist" className={`${iconBtn} hidden sm:grid`} aria-label="Wishlist">
              <Heart className="size-5" strokeWidth={1.5} />
            </Link>
            <button
              type="button"
              className={iconBtn}
              onClick={() => cart.setOpen(true)}
              aria-label={`Shopping bag, ${cart.count} items`}
            >
              <ShoppingBag className="size-5" strokeWidth={1.5} />
              {cart.count > 0 && (
                <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.6rem] leading-4 text-primary-foreground">
                  {cart.count}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" id="mobile-menu" className="w-[86vw] max-w-sm bg-background">
          <SheetHeader>
            <SheetTitle className="wordmark text-left text-xl">LEZIVA</SheetTitle>
          </SheetHeader>
          <nav aria-label="Mobile" className="mt-8">
            <ul className="space-y-1">
              {[
                ...SITE.mainNav,
                { label: "Co-ord Sets", slug: "co-ord-sets" },
                { label: "Festive", slug: "festive" },
              ].map((n) => (
                <li key={n.label}>
                  <ShopLink
                    slug={n.slug}
                    onClick={() => setMenuOpen(false)}
                    className="block py-3 font-display text-2xl"
                  >
                    {n.label}
                  </ShopLink>
                </li>
              ))}
            </ul>
            <div className="mt-8 space-y-3 border-t pt-6 text-sm uppercase tracking-[0.16em]">
              <Link
                to="/search"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3"
              >
                <Search className="size-4" /> Search
              </Link>
              <Link
                to="/account"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3"
              >
                <User className="size-4" /> Account
              </Link>
              <Link
                to="/wishlist"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3"
              >
                <Heart className="size-4" /> Wishlist
              </Link>
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function ShopLink({
  slug,
  className,
  children,
  onClick,
}: {
  slug: string | null;
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return slug ? (
    <Link to="/shop/$slug" params={{ slug }} className={className} onClick={onClick}>
      {children}
    </Link>
  ) : (
    <Link to="/shop" activeOptions={{ exact: true }} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}
