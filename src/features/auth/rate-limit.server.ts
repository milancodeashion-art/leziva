import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";

export const RATE_LIMITS = {
  login: { limit: 10, windowSeconds: 900 },
  register: { limit: 5, windowSeconds: 3600 },
  password_reset: { limit: 5, windowSeconds: 3600 },
  resend_verification: { limit: 5, windowSeconds: 3600 },
  account_sensitive: { limit: 10, windowSeconds: 3600 },
  admin_action: { limit: 60, windowSeconds: 600 },
  cart_write: { limit: 120, windowSeconds: 600 },
  checkout: { limit: 20, windowSeconds: 600 },
} as const;

export type RateLimitAction = keyof typeof RATE_LIMITS;

/**
 * Postgres-backed fixed-window limiter. Fails CLOSED: if the store is
 * unreachable, security-sensitive actions are refused rather than unlimited.
 */
export async function enforceRateLimit(action: RateLimitAction, key: string) {
  const { limit, windowSeconds } = RATE_LIMITS[action];
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("check_rate_limit", {
    _bucket: `rl:${action}:${key}`,
    _limit: limit,
    _window_seconds: windowSeconds,
  });
  if (error) {
    logger.error("rate_limit.store_unavailable", { action });
    throw new AppError("RATE_LIMITED", "Please try again shortly.");
  }
  if (data !== true)
    throw new AppError("RATE_LIMITED", "Too many attempts. Please wait and try again.");
}
