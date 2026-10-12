import { createFileRoute } from "@tanstack/react-router";
import { logger } from "@/lib/logger";

/**
 * Razorpay webhook (payment.captured, order.paid, payment.failed).
 * Verified by HMAC signature; idempotent via the provider event id.
 * Returns no customer data.
 */
type Entity = { id: string; order_id: string; amount: number; method?: string; error_code?: string; error_description?: string };

export const Route = createFileRoute("/api/public/razorpay/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const raw = await request.text();
        if (raw.length > 200_000) return new Response("Too large", { status: 413 });
        const signature = request.headers.get("x-razorpay-signature") ?? "";
        const eventId = request.headers.get("x-razorpay-event-id") ?? "";
        const { verifyWebhookSignature } = await import("@/integrations/razorpay/razorpay.server");
        if (!signature || !(await verifyWebhookSignature(raw, signature))) {
          logger.warn("razorpay.webhook_bad_signature");
          return new Response("Invalid signature", { status: 401 });
        }
        let body: { event?: string; payload?: { payment?: { entity?: Entity } } };
        try {
          body = JSON.parse(raw);
        } catch {
          return new Response("Bad request", { status: 400 });
        }
        const event = body.event ?? "unknown";
        const pay = body.payload?.payment?.entity;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        if (eventId) {
          const { data: seen } = await supabaseAdmin
            .from("payment_events")
            .select("provider_event_id")
            .eq("provider_event_id", eventId)
            .maybeSingle();
          if (seen) return Response.json({ ok: true, duplicate: true });
        }
        let result = "ignored";
        if (pay?.order_id && (event === "payment.captured" || event === "order.paid")) {
          const { data, error } = await supabaseAdmin.rpc("mark_order_paid", {
            _gateway_order: pay.order_id,
            _payment_id: pay.id,
            _amount: pay.amount,
            _method: pay.method ?? "",
            _signature_verified: true,
          });
          if (error) {
            // Unknown order / amount mismatch: acknowledge, log for review (retries won't help).
            logger.error("razorpay.webhook_mark_paid_failed", { event, code: error.message.slice(0, 40) });
            result = "error";
          } else result = String(data);
        } else if (pay?.order_id && event === "payment.failed") {
          await supabaseAdmin.rpc("record_payment_failure", {
            _gateway_order: pay.order_id,
            _payment_id: pay.id,
            _amount: pay.amount,
            _code: pay.error_code ?? "",
            _reason: pay.error_description ?? "",
          });
          result = "failure_recorded";
        }
        if (eventId)
          await supabaseAdmin.from("payment_events").upsert(
            {
              provider_event_id: eventId,
              event_type: event,
              provider_payment_id: pay?.id ?? null,
              provider_order_id: pay?.order_id ?? null,
              result,
            },
            { onConflict: "provider_event_id", ignoreDuplicates: true },
          );
        await supabaseAdmin.rpc("expire_stale_orders");
        return Response.json({ ok: true });
      },
    },
  },
});
