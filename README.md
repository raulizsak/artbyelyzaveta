# Art by Elyzaveta

An online shop for original paintings and commissions. The application uses Next.js 16 on Render, Supabase PostgreSQL, Auth and Storage, Stripe Checkout and SMTP2GO transactional email.

The public root serves Coming Soon and the waitlist. Open [the protected preview](https://artbyelyzaveta.shop/preview?next=%2Fhome) with the existing password. Search indexing and public sales remain disabled. See the [private review and test evidence](docs/PRIVATE_REVIEW_2026-12-19.md).

## Architecture

- Next.js App Router, React, TypeScript, and Tailwind CSS on Render
- Supabase PostgreSQL with RLS, Auth with mandatory admin TOTP/AAL2, and Storage
- Embedded Stripe checkout with transactional stock reservations, signed webhooks, refunds and paid invoices
- SMTP2GO SMTP delivery from the Render server with a durable Supabase email outbox
- Australia Post tracking through 17TRACK v2.4: server-side registration on dispatch and signed Supabase Edge Function webhooks
- Pre-generated WebP artwork variants; no paid runtime image transformations
- Vitest, Playwright, and pgTAP security/commerce suites

The private release takes payments only in Stripe test mode and restricts them to isolated review artwork and the studio inbox. Test and live catalogues synchronise separately.

## Local setup

Use Node.js 22.12 or later, Docker Desktop and Git.

```bash
npm install
npm run supabase:start
```

Copy `.env.example` to `.env.local`. Use the local URL and publishable/secret values printed by `supabase:start`, keep `ENABLE_TEST_CHECKOUT=false` unless testing Stripe, then run:

```bash
npm run dev
```

Local Supabase uses ports `55430`–`55439` to avoid Windows-reserved `5432x` ranges. Mail is captured locally at the Mailpit URL printed by the CLI and is never delivered externally.

## Environment

`.env.example` is authoritative. Important boundaries:

- Supabase and Stripe publishable keys and the public Supabase URL can be sent to the browser.
- `SUPABASE_SECRET_KEY`, Stripe secret/webhook keys, `TRACK17_API_KEY`, `SMTP2GO_SMTP_USER`, `SMTP2GO_SMTP_PASSWORD`, and `RATE_LIMIT_SECRET` are server-only.
- Demo checkout is limited to local development with explicit opt-in.
- The protected Render service uses `PAYMENT_MODE=test`, `ENABLE_TEST_CHECKOUT=true` and `PRELAUNCH_TEST_PAINTING_IDS`.
- `ENABLE_LIVE_CHECKOUT` must remain `false` until separate go-live approval.
- Keep `EMAIL_DELIVERY_MODE=test` with the approved `EMAIL_TEST_RECIPIENT` during review.
- `ENABLE_SEARCH_INDEXING=false` keeps the migration environment out of search results.

Never commit `.env.local`, production exports, customer data, or private files.

## Database workflow

All schema and policy changes live in `supabase/migrations`. The safe fake fixtures are in `supabase/seed.sql`.

```bash
npm run supabase:reset
npm run test:db
npm run types:supabase
```

`supabase:reset` recreates the local database, applies every migration, and loads fake fixtures. `test:db` runs direct-token RLS/storage and atomic commerce pgTAP tests. `types:supabase` regenerates `lib/supabase/database.types.ts` from the local migrated schema. To regenerate from the cloud project after linking credentials:

```bash
npm run types:supabase -- --project-id=fhxgcvdwvagqnxgydyca
```

## Media and Convex migration

```bash
npm run media:optimize
npm run migrate:convex -- --export-dir=C:\path\to\unpacked-export
```

Both scripts are dry-run-safe. The production import has completed and was count-verified; the command remains available for an idempotent recovery/import run with `--execute`. Raw exports stay outside the repository. The application no longer has a Convex runtime/package/source dependency, while the cloud Convex deployment is retained temporarily for rollback.

## Verification

```bash
npm run format
npm run lint
npm run typecheck
npm run test
npm run test:db
npm run test:e2e
npm run test:e2e:db
npm run build
```

The suites cover catalogue and input validation, direct RLS and storage access, admin AAL1/AAL2 boundaries, atomic one-of-one reservation, webhook/refund idempotency, guest-token rotation, price tampering, failed-payment release, responsive buyer flows, and rapid mobile gallery interaction.

## Deployment boundary

Render deploys manually from `prelaunch/production-readiness`. Keep `PREVIEW_GATE_ENABLED=true` and verify Coming Soon, protected routes and the database-backed health check after every release. Follow [operations](docs/OPERATIONS.md) and [rollback](docs/ROLLBACK.md). The [launch checklist](docs/PRODUCTION_GO_LIVE_CHECKLIST.md) requires separate public launch approval.

Operational detail is in [Operations](docs/OPERATIONS.md), [Migration report](docs/MIGRATION_REPORT.md), [Rollback](docs/ROLLBACK.md), and the [Production go-live checklist](docs/PRODUCTION_GO_LIVE_CHECKLIST.md).
