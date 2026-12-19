# Operations

> Start with the [final private release](FINAL_READINESS_2026-12-19.md), [recovery procedure](DISASTER_RECOVERY.md) and [future launch checklist](PRODUCTION_GO_LIVE_CHECKLIST.md). Earlier payment reports are historical.

## Environments and cost boundary

- Supabase project: `art-by-elyzaveta` (`fhxgcvdwvagqnxgydyca`), Sydney `ap-southeast-2`, Free.
- Render uses the existing Singapore Starter web service, the `prelaunch/production-readiness` branch, manual deploys and the `artbyelyzaveta.shop` domain.
- Keep `PREVIEW_GATE_ENABLED=true` and `ENABLE_SEARCH_INDEXING=false`. The public root serves Coming Soon and its subscriber form.
- Keep `STOREFRONT_MODE=private`, `PAYMENT_MODE=disabled`, `ENABLE_LIVE_CHECKOUT=false`, `ENABLE_TEST_CHECKOUT=false` and `ENABLE_DEMO_CHECKOUT=false`. Keep both review allowlists empty. See [rollback](ROLLBACK.md) for every protected setting.
- Keep application email in test mode and restricted to the approved studio address. Supabase Auth has its own SMTP settings.
- No public launch, real payment, or fresh paid upgrade is authorized.

Supabase Free can pause after low activity. Do not add keepalive traffic to defeat that limit. Reassess plan, backups, and support before real commerce launch.

## Local database

```bash
npm run supabase:start
npm run supabase:reset
npm run test:db
npm run types:supabase
```

The seed contains only fictional `.example.test` users and addresses. A reset is destructive only to the disposable local stack.

## Admin bootstrap and MFA

1. Lisa registers through `/signup` and verifies her email.
2. A trusted operator assigns `profiles.role = 'admin'` by verified `auth.users.id` using the postgres/service boundary. Never expose a public role-assignment endpoint and never trust `user_metadata.role`.
3. On next login, `/admin` redirects the admin to TOTP enrollment until a verified factor exists.
4. Every admin page and sensitive RPC requires `role = admin` and `aal2`.
5. Enroll a second TOTP factor on a separate trusted authenticator/device as the recovery factor. Store both authenticator backups securely; Supabase TOTP does not use traditional one-time recovery codes.
6. Test sign-out, AAL1 denial, TOTP challenge, AAL2 access, and factor removal before launch.

## Storage

- `artwork-public`: optimized variants; public read, admin AAL2 write.
- `artwork-originals`: private masters; admin AAL2 only.
- `commission-inspiration`: private; server-created upload paths and admin AAL2 read.
- `return-evidence`: private paths keyed by user and return request; owner upload/read and admin AAL2 read.
- `invoices`: private; owner or admin AAL2 access, with short-lived signed delivery where needed.

Future artwork processing happens in the admin browser: validate source dimensions/size, create deterministic WebP variants, and upload directly to Storage. Render must not proxy multi-megabyte masters or transform them per request.

## Historical demo commerce mode

The former demo checkout called the service-only `create_demo_order` RPC. It validated the painting and authoritative price, atomically reserved the one-of-one work, created order/items/timeline/outbox records, marked the order paid and confirmed, and labelled it `is_demo=true`. No Stripe payment occurred. This endpoint is disabled in live mode; historical demo records remain labelled truthfully.

Historical demo cancellation/refund uses the database-only demo RPC and can restock only when explicitly selected. `Reset demo order` is restricted to an AAL2 admin and preserves audit/order history. Stripe orders instead use their stored test/live mode, signed webhooks, and Stripe-generated invoices.

## Email delivery and outbox

Application and webhook transactions insert deduplicated `email_outbox` rows. The Render server claims a bounded batch atomically, renders the relevant template, sends through SMTP2GO over TLS and records the result. The minute job calls the authenticated worker as a fallback. Check its heartbeat and any uncertain deliveries under Admin → Notifications. Reconcile with provider and inbox evidence before retrying a message whose acceptance is unknown.

Application order notifications use:

```text
EMAIL_DELIVERY_MODE=test
EMAIL_TEST_RECIPIENT=hello@artbyelyzaveta.shop
STORE_NOTIFICATION_EMAIL=hello@artbyelyzaveta.shop
```

