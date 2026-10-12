import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ok, toFailure, type ApiResult } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { EMPTY_CART, MAX_QTY_PER_LINE, type CartSummary } from "./cart.types";
import { mapCartError } from "./cart.errors";

export { MAX_QTY_PER_LINE } from "./cart.types";

const qty = z.number().int().min(1).max(MAX_QTY_PER_LINE);
const variantId = z.string().uuid();

async function rateLimit() {
  const { enforceRateLimit } = await import("@/features/auth/rate-limit.server");
  const { clientKey, readBearer } = await import("./cart.server");
  const bearer = readBearer();
  await enforceRateLimit("cart_write", bearer ? `u:${bearer.slice(-24)}` : `ip:${clientKey()}`);
}

type Rpc = "cart_add" | "cart_set_quantity" | "cart_remove" | "cart_clear";

async function mutate(
  fn: Rpc,
  args: { variantId?: string; qty?: number },
): Promise<ApiResult<CartSummary>> {
  try {
    await rateLimit();
    const { cartDb, ensureGuestToken, readGuestToken } = await import("./cart.server");
    const { sb, signedIn } = cartDb();
    const token = signedIn ? "" : fn === "cart_add" ? ensureGuestToken() : readGuestToken();
    if (!signedIn && !token) return ok(EMPTY_CART);
    const g = token ?? "";
    const res =
      fn === "cart_add"
        ? await sb.rpc("cart_add", { _guest_token: g, _variant: args.variantId!, _qty: args.qty! })
        : fn === "cart_set_quantity"
          ? await sb.rpc("cart_set_quantity", {
              _guest_token: g,
              _variant: args.variantId!,
              _qty: args.qty!,
            })
          : fn === "cart_remove"
            ? await sb.rpc("cart_remove", { _guest_token: g, _variant: args.variantId! })
            : await sb.rpc("cart_clear", { _guest_token: g });
    if (res.error) {
      const e = mapCartError(res.error);
      if (e.code === "INTERNAL_ERROR") logger.error("cart.rpc_failed", { fn, code: res.error.code });
      return toFailure(e);
    }
    return ok(res.data as unknown as CartSummary);
  } catch (err) {
    return toFailure(err);
  }
}

/** GET /cart — the caller's cart (signed-in user's cart, or the guest cookie cart). */
export const getCart = createServerFn({ method: "GET" }).handler(
  async (): Promise<ApiResult<CartSummary>> => {
    const { cartDb, readGuestToken } = await import("./cart.server");
    const { sb, signedIn } = cartDb();
    const token = signedIn ? undefined : readGuestToken();
    if (!signedIn && !token) return ok(EMPTY_CART);
    const { data, error } = await sb.rpc("cart_get", token ? { _guest_token: token } : {});
    if (error) return toFailure(mapCartError(error));
    return ok(data as unknown as CartSummary);
  },
);

export const addToCart = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ variantId, qty }).strict().parse(d))
  .handler(({ data }) => mutate("cart_add", data));

export const setCartQuantity = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ variantId, qty }).strict().parse(d))
  .handler(({ data }) => mutate("cart_set_quantity", data));

export const removeFromCart = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ variantId }).strict().parse(d))
  .handler(({ data }) => mutate("cart_remove", data));

export const clearCart = createServerFn({ method: "POST" }).handler(() => mutate("cart_clear", {}));

/**
 * After sign-in: folds the guest cookie cart into the account cart (stock- and
 * limit-capped, unavailable items skipped), then forgets the guest cookie.
 */
export const mergeGuestCart = createServerFn({ method: "POST" }).handler(
  async (): Promise<ApiResult<{ cart: CartSummary; merged: number; skipped: number }>> => {
    const { cartDb, readGuestToken, clearGuestToken } = await import("./cart.server");
    const { sb, signedIn } = cartDb();
    if (!signedIn) return toFailure(mapCartError({ message: "UNAUTHORIZED" }));
    const token = readGuestToken();
    if (!token) {
      const { data, error } = await sb.rpc("cart_get", {});
      if (error) return toFailure(mapCartError(error));
      return ok({ cart: data as unknown as CartSummary, merged: 0, skipped: 0 });
    }
    const { data, error } = await sb.rpc("cart_merge_guest", { _guest_token: token });
    if (error) return toFailure(mapCartError(error));
    clearGuestToken();
    return ok(data as unknown as { cart: CartSummary; merged: number; skipped: number });
  },
);
