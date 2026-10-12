export const MAX_QTY_PER_LINE = 10;
export const MAX_CART_LINES = 30;

export type CartLineIssue = "unavailable" | "out_of_stock" | "insufficient_stock" | null;

/** Cart line as returned by the database (`_cart_summary`). Prices are authoritative. */
export type CartLine = {
  variantId: string;
  sku: string;
  productSlug: string;
  name: string;
  size: string;
  color: string;
  unitPricePaise: number;
  compareAtPaise: number | null;
  priceChanged: boolean;
  previousUnitPricePaise: number | null;
  requestedQty: number;
  /** Quantity that can actually be bought right now (capped by stock). */
  qty: number;
  available: number;
  lineTotalPaise: number;
  issue: CartLineIssue;
  imageUrl: string | null;
  imageAlt: string;
};

/** Phase 3 summary: no tax, shipping, coupons or payable total — checkout owns those. */
export type CartSummary = {
  lines: CartLine[];
  subtotalPaise: number;
  itemCount: number;
  hasIssues: boolean;
  currency: "INR";
};

export const EMPTY_CART: CartSummary = {
  lines: [],
  subtotalPaise: 0,
  itemCount: 0,
  hasIssues: false,
  currency: "INR",
};
