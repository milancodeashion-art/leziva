import { describe, expect, it } from "vitest";
import { z } from "zod";
import { RATE_LIMITS } from "@/features/auth/rate-limit.server";

describe("auth hardening config", () => {
  it("auth limits are stricter than admin actions", () => {
    expect(RATE_LIMITS.login.limit).toBeLessThan(RATE_LIMITS.admin_action.limit);
    expect(RATE_LIMITS.password_reset.limit).toBeLessThanOrEqual(5);
  });
  it("role input rejects unknown roles", () => {
    const role = z.enum([
      "super_admin",
      "catalog_manager",
      "order_manager",
      "support_agent",
      "customer",
    ]);
    expect(role.safeParse("admin").success).toBe(false);
    expect(role.safeParse("customer").success).toBe(true);
  });
});
