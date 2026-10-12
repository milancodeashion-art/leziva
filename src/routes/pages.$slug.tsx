import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PAGES } from "@/features/content/pages";

export const Route = createFileRoute("/pages/$slug")({
  loader: ({ params }) => {
    const page = PAGES[params.slug];
    if (!page) throw notFound();
    return { title: page.title, intro: page.intro };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.title} — LEZIVA` : "Page not found — LEZIVA";
    return {
      meta: [
        { title },
        { name: "description", content: loaderData?.intro ?? "LEZIVA" },
        { property: "og:title", content: title },
        { property: "og:description", content: loaderData?.intro ?? "LEZIVA" },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  notFoundComponent: () => (
    <main className="mx-auto max-w-md py-32 text-center">
      <h1 className="text-4xl">Page not found</h1>
      <Link to="/" className="mt-6 inline-block underline">
        Go home
      </Link>
    </main>
  ),
  component: InfoPageView,
});

function InfoPageView() {
  const { slug } = Route.useParams();
  const page = PAGES[slug]!;
  return (
    <main className="mx-auto max-w-prose px-6 py-16">
      <p className="eyebrow">LEZIVA</p>
      <h1 className="mt-3 text-5xl">{page.title}</h1>
      <div className="rule-coral mt-6" />
      <p className="mt-8 text-lg leading-relaxed">{page.intro}</p>
      <div className="mt-10 space-y-8">
        {page.sections.map((s) => (
          <section key={s.heading}>
            <h2 className="text-2xl">{s.heading}</h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">{s.body}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
