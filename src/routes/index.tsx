import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Ruler, ShieldCheck, Truck } from "lucide-react";
import hero from "@/assets/hero-editorial.jpg";
import campaign from "@/assets/campaign.jpg";
import loom from "@/assets/story-loom.jpg";
import { navigationQuery, productsQuery } from "@/features/catalog/queries";
import { ProductGrid } from "@/components/store/product-card";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { Button } from "@/components/ui/button";

const newArrivals = productsQuery({ collection: "new-arrivals", sort: "newest", pageSize: 6 });

export const Route = createFileRoute("/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(navigationQuery()),
      context.queryClient.ensureQueryData(newArrivals),
    ]),
  head: () => ({
    meta: [
      { title: "LEZIVA — Sarees, Kurtis & Contemporary Womenswear" },
      {
        name: "description",
        content: "Handwoven sarees, kurtis, dresses, co-ords and festive wear from LEZIVA.",
      },
      { property: "og:title", content: "LEZIVA — Sarees, Kurtis & Contemporary Womenswear" },
      {
        property: "og:description",
        content: "Handwoven sarees, kurtis, dresses, co-ords and festive wear.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const { data: nav } = useSuspenseQuery(navigationQuery());
  const { data: arrivals } = useSuspenseQuery(newArrivals);

  return (
    <main>
      {/* A — Hero */}
      <section className="relative mx-auto grid max-w-wide md:grid-cols-12 md:px-10 md:pt-10">
        <div className="relative md:col-span-7 md:col-start-6 md:row-start-1">
          <img
            src={hero}
            alt="Model in a deep blue silk saree with a coral border against an ivory wall"
            width={1280}
            height={1600}
            fetchPriority="high"
            className="aspect-[4/5] w-full animate-fade object-cover object-top md:aspect-[5/6]"
          />
        </div>
        <div className="relative z-10 -mt-24 bg-background px-6 pb-12 pt-8 md:col-span-6 md:col-start-1 md:row-start-1 md:mt-0 md:self-end md:bg-transparent md:px-0 md:pb-24">
          <p className="eyebrow animate-rise">The new season</p>
          <h1 className="mt-5 animate-rise text-6xl leading-[0.95] md:text-8xl">
            Heritage,
            <br />
            <em className="text-primary">worn lightly.</em>
          </h1>
          <p className="mt-6 max-w-sm animate-rise text-muted-foreground">
            Handwoven sarees and easy, modern ethnic wear — made to be lived in.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/shop/$slug" params={{ slug: "new-arrivals" }}>
                Shop new arrivals
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/shop/$slug" params={{ slug: "sarees" }}>
                Explore sarees
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* B — Categories */}
      <section className="mx-auto mt-20 max-w-wide px-4 md:mt-32 md:px-10" aria-labelledby="cats">
        <div className="flex items-end justify-between">
          <h2 id="cats" className="text-4xl md:text-5xl">
            Shop by category
          </h2>
          <Link
            to="/shop"
            className="text-xs uppercase tracking-[0.18em] underline-offset-4 hover:underline"
          >
            View all
          </Link>
        </div>
        <ul className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-5 md:gap-5">
          {nav.categories.map((c, i) => (
            <li key={c.slug} className={i === 0 ? "col-span-2 md:col-span-1" : ""}>
              <Link to="/shop/$slug" params={{ slug: c.slug }} className="group block">
                <div className="aspect-[3/4] overflow-hidden bg-muted">
                  {c.image_url && (
                    <img
                      src={c.image_url}
                      alt=""
                      width={480}
                      height={640}
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-700 ease-editorial group-hover:scale-105"
                    />
                  )}
                </div>
                <p className="mt-3 font-display text-xl">{c.name}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* C — New arrivals */}
      {arrivals.items.length > 0 && (
        <section className="mx-auto mt-24 max-w-wide px-4 md:mt-32 md:px-10" aria-labelledby="new">
          <div className="flex items-end justify-between">
            <div>
              <p className="eyebrow">Just in</p>
              <h2 id="new" className="mt-3 text-4xl md:text-5xl">
                New arrivals
              </h2>
            </div>
            <Link
              to="/shop/$slug"
              params={{ slug: "new-arrivals" }}
              className="text-xs uppercase tracking-[0.18em] underline-offset-4 hover:underline"
            >
              Shop all
            </Link>
          </div>
          <div className="mt-10">
            <ProductGrid items={arrivals.items} />
          </div>
        </section>
      )}
      {/* D — Best sellers: intentionally omitted until real order data exists. */}

      {/* E — Campaign */}
      <section className="relative mt-24 md:mt-36" aria-labelledby="campaign">
        <img
          src={campaign}
          alt="Two women in blue and coral silk walking through a sunlit stone courtyard"
          width={1600}
          height={912}
          loading="lazy"
          className="h-[70vh] min-h-[420px] w-full object-cover"
        />
        <div className="mx-auto -mt-28 max-w-wide px-4 md:px-10">
          <div className="relative max-w-md bg-background p-8 md:p-10">
            <p className="eyebrow">The festive edit</p>
            <h2 id="campaign" className="mt-3 text-4xl">
              Gold light, slow afternoons
            </h2>
            <p className="mt-4 text-sm text-muted-foreground">
              Zari, embroidery and silk for weddings, pujas and every celebration in between.
            </p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/shop/$slug" params={{ slug: "festive" }}>
                Discover festive
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* F — Story */}
      <section className="mx-auto mt-24 grid max-w-wide items-center gap-10 px-4 md:mt-36 md:grid-cols-12 md:px-10">
        <img
          src={loom}
          alt="An artisan's hands weaving blue silk with coral thread on a wooden handloom"
          width={1200}
          height={1408}
          loading="lazy"
          className="aspect-[6/7] w-full object-cover md:col-span-5"
        />
        <div className="md:col-span-5 md:col-start-8">
          <p className="eyebrow">Our story</p>
          <h2 className="mt-3 text-4xl md:text-5xl">Made slowly, worn often</h2>
          <p className="mt-6 leading-relaxed text-muted-foreground">
            LEZIVA brings India's textile traditions into a modern wardrobe — handloom weaves, block
            prints and hand embroidery, in silhouettes made for everyday life.
          </p>
          <Link
            to="/pages/$slug"
            params={{ slug: "about" }}
            className="mt-8 inline-block text-xs uppercase tracking-[0.18em] underline underline-offset-4"
          >
            Read more
          </Link>
        </div>
      </section>

      {/* G — Service */}
      <section className="mx-auto mt-24 max-w-wide border-y px-4 py-12 md:px-10">
        <ul className="grid gap-8 text-sm md:grid-cols-3">
          {[
            {
              icon: Truck,
              title: "Delivery across India",
              body: "Options for your PIN code are shown at checkout.",
              slug: "shipping-policy",
            },
            {
              icon: Ruler,
              title: "Find your fit",
              body: "Measurements for every size in our guide.",
              slug: "size-guide",
            },
            {
              icon: ShieldCheck,
              title: "Shop with care",
              body: "Your details are protected and never sold.",
              slug: "privacy-policy",
            },
          ].map(({ icon: Icon, ...s }) => (
            <li key={s.slug} className="flex gap-4">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={1.5} />
              <div>
                <Link
                  to="/pages/$slug"
                  params={{ slug: s.slug }}
                  className="font-display text-xl hover:underline"
                >
                  {s.title}
                </Link>
                <p className="mt-1 text-muted-foreground">{s.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* H — Newsletter */}
      <section className="mx-auto mt-24 max-w-wide px-4 text-center md:px-10">
        <h2 className="text-4xl md:text-5xl">Letters from the atelier</h2>
        <p className="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
          New collections and stories, a few times a month.
        </p>
        <div className="mx-auto mt-8 flex justify-center text-left">
          <NewsletterForm />
        </div>
      </section>
    </main>
  );
}
