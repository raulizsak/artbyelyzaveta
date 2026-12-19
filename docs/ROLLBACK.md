# Rollback

## Emergency return to protected review

1. Stop new sales immediately. In the existing Render service apply all fields below in one change and rebuild the known-good reviewed code. The [readiness report](FINAL_READINESS_2026-12-19.md) records the protected release. If the newest app is the problem, the tested private fallback is `ffb5bdee275d50cf9af01e5f91e26fe4137fcf8a`. Verify the effective environment after redeployment. Never restore an old environment wholesale.

```text
STOREFRONT_MODE=private
PREVIEW_GATE_ENABLED=true
PAYMENT_MODE=disabled
ENABLE_LIVE_CHECKOUT=false
ENABLE_TEST_CHECKOUT=false
ENABLE_DEMO_CHECKOUT=false
EMAIL_DELIVERY_MODE=test
ENABLE_SEARCH_INDEXING=false
EMAIL_TEST_RECIPIENT=hello@artbyelyzaveta.shop
PRELAUNCH_TEST_PAINTING_IDS=
PRELAUNCH_TEST_CUSTOMER=
```

2. Keep preview password and cookie secrets. Preserve Stripe keys, webhook secrets and the worker. Keep new customer mail under review while restricted. Check active or pending Stripe sessions in the mode recorded on each order. Expire unpaid sessions before considering a stock release. Reconcile asynchronous successes, refunds, invoices and queued messages. A switch cannot revoke an already opened Stripe session. Check the provider log before any resend.
3. In a clean session verify Coming Soon and the waitlist at the root (200), 307 to preview for Home, Shop, Checkout, Account and Admin, anonymous session creation 403, health 200, robots blocking all and a root-only sitemap. Confirm protected access still works and the checkout reports unavailable. Check error logs and Admin → Notifications.
4. Reinstate affected marketplace holds by exact ID if required. Preserve waitlist, payments, order amounts and all events. Never import a backup over newer business data. Use [isolated recovery](DISASTER_RECOVERY.md) to prepare a reviewed forward repair before reopening.

Only this procedure and the tracking section below apply to this release. Older procedures are archival.

## 17TRACK tracking automation

If signed webhook processing is uncertain, first clear the webhook URL in the 17TRACK dashboard or temporarily remove `TRACK17_API_KEY` from the Supabase Edge Function secrets. This makes the endpoint fail closed without changing order state. Leave the additive tracking columns and order history in place. Restore the prior application commit only after stopping new automatic registrations; Lisa can continue using the existing manual Delivered action. Recover with a forward migration and redeploy the webhook before restoring its dashboard URL. Do not re-enable the obsolete direct Australia Post poller because this store is not eligible for that API.

## Historical live checkout — 30 August 2026

Current payment release: `ab4b2bf`. If payment correctness is uncertain, keep `PAYMENT_MODE=live` and set `ENABLE_LIVE_CHECKOUT=false` and `ENABLE_TEST_CHECKOUT=false`, then redeploy. Do not switch to demo: that would enable non-payment orders. Preserve both webhook signing secrets and both Stripe keys so existing transactions/refunds can still reconcile. Never erase orders, refund records, or audit history. Investigate and apply a forward fix before re-enabling checkout.

The sections below describe the historical demo cutover, not the current live-payment rollback procedure.

## Historical demo release

The Supabase/demo-commerce cutover is developed and released directly from `main`. Record the ending release commit before deployment. The previous known-good baseline is `796903a`; prefer a normal forward revert commit or a Render redeploy of a known-good commit rather than rewriting history.

## If the deployed demo release has a problem

1. Keep `ENABLE_TEST_CHECKOUT=false`, `ENABLE_LIVE_CHECKOUT=false`, and search indexing disabled.
2. If order creation is suspect, temporarily change `PAYMENT_MODE` away from `demo` to disable checkout, then redeploy the last known-good commit or create a forward revert on `main`.
3. Do not delete Supabase data; preserve it for diagnosis.
4. Stripe is inactive in demo mode; do not enable or invoke it during rollback.
5. If email delivery is causing retries, remove/rotate the SMTP2GO key or deploy with non-live email delivery while preserving queued outbox rows.

## After eventual production merge

1. Immediately disable checkout flags if order/payment correctness is uncertain.
2. Redeploy the starting known-good commit recorded in the release report.
3. Keep Stripe webhooks enabled long enough to ingest already-created PaymentIntent/refund events; reconcile them before disabling anything.
4. Export affected Supabase order/event rows through a secure operator path without logging customer data.
5. If required, temporarily restore the prior Convex runtime commit and its existing cloud deployment/environment variables. The cloud Convex project is deliberately retained for this purpose.
6. Never roll back database migrations destructively on the live database. Use a new forward migration after diagnosis.

Do not use `git reset --hard`, delete the Supabase project, delete Convex cloud data, or erase customer records as part of rollback.
