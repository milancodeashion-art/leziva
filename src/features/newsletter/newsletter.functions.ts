import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { ok, toFailure } from "@/lib/errors";

export const NEWSLETTER_CONSENT =
  "I agree to receive LEZIVA emails about new collections. I can unsubscribe at any time.";

export const subscribeNewsletter = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({ email: z.string().trim().toLowerCase().email().max(254), consent: z.literal(true) })
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      const { enforceRateLimit } = await import("@/features/auth/rate-limit.server");
      const ip =
        getRequestHeader("cf-connecting-ip") ??
        getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
        "unknown";
      await enforceRateLimit("resend_verification", `newsletter:${ip}`);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error } = await supabaseAdmin.from("newsletter_subscriptions").insert({
        email: data.email,
        normalized_email: data.email,
        consent_text: NEWSLETTER_CONSENT,
      });
      if (error && error.code !== "23505") throw new Error("insert failed");
      return ok({ alreadySubscribed: error?.code === "23505" });
    } catch (e) {
      return toFailure(e);
    }
  });
