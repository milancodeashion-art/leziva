import { logger } from "@/lib/logger";

/**
 * Order notification service boundary. Emails need a verified sender domain
 * (not yet configured), so events are logged for now; swap the body for the
 * email provider without touching checkout code.
 */
export type OrderEvent = "order.confirmed" | "order.cod_placed" | "payment.failed" | "payment.needs_review";

export async function notifyOrder(event: OrderEvent, orderNumber: string) {
  logger.info("order.notification", { event, orderNumber, channel: "log-only" });
}
