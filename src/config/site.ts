/**
 * Store-wide editable content. Keep claims factual: only announce offers or
 * policies that are actually in effect.
 */
export const SITE = {
  name: "LEZIVA",
  announcement: {
    enabled: true,
    text: "Our new season is here — explore the latest sarees, kurtis and dresses",
    href: "/shop/new-arrivals",
  },
  mainNav: [
    { label: "Shop", to: "/shop" },
    { label: "Sarees", to: "/shop/sarees" },
    { label: "Dresses", to: "/shop/dresses" },
    { label: "Kurtis & Ethnic Wear", to: "/shop/kurtis" },
    { label: "New Arrivals", to: "/shop/new-arrivals" },
  ],
} as const;
