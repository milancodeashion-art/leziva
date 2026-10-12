# LEZIVA — Architecture (Phase 0)

## 1. Overview
LEZIVA is an editorial fashion e-commerce platform (sarees, kurtis, dresses, ethnic and contemporary womenswear) for the Indian market (INR, Razorpay, Velocity Shipping).

## 2. Stack and rationale
The brief preferred Next.js + NestJS + Prisma + Redis/BullMQ. This repository runs on a fixed platform stack, so we adopt the least disruptive equivalent:

| Brief | Adopted | Why |
|---|---|---|
| Next.js / React | TanStack Start v1 (React 19, SSR, Vite 7) | Platform-fixed; same SSR + file routing capabilities |
| NestJS / Express API | `createServerFn` + server routes (`src/routes/api/*`) | Single backend, no duplicate service |
| PostgreSQL + Prisma | Lovable Cloud Postgres, SQL migrations, generated typed client, RLS | Managed DB with auth + storage |
| Redis cache | HTTP/CDN caching + TanStack Query; Postgres for durable state | Edge runtime has no persistent TCP Redis |
| BullMQ jobs | Postgres job table + scheduled cron route + webhook retries | Durable, idempotent, no extra infra |
| S3 storage | Lovable Cloud Storage buckets (S3-compatible, CDN) | Built in |
| Motion | `tw-animate-css` + CSS tokens; Framer Motion added only if needed | Avoid unneeded deps |

Runtime: Cloudflare Workers (workerd). No Node-only libraries in server code.

## 3. Folder structure
```text
src/
  routes/            storefront pages; routes/api/* = HTTP endpoints (webhooks, health)
  components/ui/     accessible primitives (shadcn/Radix)
  components/        brand components (header, product card, ...)
  features/<domain>/ catalog, cart, checkout, orders, account — *.functions.ts (server fns), schemas.ts (zod), hooks
  integrations/      razorpay/, velocity/, email/ — provider adapters behind service interfaces
  lib/               errors.ts, logger.ts, env.server.ts, utils
  styles.css         design tokens
supabase/migrations/ SQL schema + RLS (created when Cloud is enabled)
docs/                architecture + roadmap
src/test/            vitest tests
```
Business logic lives in `features/*` server functions; UI components only call them.

## 4. Database plan
Tables: profiles, user_roles (separate table, `has_role()` security-definer), addresses, categories, collections, products, product_variants (size/colour, SKU), product_images, inventory (variant_id, on_hand, reserved, version), carts, cart_items, orders, order_items (price snapshot), payments, shipments, shipment_events, coupons, wishlists, jobs, webhook_events (provider + event id unique for idempotency), audit_log. Money stored as integer paise.

## 5. API plan
- Internal: typed server functions, zod-validated input, return `ApiResult<T>` (`src/lib/errors.ts`).
- External: `/api/public/razorpay/webhook`, `/api/public/velocity/webhook` (signature verified), `/api/health`.

## 6. Auth and authorization
Email/password + Google via Lovable Cloud. Roles: customer, staff, admin in `user_roles`. RLS on every table; admin checks server-side via `has_role`. Protected routes under `_authenticated`.

## 7. Product and inventory model
Product → variants (SKU, size, colour, price, compare_at) → inventory row. Stock reserved at checkout with `UPDATE ... WHERE on_hand - reserved >= qty` (atomic, prevents oversell); released on payment failure/timeout.

## 8. Checkout and order lifecycle
```text
cart → checkout (address, shipping quote) → order PENDING_PAYMENT + stock reserved
  → Razorpay order → payment captured (webhook) → PAID → stock committed
  → Velocity shipment created → SHIPPED → DELIVERED | RTO | CANCELLED/REFUNDED
```
State transitions in one DB transaction (Postgres function).

## 9. Payments (Razorpay)
Server creates Razorpay order (amount from DB, never client). Client Checkout.js. Verify `razorpay_signature` (HMAC-SHA256 via Web Crypto) and webhook signature. Idempotency: unique `webhook_events(provider,event_id)` and unique `payments.razorpay_payment_id`.

## 10. Velocity Shipping
Adapter in `src/integrations/velocity/` behind a `ShippingProvider` interface (quote, serviceability, createShipment, track, cancel). **Blocked:** the Velocity API PDF was not provided; endpoints will be implemented strictly from it. Example credentials from it must not be copied.

## 11. Caching and background jobs
Catalog reads cached via TanStack Query + `cache-control` on public endpoints. Jobs (emails, shipment creation retries, reservation expiry) in a `jobs` table processed by a cron-triggered route with exponential backoff and idempotency keys.

## 12. Security and privacy
Secrets only in server env; RLS everywhere; zod validation server-side; CSRF middleware on server functions; webhook signature checks; logger redacts secret-like keys; minimal PII in logs; no card data stored.

## 13. Testing
Vitest unit tests for pricing, inventory, state machine, signature verification; Playwright smoke tests for browse → checkout.

## 14. Deployment
Lovable publish (Cloudflare Workers edge). Cloud handles DB/storage. Migrations applied via Cloud migration workflow.

## 15. Environment variables
See `.env.example`. Server-only, validated in `src/lib/env.server.ts`: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, VELOCITY_API_BASE_URL, VELOCITY_USERNAME, VELOCITY_PASSWORD, EMAIL_FROM_ADDRESS.

## Development
`bun install` · `bun run dev` · `bun run lint` · `bun run test` · Health: `GET /api/health`.
