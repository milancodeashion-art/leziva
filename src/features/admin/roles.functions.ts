import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError, ok, toFailure } from "@/lib/errors";

export const ROLES = [
  "super_admin",
  "catalog_manager",
  "order_manager",
  "support_agent",
  "customer",
] as const;

const input = z.object({
  userId: z.string().uuid(),
  role: z.enum(ROLES),
  op: z.enum(["assign", "revoke"]),
});

/**
 * Role changes. Authorization is enforced inside the database function
 * (super_admin only) and audited there; this layer validates and rate-limits.
 * Admin UI arrives in a later phase.
 */
export const changeUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }) => {
    try {
      const { enforceRateLimit } = await import("@/features/auth/rate-limit.server");
      await enforceRateLimit("admin_action", `user:${context.userId}`);
      const fn = data.op === "assign" ? "assign_role" : "revoke_role";
      const { error } = await context.supabase.rpc(fn, {
        _target: data.userId,
        _role: data.role,
        _request_id: crypto.randomUUID(),
      });
      if (error?.code === "42501" || error?.message.includes("FORBIDDEN"))
        throw new AppError("FORBIDDEN", "You do not have permission to change roles.");
      if (error) throw new AppError("VALIDATION_ERROR", "Role change rejected.");
      return ok(true);
    } catch (e) {
      return toFailure(e);
    }
  });
