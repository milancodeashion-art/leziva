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
- Background work uses a Postgres jobs table + cron route instead of Redis/BullMQ (no persistent Redis on edge).
- All colors/fonts/motion are tokens in `src/styles.css`; components use semantic classes only.
- Full plan: docs/ARCHITECTURE.md; task list: roadmap.md.
