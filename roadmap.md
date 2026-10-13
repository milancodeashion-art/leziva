# LEZIVA Roadmap

## Phase 0 — Foundation
- [x] Architecture + docs, design tokens, conventions, /api/health
- [ ] Official logo + favicon — blocked: logo file not uploaded
- [ ] Velocity endpoints — blocked: Velocity API PDF not uploaded

## Phase 1 — Backend, database, auth
- [x] Lovable Cloud enabled; profiles, roles, audit log, deletion requests, rate limits (docs/PHASE1_BACKEND.md)
- [x] Register / login / logout / logout everywhere / forgot + reset password / Google
- [x] Account page, role-change server function (super_admin only), /api/ready
- [ ] First super admin — waits on owner signing up (bootstrap steps in docs)
- [ ] Branded auth emails — waits on a sender domain

## Phase 2 — Storefront
- [x] Catalog schema + sample catalogue (9 products), listing with filters/sort/pagination in URL, product page, search
- [x] Header, mobile menu, footer, bag drawer + bag page, wishlist, addresses, orders (empty until checkout), info pages, newsletter
- [ ] Real product catalogue + photography — waits on owner
- [ ] Contact details, returns terms, full legal text — waits on owner
- [ ] Best sellers section — waits on real order data

## Phase 3 — Catalog, inventory, cart, wishlist
- [x] Variants/SKU pricing, inventory movements, admin catalog functions, REST /api/v1, search v2
- [x] Persistent cart (account + guest cookie) with merge on sign-in (docs/PHASE3_CATALOG_CART.md)
- [ ] Admin dashboard UI + image uploads — later phase
- [ ] Real catalogue — waits on owner

## Phase 4 — Checkout (Razorpay + COD)
- [x] Checkout, coupons, GST, delivery charges, COD, Razorpay payment + webhook, orders pages (docs/PHASE4_CHECKOUT.md)
- [ ] Register webhook URL in Razorpay dashboard — owner, after publishing
- [ ] Full browser payment test — waits on a signed-up account
- [ ] Order emails — waits on sender domain
## Phase 5 — Shipping (Velocity) & order tracking
## Phase 5+ — Emails, jobs, admin dashboard, launch hardening
