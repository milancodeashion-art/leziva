<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture rules
- Single backend: TanStack server functions + `src/routes/api/*` server routes; no separate Node service (platform runs on edge workers).
- Domain logic lives in `src/features/<domain>/`; UI components never contain business rules.
- Payment/shipping/email providers live in `src/integrations/<provider>/` behind service interfaces so they can be swapped and tested.
- Server responses use `ApiResult<T>` and `AppError` from `src/lib/errors.ts` for consistent error shapes.
- Server env read only via `src/lib/env.server.ts` inside handlers, so missing config fails loudly and secrets never reach the client.
- Money stored as integer paise; inventory changes use atomic conditional updates to prevent overselling.
- Webhooks/payments are idempotent via unique provider event IDs.
- Background work and rate limiting use Postgres (jobs table + cron route; `check_rate_limit` fixed window, fail-closed) instead of Redis, which is unavailable on the edge runtime.
- All colors/fonts/motion are tokens in `src/styles.css`; components use semantic classes only.
- Full plan: docs/ARCHITECTURE.md; task list: roadmap.md.
- Identity uses Lovable Cloud Auth (hashing, sessions, refresh rotation); app tables hold only profile data keyed by the auth user id.
- Roles live only in `user_roles`; writes go exclusively through audited security-definer functions (`assign_role`/`revoke_role`) so privilege changes can't bypass checks.
- The bag lives in Postgres (see cart rule below); prices and stock are always re-read server-side so the client can never set prices.
- Catalog listings go through the `catalog_list` SQL function with filters mirrored in URL search params, so filtered pages are shareable and prefetched by route loaders.
- Carts live in Postgres and are reached only through `cart_*` SECURITY DEFINER functions that derive ownership from auth.uid() or a hashed httpOnly guest token, so no client can read or edit another cart.
- Stock columns are not client-writable; all stock changes go through `adjust_inventory` (atomic, logged) and, later, the order transaction, so inventory has one audited write path.
- Public catalog data is served by `src/features/catalog/catalog.server.ts`, shared by server functions and `/api/v1/*` REST routes, so both return identical, published-only data.
- Checkout totals come only from the SQL pricing engine `_checkout_compute` (used by both quote and `place_order`), and business values live in `checkout_settings`, so displayed and charged amounts can never diverge.
- Orders are created and moved between states only by SECURITY DEFINER functions (`place_order`, `mark_order_paid`, `_order_release`); payment confirmation requires a verified Razorpay signature or signed webhook plus a server-side payment re-fetch.
