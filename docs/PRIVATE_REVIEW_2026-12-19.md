# Art by Elyzaveta · Private review

19 December 2026, Melbourne time

> Historical snapshot. The [final readiness report](FINAL_READINESS_2026-12-19.md) supersedes this review. Test paintings and the review code are archived and checkout is disabled.

**Ready for private review. Public sales remain closed.** The public [landing page](https://artbyelyzaveta.shop/) still offers the waitlist. Open the [private home page](https://artbyelyzaveta.shop/preview?next=%2Fhome) with the existing preview password. See [review instructions](#i-private-preview) for the test paintings, invoices and admin tools.

## A. Git

The working directory is `C:\Users\PC\Documents\ChatGPT\Art by Elyzaveta`. The remote is [raulizsak/artbyelyzaveta](https://github.com/raulizsak/artbyelyzaveta.git). The protected release uses `prelaunch/production-readiness`. Remote `main` remained at `2c17d948a884f2ee929dfc9dfb4222d9a33eb828`.

| Commit                                     | Work                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------- |
| `e9970a8`                                  | Prelaunch checkpoint                                                            |
| `7025056`                                  | Protected review, notification processing and readiness fixes                   |
| `a953d3a`                                  | Isolated test data tooling                                                      |
| `0f68d56`                                  | Local-only auth callback destinations, previous Render release                  |
| `70d7e5e057e5c8409a2c7ce5b3dbf708a9c661a2` | Order permissions, fulfilment, tracking retry, invoice access, alerts and tests |
| `46e8f1b68e81d393a9b0b7a917abe23dc430c6fd` | Original art showcase, catalogue separation, gallery and accessible controls    |
| `c9b6aaedf93d67a964a56f1aa56f220b4eff5902` | Mobile tap recovery after a fast swipe, keyboard focus and regression coverage  |

The [file manifest](prelaunch-evidence/2026-12-19-release-files.txt) contains the 214 changed paths between main and the December application revision `c9b6aae`. The separate documentation update covers README, operations, rollback, this report, the manifest and the launch checklist. Private exports, test login data, signed URLs and checkout sessions are excluded from Git.

## B. Supabase

The dashboard and application point to [art-by-elyzaveta](https://supabase.com/dashboard/project/fhxgcvdwvagqnxgydyca), Sydney. Project health was healthy. The Free plan has no managed recovery point available in this project.

The earlier protected deployment applied five migrations. No additional database migration was needed for the December application fixes.

| Migration                                       | Purpose                                            |
| ----------------------------------------------- | -------------------------------------------------- |
| `20261028002128_prelaunch_inventory_integrity`  | Reservation, price and payment consistency         |
| `20261028004119_prelaunch_media_access`         | Administrator access to artwork media              |
| `20261028005325_prelaunch_tracking_event_order` | Duplicate and stale tracking event handling        |
| `20261028095346_reliable_notification_delivery` | Outbox leases, attempts, reconciliation and health |
| `20261028103311_notification_scheduler`         | Authenticated minute worker                        |

**Recovery evidence.** The October isolated PostgreSQL restore matched checksums for 64 tables and 2,133 rows, with 79 Storage files verified separately. The rehearsal ran 23 commerce and 30 notification assertions. On 19 December I exported and read back 747 records across 28 public tables and 192 objects totalling 63,798,026 bytes. The files include 33 private originals, 150 public derivatives and nine private inspiration files. All 183 painting media references resolved. SHA-256 checks matched the local copies. The fresh export supplements the earlier restore rehearsal. It excludes the managed Auth schema and is a series of reads, so repeat a full isolated restore before launch.

After deployment the 17 painting rows, 183 media rows, 28 Stripe catalogue records, 27 orders, five subscribers, two refunds and six profiles matched the backup. These counts include test and historical data. All three invoices remained. Two paid test invoices refreshed only their hosted and PDF URLs. Keep the local `test-results/private-readiness` directory private and outside version control. It contains sensitive recovery files.

**Permissions and accounts.** The original 26 public tables had row-level security enabled. Both new worker tables enable it in the migration. Local policy and browser tests cover guest, owner, customer, admin and second-factor boundaries. Public derivatives can be shared by URL. Originals and private enquiry uploads are restricted. The confirmed studio login is the only admin and the dedicated Supabase factor endpoint verified one enrolled factor. Email signup is enabled and confirmation is required. The earlier general user listing omitted the factor.

**Operations.** The deployed functions are `tracking-webhook` and the dormant `email-outbox` fallback. The active SMTP worker runs on Render. Supabase cron calls `private.dispatch_email_worker()` each minute using a Vault-held credential. The worker completed at 17:19:00 with zero retries, permanent failures or ambiguous outcomes on that run. The Stripe endpoint runs on Render.

**Advisor review.** Leaked-password protection is disabled. Four signed-in security-definer functions for discount editing, archiving, delivery and media reordering warrant continuing review of their internal admin checks. Two internal event tables intentionally have no direct client policies. The advisor also flagged foreign-key indexes for delivery attempts and order discounts and unused indexes. No broad permission changes or index deletions were made.

## C. Stripe and inventory

Both credentials identify the same Australian AUD account. Charges and payouts were enabled. Each mode has an enabled [webhook destination](https://artbyelyzaveta.shop/api/stripe/webhook) with ten event types covering Checkout completion, expiry, asynchronous payment, PaymentIntent and refund events. Only isolated test payments were taken. All eight available real paintings have synced test and live catalogue records.

| Real Stripe test-mode exercise | Observed result                                                                                                                                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shipping                       | A$120 artwork less A$12 discount plus A$15 postage. A$123 paid, order confirmed and test artwork sold.                                                                                                                      |
| Collection                     | A$120 less A$12, no postage. A$108 paid, then refunded in test mode. No automatic restock.                                                                                                                                  |
| Decline and expiry             | Unpaid sessions expired, cancelled reservations released, no paid invoice created.                                                                                                                                          |
| Simultaneous buyers            | One request returned 200 and one returned 409. Expiring the single session released the work.                                                                                                                               |
| Signed-in and guest access     | Local owner and admin checks passed. Both deployed guest order links resolved. Both unauthorised invoice requests returned 404. Both authorised requests redirected to Stripe, returned 200 PDF files and had zero balance. |

The invoice route checks the order, payment mode, currency, total, paid state and remaining balance before refreshing a Stripe link. The refunded order retains the original invoice and refund record. The 19 December snapshot contained 15 processed Stripe events, including two completed checkouts, a failed PaymentIntent, four expirations and the refund events. A live charge was deliberately excluded. Duplicate or out-of-order webhook cases were simulated in automated tests.

## D. SMTP2GO and Gmail

SMTP2GO accepted authenticated TLS sends from `noreply@artbyelyzaveta.shop` to the approved studio inbox `hello@artbyelyzaveta.shop`. Gmail's original-message report for the contact test showed **SPF, DKIM and DMARC passed**. Gmail displayed the mail domain `em640556.artbyelyzaveta.shop`, the signing domain `artbyelyzaveta.shop` and TLS encryption.

- Gmail's Bin contained all 13 targeted messages from 19 December. Four were Stripe test-order customer and studio confirmations. Eight were labelled template checks for contact, commission, preparing, shipped, delivered, ready for collection, collected and invoice. The remaining message was a real Supabase recovery email. No password changed.
- The eight template checks used the real transport with controlled content and passed 320 px width checks. They did not dispatch a parcel or move a customer order through fake fulfilment. The collection message displayed A$108 with zero shipping. Messages inspected in Bin were left unread there.
- Gmail also contained the 28 August account confirmation and 37 matching notification alerts. Fresh signup, confirmation, recovery and login ran against local Supabase and its mail capture. The approved production inbox already has an account. The historical confirmation provides delivery evidence for the earlier template only.
- The outbox records attempts and message IDs, reclaims stale leases after five minutes, backs off known temporary failures and holds uncertain sends for review. Unchanged problems now produce weekly reminders. Changes or overdue queues trigger a new check subject to the database's daily alert limit. Admin shows jobs, history and a warning after 15 minutes without a completed run.
- Three contact and five commission notifications entered review during the October migration. The source enquiries are preserved. There is no reliable proof for each historical send. They were neither replayed nor marked as delivered. Check them in [Notifications](https://artbyelyzaveta.shop/admin/notifications) and compare provider activity with received mail before recording a resolution.

## E. Shipping and tracking

I filled the empty package webhook setting in the authenticated 17TRACK account and verified it persisted after reload. The destination is `https://fhxgcvdwvagqnxgydyca.supabase.co/functions/v1/tracking-webhook`. The provider's signed Tracking Updated test reached the Supabase function at 17:06:54 AEDT and returned HTTP 200. An unsigned request returned 401. The v2.4 quota check returned HTTP 200, provider code 0, 200 remaining and zero used. There were no registered store shipments to follow.

For a paid shipment, select Preparing, then Shipped and enter the genuine Australia Post tracking number. The server registers the number and carrier 1151 with 17TRACK, retries transient failures once and recognises an existing registration. After persistent failure, check the saved number and retry in Admin. A signed delivery update can complete the order and queue the customer email. Manual delivery is available after independent confirmation. Use Australia Post separately for labels. The shop uses configured postage per painting. No label purchase or direct carrier rate API was tested.

For collection, use Preparing, Ready for collection and Collected. The customer sees pickup language and zero postage. No tracking call is needed. Both paths ran locally. The first actual shipment is still needed to prove a real scan through to the delivered email.

## F. Website and paintings

All ten [Drive folders](https://drive.google.com/drive/folders/1SjtHX6U8q7r6q2OWdBf99_fVV59sqClF) are accounted for. The import added seven paintings and reconciled three existing listings. Seven folders contained 19 photos. Wildflowers, Two Rivers and Wandering Stillness had empty folders. The artist's own [Bluethumb catalogue](https://bluethumb.com.au/yelyzaveta-mielientieva) supplied missing photographs. The separate Man Portrait draft remains private.

| Painting            | Bluethumb AUD at review | Shop AUD | Shipping AUD | Status    |
| ------------------- | ----------------------: | -------: | -----------: | --------- |
| Cows at Dusk        |                   1,370 |    1,233 |           30 | Available |
| Before the Rain     |                     450 |      405 |           20 | Available |
| White Shadows       |                     340 |      306 |           15 | Available |
| Lighthouse          |                     810 |      729 |           30 | Available |
| Two Rivers          |                     430 |      387 |           15 | Available |
| Wildflowers         |                     450 |      405 |           15 | Available |
| Wandering Stillness |                     400 |      360 |           15 | Available |
| Shiny Peony         |                     340 |      306 |            0 | Available |
| Sunset Valley       |                     540 |      486 |            0 | Sold      |
| Among the flock     |              Unverified |      350 |           40 | Sold      |

I chose the 10% end of the requested range for every comparable work to preserve more of the selling price. The reduction applies to the artwork before shipping. I retained the existing amount on Among the flock. Profit depends on actual framing, materials, packaging, insurance, postage and fees. The import used size-based shipping for new available work and retained existing rates, including free postage for Shiny Peony. Verify the new work's oil-on-canvas, signed, unframed, ready-to-hang and certificate details against the originals before launch. A room photograph may show an illustrative frame.

The private Home page now opens with four selectable works, followed by available originals, the artist and commissions. Cards keep the full painting in view and put stock information under the photograph. The gallery supports touch, keyboard, full-screen images and a room preview. I retained the ivory and olive palette, Cormorant Garamond, Inter, SmoothUI, Motion and Radix. Other requested UI collections informed visual choices where relevant. I did not add their full runtimes. The shop requests alternate room images on pointer interaction and avoids listing the six isolated payment fixtures in the grid, search, home content or sitemap.

All 37 page files have matching loading components. Order screens now use the appropriate authenticated permissions for admin data and customer-owned history. Payment state and sequential fulfilment checks prevent skipping directly to delivery. The notification screen separates intervention from history. Invoice delivery supports signed-in customers, authorised administrators and scoped guest links.

## G. Render

**Final protected deployment** [`dep-dcj2m8i9lscs739hf7e0`](https://dashboard.render.com/web/srv-da3sfpe1egvs73ap5in0/deploys/dep-dcj2m8i9lscs739hf7e0) served commit `c9b6aaedf93d67a964a56f1aa56f220b4eff5902` from 18:00:39 AEDT. This fixed a reproducible missed tap immediately after a fast gallery swipe. In a fresh throttled phone session, the same swipe followed by a tap opened the correct photo. Next, Escape and room preview worked. All ten details, the five viewport checks, restricted checkout and login redirects passed again. At 18:01:01 the worker completed without error. No error-level Render entries appeared in the immediate post-deploy check.

The existing [Render service](https://dashboard.render.com/web/srv-da3sfpe1egvs73ap5in0) runs one Singapore Starter instance with 512 MiB, manual deployment, `npm ci && npm run build`, `npm start` and health check `/api/health`. The existing Starter charge is US$7 per month. No new paid tier, scheduler or subscription was added in this continuation.

Render deployed `46e8f1b` as `dep-dcj21s6gekts738gqmcg` at 17:17:28 AEDT. The previous protected deployment was `dep-dbjsrdvlot8c7385nc20`. Sampled usage on the new instance peaked around 184 MiB during initial checks. The initial post-release error log query was empty. This is a short observation window.

Before and after deployment, the public root returned HTTP 200 and Coming Soon. Unauthenticated Home, Shop, checkout, account and admin returned 307 to the preview gate. Anonymous checkout returned 403, health returned 200, robots disallowed all crawling and the sitemap contained only the root. The Render hostname was also gated. The www hostname redirected to the primary domain. The authorised checkout page contained the Stripe test publishable key only. No access flags or credentials were changed in this deployment.

## H. Tests and evidence

All 20 checks made about ten seconds apart from 17:58:30 through 18:01:44 AEDT returned the Coming Soon page and a preview redirect on each of Home, Shop and Checkout. The [sanitised results](prelaunch-evidence/2026-12-19-verification.json) include those HTTP responses, browser measurements and the checked painting paths.

| Scope                        | Result                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code and dependencies        | Formatting, ESLint, TypeScript, webpack production build and all 38 static generation steps passed. npm audit reported zero known vulnerabilities at review.                                                                                                                                                                    |
| Unit tests                   | 153 passed in 23 files, including pricing, order state, collection messages, invoice access, tracking failures and retry limits.                                                                                                                                                                                                |
| Local PostgreSQL             | 165 pgTAP assertions passed. These exercise real local database functions, grants, RLS and inventory handling.                                                                                                                                                                                                                  |
| Local Supabase browser tests | Five passed. Admin MFA, painting upload and reorder, publication, editing and archiving, discounts, competing buyers, shipping, collection, customer authentication, order access and permission denial.                                                                                                                        |
| Storefront browser suite     | 22 passed with six device-specific skips on the final application revision. Repeated gallery, keyboard and missing-click checks also passed. Several scenarios deliberately mock quote, disabled payment and network error responses.                                                                                           |
| External providers           | Two real Stripe test-mode payments, a test refund, SMTP2GO sends and Gmail receipts, a Supabase recovery email, 17TRACK quota and signed provider callback. There was no live charge, label purchase, physical shipment or customer email.                                                                                      |
| Deployed visual checks       | Home and Shop passed at 320, 390, 768, 1024 and 1440 px. Ten distinct detail pages opened. Eight available and two sold cards rendered without horizontal overflow or JavaScript errors. No test listing appeared. Admin and account pages redirected to login without a user session. The draft rendered the unavailable page. |
| Deployed phone and desktop   | Inspected Home, Shop, Lighthouse, About, Contact and Commissions at 390 and 1440 px. Checked the feature controls, keyboard navigation, swipe, room view, heading, canonical URLs, social image metadata and product structured data.                                                                                           |
| Performance sample           | In Chromium with a 390 px viewport and 4× CPU slowdown, two Shop samples showed largest contentful paint of 1.14 and 1.41 seconds, with zero measured layout shift. These are synthetic observations on the available connection. No field interaction data or uptime guarantee is implied.                                     |

On the final build, Shop's largest contentful paint measured 1.252 seconds on the throttled phone and 0.804 seconds on desktop. Landing, Home, Shop and Lighthouse had zero observed layout shift on both profiles. Local screenshots are stored under `test-results/private-readiness/after-*`. No sensitive request traces or private customer data are included in this report.

## I. Private preview

1. Open [Private preview](https://artbyelyzaveta.shop/preview?next=%2Fhome) and use the existing shared preview password. The secure preview cookie lasts seven days. Visiting the root still shows Coming Soon.
2. Browse [Shop](https://artbyelyzaveta.shop/shop), open [Lighthouse](https://artbyelyzaveta.shop/shop/lighthouse), try the gallery, then add a painting to your bag. Real work can be browsed without being sold in test mode.
3. For a test payment, use only the separate [shipping example](https://artbyelyzaveta.shop/shop/private-review-review-shipping-3530725d) or [collection example](https://artbyelyzaveta.shop/shop/private-review-review-collection-3530725d) in an otherwise empty bag. Use the approved studio email and [Stripe test payment details](https://docs.stripe.com/testing). Never enter a real card. A successful test reserves that one-off example.
4. For [Admin](https://artbyelyzaveta.shop/admin), sign in with the studio account, then use the existing authenticator. The preview password alone does not grant administration access.
5. To add a painting, open [New painting](https://artbyelyzaveta.shop/admin/paintings/new). Enter its name, dimensions, price and shipping, add a main photo and optional room views, then use **Save painting**. Keep it in Draft while editing. Choose Available and save when ready. Confirm the photo order and synchronised price in the catalogue. Use Sold or Archive when appropriate to retain history.
6. Open [Orders](https://artbyelyzaveta.shop/admin/orders) to inspect the shipping and refunded collection examples. Buyers can open [their order history](https://artbyelyzaveta.shop/account/orders) or the guest link in their own confirmation email and choose the invoice. Check [Notifications](https://artbyelyzaveta.shop/admin/notifications) for email delivery.

## J. Remaining checks

| Item                            | Minimum next step and timing                                                                                                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Artwork details and margin      | Before accepting real money, verify the physical stock and delivery assumptions in section F, including other marketplace availability. Costs were unavailable for a profit calculation.                                         |
| Eight historical notifications  | Before launch, check the preserved enquiries and any replies. Resolve each using evidence. Today's new email delivery worked.                                                                                                    |
| Production account confirmation | The approved inbox is already confirmed. A fresh approved test address would permit an up-to-date production signup check. The local flow, historical confirmation, active template and new recovery delivery were checked.      |
| Backup and monitoring           | Repeat an isolated restore with the latest data before launch and set a suitable continuing recovery schedule. Current exports are local. Review the Free plan's limits and outstanding advisor findings.                        |
| Actual carrier and live payment | Verify the first genuine purchase after launch and the first genuine Australia Post scan at dispatch. Manual delivery is available if tracking stalls.                                                                           |
| Owner decision                  | Public Home, live checkout, general email delivery and indexing remain disabled pending explicit approval. Use the [separate future launch checklist](PRODUCTION_GO_LIVE_CHECKLIST.md) and [rollback instructions](ROLLBACK.md). |
