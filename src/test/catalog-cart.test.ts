import { describe, expect, it } from "vitest";
import { mapCartError } from "@/features/cart/cart.errors";
import { listInputSchema, listingSearchSchema } from "@/features/catalog/schemas";
import { inventoryInput, productInput, variantInput } from "@/features/catalog/admin-schemas";
import { discountPercent } from "@/lib/money";

const base = {
  name: "Ivory Silk Saree",
  slug: "ivory-silk-saree",
  categoryId: "00000000-0000-4000-b000-000000000001",
  pricePaise: 250000,
};

describe("product validation", () => {
  it("accepts a valid product", () => expect(productInput.parse(base).isFeatured).toBe(false));
  it("rejects zero and negative prices", () => {
    expect(() => productInput.parse({ ...base, pricePaise: 0 })).toThrow();
    expect(() => productInput.parse({ ...base, pricePaise: -5 })).toThrow();
  });
  it("rejects fractional paise", () =>
    expect(() => productInput.parse({ ...base, pricePaise: 10.5 })).toThrow());
  it("rejects a fake discount", () =>
    expect(() => productInput.parse({ ...base, compareAtPaise: 250000 })).toThrow());
  it("rejects unknown fields (mass assignment)", () =>
    expect(() => productInput.parse({ ...base, status: "published" })).toThrow());
  it("rejects bad slugs", () => expect(() => productInput.parse({ ...base, slug: "Bad Slug" })).toThrow());
});

describe("variant + inventory validation", () => {
  const v = { productId: base.categoryId, sku: "LZ-SAR-01", color: "Ivory" };
  it("defaults to a one-size variant", () => expect(variantInput.parse(v).size).toBe("Free Size"));
  it("cannot set stock directly", () =>
    expect(() => variantInput.parse({ ...v, stockOnHand: 99 })).toThrow());
  it("rejects zero inventory change", () =>
    expect(() => inventoryInput.parse({ variantId: base.categoryId, delta: 0, reason: "restock" })).toThrow());
  it("reserves order reasons for checkout", () =>
    expect(() => inventoryInput.parse({ variantId: base.categoryId, delta: -1, reason: "order" })).toThrow());
});

describe("listing input", () => {
  it("caps page size", () => expect(() => listInputSchema.parse({ pageSize: 500 })).toThrow());
  it("rejects min > max", () =>
    expect(() => listInputSchema.parse({ minPaise: 500, maxPaise: 100 })).toThrow());
  it("rejects unknown sort", () => expect(() => listInputSchema.parse({ sort: "price; drop" })).toThrow());
  it("limits search length", () => expect(() => listInputSchema.parse({ q: "x".repeat(101) })).toThrow());
  it("drops invalid URL params instead of crashing", () =>
    expect(listingSearchSchema.parse({ sort: "bogus", page: "-3" })).toEqual({ sort: undefined, page: undefined }));
});

describe("cart errors", () => {
  it("maps stock errors with remaining count", () => {
    const e = mapCartError({ message: "INSUFFICIENT_STOCK", details: "2" });
    expect(e.code).toBe("OUT_OF_STOCK");
    expect(e.message).toContain("2");
  });
  it("hides unknown database errors", () =>
    expect(mapCartError({ message: "relation secret_table" }).message).not.toContain("secret"));
});

describe("discounts", () => {
  it("only from real higher compare-at", () => {
    expect(discountPercent(1000, 1000)).toBeNull();
    expect(discountPercent(750, 1000)).toBe(25);
  });
});
