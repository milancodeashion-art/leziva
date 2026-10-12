import { AppError, jsonError, ok } from "@/lib/errors";

/** Public catalog responses may be cached by the edge/CDN briefly. Never use for customer data. */
export const PUBLIC_CACHE = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";

export async function publicJson<T>(fn: () => Promise<T | null>, notFound = "Not found") {
  try {
    const data = await fn();
    if (data === null) throw new AppError("NOT_FOUND", notFound);
    return Response.json(ok(data), { headers: { "cache-control": PUBLIC_CACHE } });
  } catch (err) {
    const res = jsonError(err);
    res.headers.set("cache-control", "no-store");
    return res;
  }
}

export const SLUG_RE = /^[a-z0-9-]{1,100}$/;
