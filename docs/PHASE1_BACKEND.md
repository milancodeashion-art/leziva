# Phase 1 — Backend, Database, Auth (as built)

## Stack mapping (per docs/ARCHITECTURE.md)
- Database: Lovable Cloud PostgreSQL. Schema changes are versioned SQL migrations applied through the Cloud migration workflow (never ad-hoc on production). Connection pooling and shutdown are managed by the platform's HTTP data API (PostgREST); no long-lived TCP pool exists on the edge runtime.
- ORM: generated typed client (`src/integrations/supabase/types.ts`) — no second ORM.
- Auth: Lovable Cloud Auth (email+password, Google). Passwords hashed by the auth service (bcrypt); never stored in app tables. Short-lived access JWT + rotating, revocable refresh tokens are stored hashed by the auth service — no custom sessions table needed.
- Redis: **not available** on the edge runtime. Rate limiting uses a Postgres fixed-window table (`rate_limits` + `check_rate_limit`), fail-closed. Caching uses HTTP/CDN + TanStack Query. Revisit if a managed Redis over HTTP is added later.
- API docs: server functions are typed RPC; HTTP endpoints listed below. OpenAPI will be generated when public REST endpoints exist (Phase 2+ webhooks).

## Schema
| Table | Purpose | Key indexes |
|---|---|---|
| profiles | Customer identity (id = auth user id), email, normalized_email, display_name, account_status, email_verified_at, last_login_at | PK, UNIQUE(normalized_email) |
| user_roles | user ↔ app_role (super_admin, catalog_manager, order_manager, support_agent, customer) | UNIQUE(user_id, role) (also serves user lookup), (role) |
| audit_logs | actor, action, resource, request_id, sanitized metadata | (created_at DESC), (actor_id, created_at DESC) |
| data_deletion_requests | privacy requests; no destructive deletion yet | (user_id), partial UNIQUE one open request per user |
| rate_limits | limiter buckets | PK(bucket, window_start), (window_start) |

Triggers: sign-up → profile + `customer` role + audit entry; auth updates sync email, verification and last-login.

## Authorization
- RLS on every table, deny by default. Users read only their own profile/roles/requests; users can update only `display_name` (column grant).
- No insert/update/delete policies on `user_roles`. Changes only via `assign_role`/`revoke_role` (security definer, super_admin only, audited; cannot revoke own super_admin).
- `write_audit`, `check_rate_limit` are executable only server-side (service role).

## Endpoints
| Kind | Name | Auth |
|---|---|---|
| GET | /api/health | public, liveness |
| GET | /api/ready | public, DB up/down only (503 when down) |
| serverFn | guardAuthAttempt | public, rate-limits login/register/reset per IP + email |
| serverFn | getMe, updateDisplayName, getDeletionRequests, requestDataDeletion | signed in |
| serverFn | changeUserRole | signed in; DB enforces super_admin |

Responses use `{ ok, data }` / `{ ok:false, error:{ code, message } }`.

## Auth flows
Register (email verification required), login, logout, logout everywhere (global revoke), forgot password (uniform response), reset password (signs out other sessions), Google sign-in. Verification and reset emails use the platform's default auth email sender until a branded sender domain is configured.

## Rate limits
login 10/15min, register 5/h, password_reset 5/h, resend_verification 5/h, account_sensitive 10/h, admin_action 60/10min. The auth service also applies its own built-in limits.

## First super admin (one-time bootstrap)
No admin account is seeded. After the owner signs up and verifies their email, a project owner runs once in the Cloud SQL editor:
```sql
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin' FROM public.profiles WHERE normalized_email = '<owner email>';
```
All later role changes go through `assign_role`.

## Backups and migrations
Cloud provides automated daily backups. Write additive migrations (add columns nullable/with defaults, backfill, then constrain). Never drop columns in the same release that stops using them.

## Extending in later phases
New tables reference `profiles(id)` (not auth users), follow CREATE → GRANT → RLS → policies, use `has_role`/`is_staff` for staff access, and write audit entries through server code for sensitive actions.
