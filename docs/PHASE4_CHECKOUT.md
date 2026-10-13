# Phase 4 — Checkout, Razorpay, COD, orders

## Business rules (owner-confirmed, stored in `checkout_settings`)
- Displayed prices **include GST**. GST per line uses the net unit price after coupon discount: 5% if ≤ ₹2,500, 18% above. Tax shown = net × r / (100 + r). Delivery charge is not separately taxed yet (confirm with accountant).
- Online (Razorpay) orders: free delivery. COD orders: ₹80 delivery, no extra COD fee. COD on for all PIN codes until Phase 5 serviceability checks.
- Checkout requires sign-in (orders are viewed in the account).

## Data model (migration 0008, 0010)
`checkout_settings`, `coupons`, `coupon_redemptions`, `orders` (address + price snapshot, idempotency key, gateway order id), `order_items` (SKU/price/tax snapshot), `order_status_history`, `payments`, `payment_events` (webhook idempotency).

## Flow
1. `checkout_quote` → `_checkout_compute` (one pricing engine: subtotal, coupon, delivery, GST).
2. `place_order` (one transaction): locks cart + variant rows, recomputes, claims coupon (row lock), reserves stock with a conditional update, snapshots items. COD → stock committed, order confirmed, bag cleared. Online → `pending_payment`, stock held 30 min.
3. Server creates the Razorpay order for the DB total; browser opens Razorpay Checkout.
4. `verifyPayment`: HMAC signature check + payment re-fetched from Razorpay (order id, amount, currency, captured) → `mark_order_paid` (idempotent; commits stock, clears bag).
5. Webhook `/api/public/razorpay/webhook` (`payment.captured`, `order.paid`, `payment.failed`): HMAC-verified, deduped by event id — confirms orders even if the browser closes.
6. Unpaid orders expire after 30 min (checked on every quote/order/webhook + hourly backstop job, 24 runs/day); stock and coupon are released. A payment arriving after expiry is taken if stock remains, otherwise flagged `needs_review` for refund.

## Razorpay setup the owner must do
Dashboard → Settings → Webhooks → add `https://<your-domain>/api/public/razorpay/webhook`, events `payment.captured`, `payment.failed`, `order.paid`, secret = the `RAZORPAY_WEBHOOK_SECRET` you saved. Keys are currently **test mode**.

## Tests (13 Oct 2026)
- `tests/db/phase4_checkout.sql`: 41/42 on first run; the one failure (customers had a database-level update permission, though row rules already blocked it) was fixed in migration 0010 and verified by permission query.
- `tests/db/phase3_catalog_cart.sql`: 55/55 (Phase 3).
- Vitest: 29/29 (signature verification, error mapping, schemas).
- Razorpay test keys accepted by the API (HTTP 200). Webhook: forged signature → 401, signed event → 200.
- Not yet run: a full in-browser payment with a signed-in account — no account exists yet.

## Not in this phase
Order emails (logged via `notifyOrder` until a sender domain exists), refunds/cancellation by staff and admin order screens, Velocity Shipping (Phase 5), separate billing address/GSTIN.
