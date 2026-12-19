# Publishing the shop

**Wait for explicit owner authorisation.** The [current release](FINAL_READINESS_2026-12-19.md) is private. The switch is implemented. No code edit, domain transfer, database reset or merge to main is needed. Record the operator, timestamp, approval, exact release SHA, non-secret flags and previous healthy deployment.

## Before changing Render

1. Take a [fresh encrypted backup](DISASTER_RECOVERY.md) and verify the isolated restore. Check local `npm run check`, `npm run test:db`, `npm run test:e2e:db` and `npm run test:e2e` against that release. Check health, studio MFA, worker heartbeat, provider quotas, support mailbox, HTTPS and the primary domain.
2. Confirm which works are cleared for direct pricing and online discounts under the [marketplace terms](https://bluethumb.com.au/p/membership-agreement). Eight saleable originals are on hold. Recheck physical possession, exclusivity, prices, active promotions, current marketplace availability, signed front, dimensions, insured services if advertised, dispatch and collection arrangements. Check each matching live Stripe price in AUD. Leave unapproved works held. A switch with all holds intact would offer no available originals.
3. In the verified Sydney Supabase project, capture the prior hold values. For each cleared original, replace both placeholders below with its verified UUID and current approved price in cents. Require exactly one returned row each time. An empty result means stop and investigate. Never run a bulk release. New work listed elsewhere must be held before publishing. Never release review fixtures.

```sql
update public.paintings set marketplace_hold = false
where id = '<approved UUID>'::uuid and price_cents = <approved cents>
  and marketplace_hold and status = 'available' and published_at is not null
  and slug not like 'private-review-%'
  and category is distinct from 'Pre-launch verification'
returning id, slug, price_cents, shipping_cents, marketplace_hold;
```

Changing a hold also changes the anonymous database catalogue policy immediately. Do this only in the authorised window. An individual hold can be restored by setting it true by verified ID, without changing sale state or amounts.

4. In Admin check Enquiries and Notifications. Reconcile any incomplete test sessions and messages before switching mail. Verify live key types in `STRIPE_LIVE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_LIVE_PUBLISHABLE_KEY`, the signed destination `https://artbyelyzaveta.shop/api/stripe/webhook`, both webhook secrets and both key sets for reconciliation. Preserve Supabase, Auth, worker, preview and tracking secrets. Verify `STORE_NOTIFICATION_EMAIL`, SMTP2GO sender, Auth callback URLs and the 17TRACK destination in [Operations](OPERATIONS.md). Leave the subscriber list in place.

## Authorised release

On the existing Render web service, confirm manual deploys, the reviewed SHA on `prelaunch/production-readiness` and the production domain. In Environment apply all these fields together. Empty values mean remove the field. Keep all other values. Save, rebuild and deploy the reviewed commit once. Do not republish a previous environment export.

```text
STOREFRONT_MODE=public
PREVIEW_GATE_ENABLED=false
PAYMENT_MODE=live
ENABLE_LIVE_CHECKOUT=true
ENABLE_TEST_CHECKOUT=false
ENABLE_DEMO_CHECKOUT=false
EMAIL_DELIVERY_MODE=live
ENABLE_SEARCH_INDEXING=true
EMAIL_TEST_RECIPIENT=
PRELAUNCH_TEST_PAINTING_IDS=
PRELAUNCH_TEST_CUSTOMER=
```

The storefront checks the combined mode on the server. Changing just the preview flag cannot open the production store. Checkout also checks Stripe key types. Keep the previous deployment available for [emergency rollback](ROLLBACK.md).

## Acceptance and monitoring

- Open a new browser without cookies. Verify health 200, actual Home at `/`, HTTP 307 from `/home` to `/`, Shop, search, filters, correctly priced Product metadata, responsive gallery, bag, shipping tiers, free collection, discounts and the live checkout surface. No operator charge is necessary. Verify test and demo checkout are unavailable.
- Verify the correct canonical domain, public robots and sitemap. Inspect the list of URLs for held, draft, archived and review works. Verify account and admin still require sign-in, admin requires MFA, and a guest cannot open another order or its invoice.
- Watch errors, memory, scheduler, mail and webhook retries through the first day. Reconcile the first genuine sale to a single reservation, charge, sold original, discount, invoice, order timeline and messages. Immediately reconcile external availability. For the first real shipment verify the actual carrier scan and delivery update. Collection must never register a parcel. Roll back immediately for any privacy, payment or inventory discrepancy.
