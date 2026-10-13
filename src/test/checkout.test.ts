import { describe, expect, it, beforeAll } from "vitest";
import { createHmac } from "node:crypto";
import { couponMessage, mapCheckoutError } from "@/features/checkout/checkout.errors";

beforeAll(() => {
  process.env["RAZORPAY_KEY_SECRET"] = "test_secret_value";
  process.env["RAZORPAY_WEBHOOK_SECRET"] = "webhook_secret_value";
});

describe("razorpay signatures", () => {
  it("accepts a valid checkout signature and rejects tampering", async () => {
    const { verifyCheckoutSignature } = await import("@/integrations/razorpay/razorpay.server");
    const sig = createHmac("sha256", "test_secret_value").update("order_ABC|pay_XYZ").digest("hex");
    expect(await verifyCheckoutSignature("order_ABC", "pay_XYZ", sig)).toBe(true);
    expect(await verifyCheckoutSignature("order_ABC", "pay_OTHER", sig)).toBe(false);
  });
  it("verifies webhook bodies", async () => {
    const { verifyWebhookSignature } = await import("@/integrations/razorpay/razorpay.server");
    const body = '{"event":"payment.captured"}';
    const sig = createHmac("sha256", "webhook_secret_value").update(body).digest("hex");
    expect(await verifyWebhookSignature(body, sig)).toBe(true);
    expect(await verifyWebhookSignature(body + " ", sig)).toBe(false);
  });
});

describe("checkout errors", () => {
  it("explains coupon failures", () => {
    expect(couponMessage("expired")).toMatch(/expired/);
    expect(mapCheckoutError({ message: "COUPON_INVALID", details: "per_user_limit" }).message).toMatch(/already used/);
  });
  it("maps stock problems", () =>
    expect(mapCheckoutError({ message: "INSUFFICIENT_STOCK" }).code).toBe("OUT_OF_STOCK"));
  it("never leaks raw database errors", () =>
    expect(mapCheckoutError({ message: "relation orders secret" }).message).not.toMatch(/relation/));
});
