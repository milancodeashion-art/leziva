import { requireEnv } from "@/lib/env.server";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

/** Payment gateway service boundary. Only this module talks to Razorpay. */
const API = "https://api.razorpay.com/v1";

function auth() {
  return "Basic " + btoa(`${requireEnv("RAZORPAY_KEY_ID")}:${requireEnv("RAZORPAY_KEY_SECRET")}`);
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: auth(), "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    logger.error("razorpay.api_error", { path: path.split("/")[1], status: res.status });
    throw new AppError("PAYMENT_FAILED", "The payment service is unavailable. Please try again.");
  }
  return (await res.json()) as T;
}

export type GatewayOrder = { id: string; amount: number; currency: string; status: string };
export type GatewayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method?: string;
  error_code?: string | null;
  error_description?: string | null;
};

export const razorpay = {
  publicKeyId: () => requireEnv("RAZORPAY_KEY_ID"),
  createOrder: (amountPaise: number, receipt: string, notes: Record<string, string>) =>
    call<GatewayOrder>("/orders", {
      method: "POST",
      body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes, payment_capture: 1 }),
    }),
  fetchPayment: (id: string) => call<GatewayPayment>(`/payments/${encodeURIComponent(id)}`),
  capture: (id: string, amountPaise: number) =>
    call<GatewayPayment>(`/payments/${encodeURIComponent(id)}/capture`, {
      method: "POST",
      body: JSON.stringify({ amount: amountPaise, currency: "INR" }),
    }),
};

async function hmacHex(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Checkout handler signature: HMAC_SHA256(order_id|payment_id, key_secret). */
export async function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const expected = await hmacHex(requireEnv("RAZORPAY_KEY_SECRET"), `${orderId}|${paymentId}`);
  return safeEqual(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook secret). */
export async function verifyWebhookSignature(rawBody: string, signature: string) {
  const expected = await hmacHex(requireEnv("RAZORPAY_WEBHOOK_SECRET"), rawBody);
  return safeEqual(expected, signature);
}

export { hmacHex as _hmacHexForTests };
