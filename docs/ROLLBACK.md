# Rollback

## Protected review as of 19 December 2026

1. Keep the public Coming Soon page. Set `PREVIEW_GATE_ENABLED=true`, `ENABLE_SEARCH_INDEXING=false`, `ENABLE_LIVE_CHECKOUT=false`, `ENABLE_TEST_CHECKOUT=false` and `ENABLE_DEMO_CHECKOUT=false`. Keep the preview secrets and the studio email restriction. Stop new checkout sessions without disabling reconciliation.
2. For a gallery regression, redeploy `46e8f1b68e81d393a9b0b7a917abe23dc430c6fd` with the protected environment. The earlier baseline is `0f68d561b45021c86df1e6c40a37f623ff28053d`. For a later launch rollback, use the verified December app in the [release record](PRIVATE_REVIEW_2026-12-19.md). Check environment settings again after rollback. Old snapshots can contain live flags.
3. Confirm a public 200 on the waitlist, 307 to preview on Shop, 403 on anonymous checkout, 200 on health and a blanket indexing block. Check outstanding Stripe sessions in their original mode. Keep webhook credentials, reconcile payments and refunds, then verify queue and worker health.
4. Preserve all orders, event logs and artwork. Compare with private backups in an isolated restore first. Repair database issues with an additive migration. Never import a snapshot over newer business data.

Only this section and the tracking procedure below apply to the protected release. All older launch, demo and Convex procedures are archival.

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
