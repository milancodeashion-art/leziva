import { deleteCookie, getCookie, getRequestHeader, setCookie } from "@tanstack/react-start/server";
import { createPublicClient } from "@/lib/supabase-public.server";

/** httpOnly cookie holding the opaque guest-cart token. Only its SHA-256 is stored in the DB. */
export const GUEST_CART_COOKIE = "lz_cart";
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const MAX_AGE = 60 * 60 * 24 * 30;

export function readGuestToken(): string | null {
  const t = getCookie(GUEST_CART_COOKIE);
  return t && TOKEN_RE.test(t) ? t : null;
}

export function generateGuestToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function ensureGuestToken(): string {
  const existing = readGuestToken();
  if (existing) return existing;
  const t = generateGuestToken();
  setCookie(GUEST_CART_COOKIE, t, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
  return t;
}

export function clearGuestToken() {
  deleteCookie(GUEST_CART_COOKIE, { path: "/" });
}

/** Caller's bearer token, if signed in (attached by the client function middleware). */
export function readBearer(): string | null {
  const h = getRequestHeader("authorization") ?? "";
  const m = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(h);
  return m?.[1] ?? null;
}

/** Client whose auth.uid() is the signed-in caller, or anon for guests. */
export function cartDb() {
  const token = readBearer();
  return { sb: createPublicClient(token), signedIn: !!token };
}

export function clientKey(): string {
  return (
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}
