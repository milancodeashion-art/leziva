# Phase 3 — Catalog, inventory, search, cart, wishlist

## Migrations
- `0003_phase3_catalog_inventory_cart` — product SEO/flags/published_at/short description; category parent + publish flag (cycle trigger, FK RESTRICT); collection publish flag; variant price override, compare-at, weight, dimensions, image, low-stock threshold, timestamps; media primary/variant/type/storage key; `inventory_movements` + `adjust_inventory()`; catalog-admin RLS write policies + audit triggers; `catalog_list` v2; `carts` / `cart_items` + `cart_*` functions.
- `0004`–`0007` — grant fixes found by the DB tests (anon helper execute, column-level variant grants, carts locked from direct access, audit trigger fix).

## REST endpoints (public, read-only, `cache-control: public, s-maxage=300`)
| GET | Notes |
|---|---|
| `/api/v1/products` | `q, category, collection, size, color, min_paise, max_paise, in_stock, featured, sort (recommended/newest/price_asc/price_desc/name), page, page_size≤48` → `{items,total,page,pageSize,hasMore}` |
| `/api/v1/products/:slug` | variants with effective price + coarse availability (exact count only when ≤3) |
| `/api/v1/categories`, `/api/v1/categories/:slug` | category + first page of products |
| `/api/v1/collections`, `/api/v1/collections/:slug/products` | |

Cart and admin operations are server functions (same-origin RPC, CSRF-protected): `getCart, addToCart, setCartQuantity, removeFromCart, clearCart, mergeGuestCart` and `createProduct, updateProduct, setProductStatus, upsertVariant, adjustInventory, upsertCategory, upsertCollection, setProductCollections, addProductImage`.

## Rules
- Prices: integer paise; variant price overrides product price; compare-at must exceed price (DB CHECK + zod). Cart prices are always read from the DB; lines flag `priceChanged`.
- Inventory: stock columns are not writable by any client role; only `adjust_inventory` (conditional UPDATE, can't drop below reserved) changes it and logs a movement + audit row. Cart adds lock the cart row and re-check stock; no reservation happens in the cart — checkout (Phase 4) must reserve/decrement atomically.
- Guest cart: 32-byte random token in an httpOnly Secure SameSite=Lax cookie; DB stores only its SHA-256; 30-day sliding expiry; expired/merged guest carts purged opportunistically. On sign-in the guest cart is merged (capped at stock and 10/line, unavailable items skipped) and the cookie cleared.
- Search: `simple` full-text + escaped ILIKE on name (trigram index), category name and SKU. Drafts/archived and unpublished categories never appear.
- Caching: Redis is not available on the edge runtime, so public REST responses use HTTP/CDN caching (short TTL). Availability in the cart is always read live. No customer data is cached publicly.
- Wishlist: signed-in only (guest wishlist not enabled); archived products drop out automatically.

## Tests (run 12 Oct 2026)
- `tests/db/phase3_catalog_cart.sql` (run via the Cloud SQL runner; always rolls back): **55/55 passed** — catalog admin, publishing rules, SKU/slug uniqueness, price checks, stock writes blocked, negative stock, audit, listing/search/filters/draft exclusion, guest isolation, stock limits, price change, merge, cross-customer access, wishlist.
- `bunx vitest run`: **24/24 passed**.
- Browser: REST endpoints (200/400), add to bag → persisted after reload with guest cookie, no console errors.
- `EXPLAIN ANALYZE catalog_list` (search + filter + sort, 9 products): ~14 ms. Re-measure with the real catalogue.

## Not done / next (Phase 4)
- Concurrency across *different* carts is intentionally allowed (no cart reservation); overselling is prevented at order placement — Phase 4 must reserve stock with a conditional UPDATE inside the order transaction.
- Media upload endpoint and admin UI deferred to the admin dashboard phase.
- Automated frontend interaction tests are limited to the Playwright smoke run above.
