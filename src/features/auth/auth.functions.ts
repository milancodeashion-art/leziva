import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { toFailure, ok } from "@/lib/errors";

const input = z.object({
  action: z.enum(["login", "register", "password_reset", "resend_verification"]),
  email: z.string().trim().toLowerCase().email().max(254),
});

/** Called before each Cloud Auth attempt so brute-force is limited per IP and per email. */
export const guardAuthAttempt = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data }) => {
    const { enforceRateLimit } = await import("./rate-limit.server");
    const ip =
      getRequestHeader("cf-connecting-ip") ??
      getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
      "unknown";
    try {
      await enforceRateLimit(data.action, `ip:${ip}`);
      await enforceRateLimit(data.action, `email:${data.email}`);
      return ok(true);
    } catch (e) {
      return toFailure(e);
    }
  });
