import { createFileRoute, Link } from "@tanstack/react-router";
import hero from "@/assets/hero-editorial.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "LEZIVA — Sarees, Kurtis & Contemporary Womenswear" },
      {
        name: "description",
        content:
          "LEZIVA is a fashion house for sarees, kurtis, dresses and modern ethnic wear. Our storefront is being prepared.",
      },
      { property: "og:title", content: "LEZIVA — Sarees, Kurtis & Contemporary Womenswear" },
      {
        property: "og:description",
        content: "A fashion house for sarees, kurtis, dresses and modern ethnic wear.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-wide items-center justify-between px-6 py-6 md:px-10">
        <span className="wordmark text-xl md:text-2xl">LEZIVA</span>
        <Link to="/account" className="eyebrow hover:text-foreground">
          Account
        </Link>
      </header>

      <section className="mx-auto grid max-w-wide gap-10 px-6 pb-16 md:grid-cols-12 md:gap-6 md:px-10 md:pb-24">
        <div className="flex flex-col justify-center md:col-span-5 md:pr-8">
          <p className="eyebrow animate-rise">Sarees · Kurtis · Dresses</p>
          <h1 className="mt-6 animate-rise text-5xl leading-[1.02] md:text-7xl">
            Heritage,
            <br />
            <em className="text-primary">worn lightly.</em>
          </h1>
          <div className="rule-coral mt-8" />
          <p className="mt-8 max-w-prose text-base leading-relaxed text-muted-foreground">
            Our storefront is being carefully prepared. New collections of handwoven sarees, kurtis
            and contemporary womenswear will arrive here soon.
          </p>
        </div>
        <figure className="md:col-span-7">
          <img
            src={hero}
            alt="Model in a deep blue silk saree with a coral border against an ivory wall"
            width={1280}
            height={1600}
            className="aspect-[4/5] w-full animate-fade object-cover shadow-lifted"
          />
        </figure>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-wide flex-col gap-2 px-6 py-8 text-sm text-muted-foreground md:flex-row md:justify-between md:px-10">
          <span className="wordmark text-foreground">LEZIVA</span>
          <span>© {new Date().getFullYear()} LEZIVA</span>
        </div>
      </footer>
    </main>
  );
}
