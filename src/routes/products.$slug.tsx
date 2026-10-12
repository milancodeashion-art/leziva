import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { productQuery, productsQuery } from "@/features/catalog/queries";
import { useCart } from "@/features/cart/cart-context";
import { pincodeSchema } from "@/features/addresses/schemas";
import { Price } from "@/components/store/price";
import { ProductGrid, WishlistButton } from "@/components/store/product-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/products/$slug")({
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(productQuery(params.slug));
    if (!p) throw notFound();
    return { name: p.name, description: p.description, image: p.images[0]?.url ?? null };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.name} — LEZIVA` : "Product — LEZIVA";
    const desc = loaderData?.description?.slice(0, 155) ?? "LEZIVA womenswear.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  notFoundComponent: () => (
    <main className="mx-auto max-w-md py-32 text-center">
      <h1 className="text-4xl">This piece isn't available</h1>
      <Link to="/shop" className="mt-6 inline-block underline">
        Continue shopping
      </Link>
    </main>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const { data: p } = useSuspenseQuery(productQuery(slug));
  const cart = useCart();
  const navigate = useNavigate();
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [showError, setShowError] = useState(false);

  const colors = useMemo(() => {
    const m = new Map<string, string | null>();
    p?.variants.forEach((v) => !m.has(v.color) && m.set(v.color, v.color_hex));
    return [...m].map(([name, hex]) => ({ name, hex }));
  }, [p]);
  const [color, setColor] = useState<string | null>(colors.length === 1 ? colors[0]!.name : null);
  const sizesForColor = useMemo(
    () => (p?.variants ?? []).filter((v) => !color || v.color === color),
    [p, color],
  );
  const singleSize = new Set(p?.variants.map((v) => v.size)).size === 1;
  const [size, setSize] = useState<string | null>(
    singleSize ? (p?.variants[0]?.size ?? null) : null,
  );

  const related = useQuery({
    ...productsQuery({ category: p?.category?.slug, sort: "recommended", pageSize: 5 }),
    enabled: !!p?.category?.slug,
  });

  if (!p) return null;
  const variant = p.variants.find((v) => v.color === color && v.size === size) ?? null;
  const anyInStock = p.variants.some((v) => v.available > 0);

  async function add(goToBag: boolean) {
    if (!variant || variant.available <= 0) {
      setShowError(true);
      return;
    }
    try {
      const res = await cart.add(variant.id, 1);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
    } catch {
      toast.error("We couldn't add this to your bag. Please try again.");
      return;
    }
    if (goToBag) navigate({ to: "/cart" });
    else {
      cart.setOpen(true);
      toast.success(`${p!.name} added to your bag`);
    }
  }

  return (
    <main className="mx-auto max-w-wide px-4 pb-10 pt-6 md:px-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link to="/" className="hover:text-foreground">
              Home
            </Link>{" "}
            /
          </li>
          {p.category && (
            <li>
              <Link
                to="/shop/$slug"
                params={{ slug: p.category.slug }}
                className="hover:text-foreground"
              >
                {p.category.name}
              </Link>{" "}
              /
            </li>
          )}
          <li aria-current="page">{p.name}</li>
        </ol>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:gap-16">
        {/* Gallery */}
        <section className="lg:col-span-7" aria-label="Product images">
          <div
            className="flex snap-x snap-mandatory gap-2 overflow-x-auto lg:block lg:overflow-visible"
            onScroll={(e) => {
              const el = e.currentTarget;
              setActive(Math.round(el.scrollLeft / el.clientWidth));
            }}
          >
            {p.images.map((img, i) => (
              <button
                key={img.url}
                type="button"
                onClick={() => {
                  setActive(i);
                  setZoom(true);
                }}
                className={cn("w-full shrink-0 snap-center bg-muted", i !== active && "lg:hidden")}
                aria-label={`Enlarge image ${i + 1}`}
              >
                <img
                  src={img.url}
                  alt={img.alt}
                  width={960}
                  height={1200}
                  loading={i === 0 ? "eager" : "lazy"}
                  className="aspect-[4/5] w-full animate-fade object-cover"
                />
              </button>
            ))}
          </div>
          {p.images.length > 1 && (
            <div className="mt-3 flex gap-2">
              {p.images.map((img, i) => (
                <button
                  key={img.url}
                  type="button"
                  aria-label={`Show image ${i + 1}`}
                  aria-current={i === active}
                  onClick={() => setActive(i)}
                  className={cn(
                    "w-16 border-2 transition",
                    i === active ? "border-primary" : "border-transparent opacity-70",
                  )}
                >
                  <img
                    src={img.url}
                    alt=""
                    width={64}
                    height={80}
                    loading="lazy"
                    className="aspect-[4/5] w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Details */}
        <section className="lg:col-span-5 lg:pt-6">
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-4xl leading-tight md:text-5xl">{p.name}</h1>
            <WishlistButton productId={p.id} name={p.name} className="shrink-0 border" />
          </div>
          <Price
            price={variant?.price_paise ?? p.price_paise}
            compareAt={variant?.price_paise ? variant.compare_at_paise : p.compare_at_paise}
            className="mt-4 text-base"
          />
          <p className="mt-1 text-xs text-muted-foreground">Inclusive of all taxes</p>

          {colors.length > 0 && (
            <fieldset className="mt-8">
              <legend className="eyebrow">
                Colour
                {color && (
                  <span className="ml-2 normal-case tracking-normal text-foreground">{color}</span>
                )}
              </legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {colors.map((c) => {
                  const avail = p.variants.some((v) => v.color === c.name && v.available > 0);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      aria-pressed={color === c.name}
                      aria-label={`${c.name}${avail ? "" : " (sold out)"}`}
                      onClick={() => {
                        setColor(c.name);
                        setShowError(false);
                      }}
                      className={cn(
                        "grid size-11 place-items-center rounded-full border-2 transition",
                        color === c.name ? "border-primary" : "border-transparent",
                        !avail && "opacity-40",
                      )}
                    >
                      <span
                        className="size-8 rounded-full border border-foreground/20"
                        style={{ backgroundColor: c.hex ?? undefined }}
                      />
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <fieldset className="mt-8">
            <div className="flex items-baseline justify-between">
              <legend className="eyebrow">
                Size
                {size && (
                  <span className="ml-2 normal-case tracking-normal text-foreground">{size}</span>
                )}
              </legend>
              <Link
                to="/pages/$slug"
                params={{ slug: "size-guide" }}
                className="text-xs underline underline-offset-4"
              >
                Size guide
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {[...new Set(p.variants.map((v) => v.size))].map((s) => {
                const v = sizesForColor.find((x) => x.size === s);
                const avail = !!v && v.available > 0;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!avail}
                    aria-pressed={size === s}
                    onClick={() => {
                      setSize(s);
                      setShowError(false);
                    }}
                    className={cn(
                      "min-w-12 border px-4 py-2.5 text-sm transition disabled:cursor-not-allowed disabled:text-muted-foreground disabled:line-through",
                      size === s
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border hover:border-foreground",
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <p className="mt-6 text-sm" aria-live="polite">
            {!anyInStock ? (
              <span className="text-destructive">Sold out</span>
            ) : variant ? (
              variant.available > 0 ? (
                variant.available <= 3 ? (
                  `In stock — ${variant.available} left`
                ) : (
                  "In stock"
                )
              ) : (
                <span className="text-destructive">Sold out in this option</span>
              )
            ) : null}
          </p>
          {showError && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              Please choose {!color ? "a colour" : "a size"} that's in stock.
            </p>
          )}

          <div className="mt-6 grid gap-3">
            <Button size="lg" onClick={() => add(false)} disabled={!anyInStock}>
              Add to bag
            </Button>
            <Button size="lg" variant="outline" onClick={() => add(true)} disabled={!anyInStock}>
              Buy now
            </Button>
          </div>

          <PincodeCheck />

          <Accordion type="multiple" defaultValue={["desc"]} className="mt-8 border-t">
            {p.description && (
              <AccordionItem value="desc">
                <AccordionTrigger className="font-display text-xl font-normal">
                  Description
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {p.description}
                </AccordionContent>
              </AccordionItem>
            )}
            {(p.fabric || p.care) && (
              <AccordionItem value="fabric">
                <AccordionTrigger className="font-display text-xl font-normal">
                  Fabric & care
                </AccordionTrigger>
                <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                  {p.fabric && <p>{p.fabric}</p>}
                  {p.care && <p>{p.care}</p>}
                </AccordionContent>
              </AccordionItem>
            )}
            <AccordionItem value="ship">
              <AccordionTrigger className="font-display text-xl font-normal">
                Shipping & returns
              </AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                Delivery options and charges are shown at checkout. Read our{" "}
                <Link to="/pages/$slug" params={{ slug: "shipping-policy" }} className="underline">
                  shipping
                </Link>{" "}
                and{" "}
                <Link to="/pages/$slug" params={{ slug: "returns-policy" }} className="underline">
                  returns
                </Link>{" "}
                policies.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
      </div>

      {related.data && related.data.items.filter((r) => r.id !== p.id).length > 0 && (
        <section className="mt-24">
          <h2 className="text-4xl">You may also like</h2>
          <div className="mt-10">
            <ProductGrid items={related.data.items.filter((r) => r.id !== p.id).slice(0, 3)} />
          </div>
        </section>
      )}

      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-w-4xl border-0 bg-background p-0">
          <DialogTitle className="sr-only">{p.name} — enlarged image</DialogTitle>
          {p.images[active] && (
            <img
              src={p.images[active].url}
              alt={p.images[active].alt}
              className="max-h-[90vh] w-full object-contain"
            />
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}

function PincodeCheck() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = pincodeSchema.safeParse(new FormData(e.currentTarget).get("pin"));
    // Live serviceability arrives with the shipping integration; no estimate is invented here.
    setMsg(
      r.success
        ? {
            ok: true,
            text: `PIN ${r.data} saved. Delivery options for your area will be confirmed at checkout.`,
          }
        : { ok: false, text: r.error.issues[0]!.message },
    );
  }
  return (
    <form onSubmit={onSubmit} className="mt-8" noValidate>
      <label htmlFor="pin" className="eyebrow">
        Delivery
      </label>
      <div className="mt-3 flex border-b border-foreground/40">
        <input
          id="pin"
          name="pin"
          inputMode="numeric"
          maxLength={6}
          placeholder="Enter PIN code"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none"
        />
        <button type="submit" className="px-2 text-[0.72rem] uppercase tracking-[0.18em]">
          Check
        </button>
      </div>
      <p
        aria-live="polite"
        className={cn(
          "mt-2 min-h-5 text-xs",
          msg && !msg.ok ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {msg?.text}
      </p>
    </form>
  );
}
