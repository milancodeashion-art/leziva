export type PaymentMethod = "razorpay" | "cod";

export type QuoteLine = {
  variantId: string;
  sku: string;
  name: string;
  slug: string;
  size: string;
  color: string;
  imageUrl: string | null;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  discountPaise: number;
  taxRate: number;
  taxPaise: number;
};

/** Server-computed checkout totals. The browser never calculates these. */
export type CheckoutQuote = {
  lines: QuoteLine[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  pricesIncludeTax: boolean;
  totalPaise: number;
  couponCode: string | null;
  couponError: string | null;
  couponMessage: string | null;
  hasIssues: boolean;
  paymentMethod: PaymentMethod;
  codAvailable: boolean;
  razorpayAvailable: boolean;
  codShippingPaise: number;
  prepaidShippingPaise: number;
};

export type RazorpayParams = {
  keyId: string;
  orderId: string;
  amount: number;
  currency: "INR";
  prefill: { email: string; contact: string; name: string };
};

export type PlacedOrder = {
  orderNumber: string;
  paymentMethod: PaymentMethod;
  status: string;
  razorpay: RazorpayParams | null;
};
