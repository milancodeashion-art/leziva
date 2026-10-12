import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError, ok, toFailure } from "@/lib/errors";

/** Current user: safe profile fields + roles. Never returns credentials. */
export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: profile, error }, { data: roles }] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id, email, display_name, account_status, email_verified_at, last_login_at, created_at",
        )
        .eq("id", userId)
        .maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
    ]);
    if (error || !profile) return toFailure(new AppError("NOT_FOUND", "Profile not found."));
    return ok({ profile, roles: (roles ?? []).map((r) => r.role) });
  });

export const updateDisplayName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ displayName: z.string().trim().min(1).max(80) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ display_name: data.displayName })
      .eq("id", context.userId);
    if (error) return toFailure(new AppError("INTERNAL_ERROR", "Could not update name."));
    return ok(true);
  });

export const getDeletionRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("data_deletion_requests")
      .select("id, status, created_at, processed_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(10);
    return ok(data ?? []);
  });

export const requestDataDeletion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ reason: z.string().trim().max(500).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    try {
      const { enforceRateLimit } = await import("@/features/auth/rate-limit.server");
      await enforceRateLimit("account_sensitive", `user:${context.userId}`);
      const { error } = await context.supabase
        .from("data_deletion_requests")
        .insert({ user_id: context.userId, reason: data.reason ?? null });
      if (error?.code === "23505")
        throw new AppError("CONFLICT", "You already have an open request.");
      if (error) throw new AppError("INTERNAL_ERROR", "Could not submit request.");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.rpc("write_audit", {
        _actor: context.userId,
        _action: "privacy.deletion_requested",
        _type: "user",
        _rid: context.userId,
        _req: crypto.randomUUID(),
        _meta: {},
      });
      return ok(true);
    } catch (e) {
      return toFailure(e);
    }
  });
