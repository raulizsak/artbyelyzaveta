import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminOrderActions } from "@/components/admin-order-actions";
import { EmailInvoiceButton } from "@/components/email-invoice-button";
import { RefundForm } from "@/components/refund-form";
import { ResendOrderEmailButton } from "@/components/resend-order-email-button";
import { requireAdminAal2 } from "@/lib/auth/authorization";
import { formatMoney } from "@/lib/catalog";
import { formatMelbourneDateTime } from "@/lib/date-time";
import {
  fulfillmentLabel,
  orderEventLabel,
  formatDisplayValue,
  formatTrackingStatus,
} from "@/lib/presentation";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function Page({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const reference = (await params).reference;
  await requireAdminAal2(`/admin/orders/${encodeURIComponent(reference)}`);
  const { data: order } = await createAdminClient()
    .from("orders")
    .select(
      "*, order_items(*), order_discounts(*), order_events(*), refunds(*), invoices(*)",
    )
    .eq("order_reference", reference)
    .maybeSingle();
  if (!order) notFound();
  const items = order.order_items as unknown as {
    id: string;
    title: string;
    dimensions: string | null;
    medium: string | null;
    unit_price_cents: number;
  }[];
  const events = (
    order.order_events as unknown as {
      id: string;
      customer_safe_description: string;
      created_at: string;
    }[]
  ).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const discounts = order.order_discounts as unknown as {
    id: string;
    code: string;
    applied_cents: number;
  }[];
  const address = order.shipping_address as Record<string, string>;
  const latestTrackingEvent = order.latest_tracking_event as {
    description?: string;
    location?: string | null;
    stage?: string | null;
    subStatus?: string | null;
    date?: string | null;
    time?: string | null;
  } | null;
  const latestTrackingEventTime =
    latestTrackingEvent?.time ?? latestTrackingEvent?.date;
  return (
    <section className="account-panel">
      <Link className="text-button" href="/admin/orders">
        ← Orders
      </Link>
      <div className="section-heading">
        <div>
          <p className="eyebrow">
            {formatDisplayValue(`${order.order_type} order`)}
          </p>
          <h1>
            {order.order_reference}{" "}
            {order.is_demo ? <span className="demo-badge">DEMO</span> : null}
          </h1>
        </div>
        <div className="status-row">
          <span>{formatDisplayValue(order.payment_status)}</span>
          <span>
            {fulfillmentLabel(order.fulfillment_status, order.delivery_method)}
          </span>
        </div>
      </div>
      <div className="detail-grid">
        <article>
          <h2>Artwork</h2>
          {items.map((item) => (
            <div key={item.id}>
              <strong>{item.title}</strong>
              <p>
                {item.medium} · {item.dimensions}
              </p>
              <p>{formatMoney(item.unit_price_cents, order.currency)}</p>
            </div>
          ))}
          <hr />
          <dl className="financial-breakdown">
            <div>
              <dt>Artwork subtotal</dt>
              <dd>{formatMoney(order.subtotal_cents, order.currency)}</dd>
            </div>
            {discounts.map((discount) => (
              <div key={discount.id}>
                <dt>{discount.code}</dt>
                <dd>−{formatMoney(discount.applied_cents, order.currency)}</dd>
              </div>
            ))}
            {!discounts.length && order.discount_cents > 0 ? (
              <div>
                <dt>Discount</dt>
                <dd>−{formatMoney(order.discount_cents, order.currency)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Shipping</dt>
              <dd>{formatMoney(order.shipping_cents, order.currency)}</dd>
            </div>
            {order.tax_cents > 0 ? (
              <div>
                <dt>GST / tax</dt>
                <dd>{formatMoney(order.tax_cents, order.currency)}</dd>
              </div>
            ) : null}
            <div className="financial-breakdown__total">
              <dt>Order total</dt>
              <dd>{formatMoney(order.total_cents, order.currency)}</dd>
            </div>
            <div>
              <dt>Amount paid</dt>
              <dd>
                {formatMoney(
                  order.amount_paid_cents ??
                    (order.paid_at ? order.total_cents : 0),
                  order.currency,
                )}
              </dd>
            </div>
            {order.amount_refunded_cents > 0 ? (
              <div>
                <dt>Amount refunded</dt>
                <dd>
                  {formatMoney(order.amount_refunded_cents, order.currency)}
                </dd>
              </div>
            ) : null}
          </dl>
        </article>
        <article>
          <h2>Customer</h2>
          <p>
            {order.customer_first_name} {order.customer_last_name}
            <br />
            <a href={`mailto:${order.customer_email}`}>
              {order.customer_email}
            </a>
            <br />
            {order.customer_phone}
          </p>
          <p>
            <strong>Delivery:</strong>{" "}
            {formatDisplayValue(order.delivery_method)}
          </p>
          {order.delivery_method === "shipping" ? (
            <address>
              {address.recipient_name}
              <br />
              {address.line1}
              <br />
              {address.suburb} {address.state} {address.postcode}
              <br />
              {address.country}
            </address>
          ) : (
            <p>
              Personal Collection · Shipping charged:{" "}
              {formatMoney(order.shipping_cents, order.currency)}
            </p>
          )}
        </article>
      </div>
      {order.delivery_method === "shipping" ? (
        <section className="admin-action-panel tracking-summary">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Shipment</p>
              <h2>Tracking</h2>
            </div>
            {order.tracking_status ? (
              <span className="status-pill">
                {formatTrackingStatus(order.tracking_status)}
              </span>
            ) : null}
          </div>
          <dl className="detail-list">
            <div>
              <dt>Carrier</dt>
              <dd>{order.tracking_carrier || "Not set"}</dd>
            </div>
            <div>
              <dt>Tracking number</dt>
              <dd>{order.tracking_number || "Not set"}</dd>
            </div>
            <div>
              <dt>Tracking link</dt>
              <dd>
                {order.tracking_url ? (
                  <a href={order.tracking_url} rel="noreferrer" target="_blank">
                    Open carrier tracking
                  </a>
                ) : (
                  "Not set"
                )}
              </dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{formatTrackingStatus(order.tracking_status)}</dd>
            </div>
            <div>
              <dt>Automation</dt>
              <dd>
                {order.tracking_provider === "17track"
                  ? `17TRACK · ${formatDisplayValue(order.tracking_registration_status)}`
                  : "Not registered"}
              </dd>
            </div>
            <div>
              <dt>Carrier code</dt>
              <dd>{order.tracking_carrier_code ?? "Not set"}</dd>
            </div>
            <div>
              <dt>Latest event</dt>
              <dd>
                {latestTrackingEvent?.description ? (
                  <>
                    {latestTrackingEvent.description}
                    {latestTrackingEvent.location
                      ? ` · ${latestTrackingEvent.location}`
                      : ""}
                    {latestTrackingEventTime
                      ? ` · ${formatMelbourneDateTime(latestTrackingEventTime)}`
                      : ""}
                  </>
                ) : (
                  "No carrier event yet"
                )}
              </dd>
            </div>
            <div>
              <dt>Last tracking update</dt>
              <dd>
                {order.last_tracking_check_at
                  ? formatMelbourneDateTime(order.last_tracking_check_at)
                  : "Not checked yet"}
              </dd>
            </div>
            <div>
              <dt>Delivered</dt>
              <dd>
                {order.delivered_at
                  ? formatMelbourneDateTime(order.delivered_at)
                  : "Not delivered"}
              </dd>
            </div>
            <div>
              <dt>17TRACK registered</dt>
              <dd>
                {order.tracking_registered_at
                  ? formatMelbourneDateTime(order.tracking_registered_at)
                  : "Not registered yet"}
              </dd>
            </div>
            <div>
              <dt>Last webhook</dt>
              <dd>
                {order.last_tracking_webhook_at
                  ? formatMelbourneDateTime(order.last_tracking_webhook_at)
                  : "No webhook received"}
              </dd>
            </div>
            {order.tracking_registration_error ? (
              <div>
                <dt>Registration error</dt>
                <dd>{order.tracking_registration_error}</dd>
              </div>
            ) : null}
            {order.tracking_error ? (
              <div>
                <dt>Latest error</dt>
                <dd>{order.tracking_error}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      ) : (
        <section className="admin-action-panel">
          <h2>Studio collection</h2>
          <p>
            {order.delivered_at
              ? "Collected on " + formatMelbourneDateTime(order.delivered_at)
              : "Arrange the pickup time with the customer before marking the artwork as collected."}
          </p>
        </section>
      )}
      <AdminOrderActions
        collection={order.delivery_method === "collection"}
        initial={{
          fulfillmentStatus: order.fulfillment_status,
          orderStatus: order.order_status,
          trackingCarrier: order.tracking_carrier ?? "",
          trackingNumber: order.tracking_number ?? "",
          trackingUrl: order.tracking_url ?? "",
          commissionEta: order.commission_eta ?? "",
          customerMessage: order.customer_status_message ?? "",
          internalNotes: order.internal_admin_notes ?? "",
          commissionStage: order.commission_stage ?? "enquiry",
          expectedDispatch: order.expected_dispatch ?? "",
        }}
        orderId={order.id}
        orderType={order.order_type}
        paymentStatus={order.payment_status}
        isDemo={order.is_demo}
      />
      <div className="detail-grid">
        <section>
          <h2>Timeline</h2>
          <ol className="order-timeline">
            {events.map((event) => (
              <li key={event.id}>
                <span />
                <div>
                  <strong>
                    {orderEventLabel(
                      event.customer_safe_description,
                      order.delivery_method,
                    )}
                  </strong>
                  <small>{formatMelbourneDateTime(event.created_at)}</small>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Stripe invoice and refund</h2>
          {order.invoices.some((invoice) => invoice.stripe_invoice_id) ||
          order.is_demo ? (
            <a
              className="secondary-action"
              href={`/api/orders/${order.order_reference}/invoice`}
              target="_blank"
            >
              View Stripe invoice PDF
            </a>
          ) : null}
          {!order.is_demo && order.payment_status === "paid" ? (
            <EmailInvoiceButton orderId={order.id} />
          ) : null}
          <ResendOrderEmailButton orderId={order.id} />
          {order.payment_status === "paid" ||
          order.payment_status === "partially_refunded" ? (
            <RefundForm
              amountRefunded={order.amount_refunded_cents}
              orderId={order.id}
              total={order.total_cents}
              isDemo={order.is_demo}
              stripeMode={order.stripe_mode}
            />
          ) : (
            <p>Refund actions become available after a confirmed payment.</p>
          )}
        </section>
      </div>
    </section>
  );
}
