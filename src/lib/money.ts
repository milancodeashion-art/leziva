const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** Money is stored as integer paise. */
export const formatINR = (paise: number) => inr.format(Math.round(paise / 100));

/** Only returns a discount when a valid, higher compare-at price exists. */
export function discountPercent(
  price: number,
  compareAt: number | null | undefined,
): number | null {
  if (!compareAt || compareAt <= price) return null;
  const pct = Math.floor(((compareAt - price) / compareAt) * 100);
  return pct >= 1 ? pct : null;
}
