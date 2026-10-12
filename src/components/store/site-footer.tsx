import { Link } from "@tanstack/react-router";
import { NewsletterForm } from "./newsletter-form";
import { ShopLink } from "./site-header";

const shop: { label: string; slug: string | null }[] = [
  { label: "Shop all", slug: null },
  { label: "Sarees", slug: "sarees" },
  { label: "Dresses", slug: "dresses" },
  { label: "Kurtis & Ethnic Wear", slug: "kurtis" },
  { label: "Co-ord Sets", slug: "co-ord-sets" },
];
const collections = [
  { label: "New Arrivals", slug: "new-arrivals" },
  { label: "Festive Collection", slug: "festive" },
  { label: "Festive Wear", slug: "festive-wear" },
];
const help = [
  ["about", "About LEZIVA"],
  ["contact", "Contact"],
  ["faqs", "FAQs"],
  ["size-guide", "Size Guide"],
  ["shipping-policy", "Shipping Policy"],
  ["returns-policy", "Returns Policy"],
] as const;
const legal = [
  ["privacy-policy", "Privacy Policy"],
  ["terms", "Terms of Service"],
  ["cookie-policy", "Cookie Policy"],
  ["accessibility", "Accessibility"],
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-surface-ink text-surface-ink-foreground">
      <div className="mx-auto grid max-w-wide gap-12 px-6 py-16 md:grid-cols-12 md:px-10">
        <div className="md:col-span-4">
          <p className="wordmark text-2xl">LEZIVA</p>
          <p className="mt-4 max-w-xs text-sm opacity-80">
            Sarees, kurtis and contemporary womenswear, made with care.
          </p>
          <div className="mt-8">
            <NewsletterForm tone="dark" />
          </div>
        </div>
        <FooterCol title="Shop" className="md:col-span-2">
          {shop.map((l) => (
            <li key={l.label}>
              <ShopLink slug={l.slug} className="hover:underline">
                {l.label}
              </ShopLink>
            </li>
          ))}
        </FooterCol>
        <FooterCol title="Collections" className="md:col-span-2">
          {collections.map((l) => (
            <li key={l.label}>
              <ShopLink slug={l.slug} className="hover:underline">
                {l.label}
              </ShopLink>
            </li>
          ))}
        </FooterCol>
        <FooterCol title="Help" className="md:col-span-2">
          {help.map(([slug, label]) => (
            <li key={slug}>
              <Link to="/pages/$slug" params={{ slug }} className="hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </FooterCol>
        <FooterCol title="Legal" className="md:col-span-2">
          {legal.map(([slug, label]) => (
            <li key={slug}>
              <Link to="/pages/$slug" params={{ slug }} className="hover:underline">
                {label}
              </Link>
            </li>
          ))}
        </FooterCol>
      </div>
      <div className="border-t border-surface-ink-foreground/15">
        <p className="mx-auto max-w-wide px-6 py-6 text-xs opacity-70 md:px-10">
          © {new Date().getFullYear()} LEZIVA. All prices in INR.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <h2 className="font-sans text-[0.7rem] uppercase tracking-[0.24em] opacity-70">{title}</h2>
      <ul className="mt-5 space-y-3 text-sm">{children}</ul>
    </div>
  );
}