Configure `SMTP2GO_SMTP_HOST`, `SMTP2GO_SMTP_PORT`, `SMTP2GO_SMTP_USER`, `SMTP2GO_SMTP_PASSWORD`, and the verified `EMAIL_FROM` sender in Render before testing application email. The Render web service uses SMTP2GO's implicit-TLS port `443`; this avoids the SMTP ports restricted on Render Free while keeping transport encryption enabled. Verify order confirmation, admin new order, tracking, delay, commission update, invoice, cancellation, refund, return, contact, and commission delivery. Supabase Auth SMTP is configured separately in Auth settings with the same SMTP user and verified sender/domain.

An `email-outbox` Edge Function is deployed as a dormant, custom-authenticated fallback. It is not used by the current Render SMTP path and has no SMTP2GO API key configured.

## Australia Post tracking through 17TRACK

Australia Post shipments use 17TRACK API v2.4 with explicit carrier code `1151`; the website does not require an Australia Post Shipping & Tracking API contract. When an AAL2 administrator enters a tracking number and marks a non-demo Shipping order as Shipped, the Render server registers only that tracking number and carrier with 17TRACK. Collection and demo orders are rejected before any provider call. Repeated saves use a database claim and 17TRACK's already-registered response as idempotency guards.

17TRACK posts complete tracking updates to:

```text
https://fhxgcvdwvagqnxgydyca.supabase.co/functions/v1/tracking-webhook
```

The public Edge Function preserves the raw body and verifies the `sign` header as the hexadecimal SHA-256 of `raw_body + "/" + TRACK17_API_KEY`. It accepts only current Australia Post tracking numbers already associated with eligible Shipping orders. Structured `latest_status.status = "Delivered"` enters the existing atomic Delivered transition; the existing `email_outbox` dedupe key remains the final exactly-once mail guard. A successful transition calls the protected Render email-outbox endpoint so SMTP2GO delivery is not left queued.

Required secret placement:

- Render: `TRACK17_API_KEY`, plus the existing `EMAIL_OUTBOX_TRIGGER_SECRET`.
- Supabase Edge Functions: `TRACK17_API_KEY`, `RENDER_EMAIL_OUTBOX_URL`, and `RENDER_EMAIL_OUTBOX_SECRET`.

The two outbox secret variables above contain the same secret under environment-specific names. Never use a `NEXT_PUBLIC_` prefix. The retired `AUSTRALIA_POST_API_KEY`, `AUSTRALIA_POST_API_PASSWORD`, `AUSTRALIA_POST_ACCOUNT_NUMBER`, and `TRACKING_CRON_SECRET` variables are not used. The former hourly `art-by-elyzaveta-tracking-hourly` pg_cron job and `tracking-check` function are retired after the signed webhook endpoint is verified.

The server retries a temporary registration failure once, respecting short Retry-After windows. If registration still fails, confirm the tracking number and retry the same shipment update later. Use **Mark delivered** only after independent confirmation of delivery. It uses the same atomic timeline and outbox path.

## Auth URLs

Allowed site/redirect URLs must include the exact HTTPS production domain and local development callback:

- `https://artbyelyzaveta.shop`
- `https://artbyelyzaveta.shop/auth/callback`
- `http://localhost:3000/auth/callback`

Password-reset links return to `/reset-password`. Recheck redirects after any domain or `www` decision.

## Order operations

- Fulfillment, tracking, customer status, internal notes, commission stage/ETA, returns, cancellation, and refund actions require admin AAL2.
- Historical demo cancellations/refunds never call Stripe. Stripe cancellations/refunds use the order's stored mode even after the active checkout mode changes. Unpaid sessions must be confirmed expired before restocking.
- Restocking a one-of-one painting happens only after a full successful refund and an explicit restock choice.
- Only AAL2 admins can use `Reset demo order`, and only when `is_demo=true`.
- Shipped/delivered purchases use the return workflow rather than cancellation.
- Audit and timeline rows are append-only from the application.

## Daily studio work

Use Admin → Enquiries to read Contact and Commission messages. Use Notifications for the independent delivery record and worker heartbeat. Reading a message sends nothing. Do not infer receipt from a queued job. Check the studio inbox, including Bin, and provider activity before authorising a retry.

Set dimensions in centimetres. The longest side sets Australian shipping per original. Use the override only for a documented exception. Recheck publication and any marketplace hold after edits. Keep direct prices and promotions within the approved commercial terms. The dashboard excludes test payments. Use Stripe test mode and the separate audit history to investigate archived tests.

## Routine checks

Before each release run formatting, lint, typecheck, unit tests, pgTAP, Playwright, and a production build. Review Supabase security/performance advisors after DDL changes. Review Render build/runtime logs and memory after deployment.
