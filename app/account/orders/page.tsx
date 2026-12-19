import { publicStorefront } from "@/lib/storefront";
import Link from "next/link";
import { formatMoney } from "@/lib/catalog";
import { requireAccount } from "@/lib/auth/authorization";
import { formatMelbourneDate } from "@/lib/date-time";
import { fulfillmentLabel, formatDisplayValue } from "@/lib/presentation";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const user = await requireAccount("/account/orders");
  const query = (await createClient())
    .from("orders")
    .select(
      "order_reference, created_at, total_cents, currency, payment_status, delivery_method, fulfillment_status, commission_eta, tracking_url, order_items(title)",
    )
    .eq("customer_user_id", user.id);
  if (publicStorefront())
    query.or(
      "stripe_mode.eq.live,and(stripe_mode.is.null,order_type.eq.commission)",
    );
  const { data: orders, error } = await query
    .order("created_at", { ascending: false })
    .limit(24);
  if (error) throw new Error("Order history could not be loaded.");
  return (
    <section className="account-panel">
      <p className="eyebrow">Orders</p>
      <h1>Your artwork orders</h1>
      {orders?.length ? (
        <div className="order-list">
          {orders.map((order) => {
            const items = order.order_items as unknown as { title: string }[];
            return (
              <Link
                className="order-card"
                href={`/account/orders/${order.order_reference}`}
                key={order.order_reference}
              >
                <span>
                  <strong>{order.order_reference}</strong>
                  <small>{formatMelbourneDate(order.created_at)}</small>
                </span>
                <span>
                  <strong>{items[0]?.title ?? "Artwork"}</strong>
                  <small>
                    {formatDisplayValue(order.payment_status)} ·{" "}
                    {fulfillmentLabel(
                      order.fulfillment_status,
                      order.delivery_method,
                    )}
                  </small>
                </span>
                <strong>
                  {formatMoney(order.total_cents, order.currency)}
                </strong>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="empty-state">
          <h2>No orders yet</h2>
          <p>
            When you purchase an original or commission, it will appear here.
          </p>
          <Link className="cta-link" href="/shop">
            Explore paintings
          </Link>
        </div>
      )}
    </section>
  );
}
