# Art by Elyzaveta launch checklist

**For a future, explicit launch request only.** The [19 December release](PRIVATE_REVIEW_2026-12-19.md) is a private review. Public visitors must continue to see Coming Soon until approval.

## Before switching

- [ ] Record the approved commit, current environment flag values and last healthy Render release. Keep credentials out of the release notes. Take fresh database and Storage backups and verify a restore on an isolated copy.
- [ ] Sign in with studio MFA. Check each work against physical stock and other listings. Confirm prices, dimensions, framing, certificate, dispatch timing, insured shipping, collection arrangements, discounts and policies. Check any unresolved enquiries under Admin → Notifications against the inbox before resending anything.
- [ ] Archive remaining review-only listings or remove their publication dates without deleting order history. Expire open test sessions and disable test-only discounts. Confirm the public catalogue and sitemap contain no test entries. Check each available work has a matching active live AUD price.
- [ ] Run `npm run check`, `npm run test:db`, `npm run test:e2e:db` and `npm run test:e2e` against isolated test services. Verify owner access, customer signup with a fresh approved inbox, recovery, test checkout, invoices, worker heartbeat, email delivery and signed tracking callback. Check current provider limits and the backup plan.

## Open the site only after approval

- [ ] Prepare the launch code while the gate stays on. The current `app/page.tsx` always renders Coming Soon. Make the approved release serve Home at `/`, keep a reversible Coming Soon path and redirect `/home` to the canonical homepage. Update canonical links, navigation, site chrome and sitemap. Keep the waitlist records.
- [ ] Check the live Stripe account, live keys and the signed `https://artbyelyzaveta.shop/api/stripe/webhook` destination. Retain both sets of webhook secrets for reconciliation. Switch to `PAYMENT_MODE=live`, `ENABLE_LIVE_CHECKOUT=true`, `ENABLE_TEST_CHECKOUT=false` and `ENABLE_DEMO_CHECKOUT=false`. Remove `PRELAUNCH_TEST_PAINTING_IDS`.
- [ ] After checking for pending test jobs, set `EMAIL_DELIVERY_MODE=live` and remove `EMAIL_TEST_RECIPIENT`. Check the verified sender, studio recipient, Supabase Auth redirects and scheduled worker. Keep private account, order and admin checks active.
- [ ] Release the approved code with `PREVIEW_GATE_ENABLED=false` and `ENABLE_SEARCH_INDEXING=true`. Rebuild and deploy on the existing Render service. Verify health, HTTPS and the www redirect. Check Home, Shop, details, cart and checkout on a phone and desktop. No operator charge is needed.
- [ ] Inspect `/robots.txt`, `/sitemap.xml`, canonical URLs, product prices and availability, social previews and search exclusions. Keep checkout, order links, login, account, APIs, preview and administration out of search results.

## Monitor the first real order

- [ ] Match one successful Stripe payment and signed webhook to one order, discount, shipping fee, sold original, paid invoice and each expected email. Confirm guest and owner access. Update any external marketplace listing promptly to prevent a second sale.
- [ ] For dispatch, buy the label through Australia Post, save the real tracking number and verify 17TRACK registration, the carrier scan, the customer link and the delivered email. For collection, confirm instructions, zero shipping and handover without a tracking call.
- [ ] Monitor Render errors, Supabase availability, webhook retries, invoice retrieval, mail queue, delivery failures and stock during the first day. Resolve uncertain SMTP outcomes against the provider activity log before a retry.

## Emergency stop

Disable both checkout flags immediately. Preserve webhook credentials and reconcile existing sessions, payments and refunds. For a full rollback, restore the verified protected build and its preview flags, including blocked indexing and test-recipient mode. Verify Coming Soon, the gate and the health endpoint. Follow the [rollback procedure](ROLLBACK.md) without overwriting business records.
