/**
 * Store-wide editable content. Keep claims factual: only announce offers or
 * policies that are actually in effect.
 */
export const SITE = {
  name: "LEZIVA",
  announcement: {
    enabled: true,
    text: "Our new season is here — explore the latest sarees, kurtis and dresses",
    slug: "new-arrivals",
  },
  mainNav: [
    { label: "Shop", slug: null },
    { label: "Sarees", slug: "sarees" },
    { label: "Dresses", slug: "dresses" },
    { label: "Kurtis & Ethnic Wear", slug: "kurtis" },
    { label: "New Arrivals", slug: "new-arrivals" },
  ],
} as const;
