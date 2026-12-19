import { NextResponse } from "next/server";
import { z } from "zod";
import { getAccountIdentity } from "@/lib/auth/authorization";
import { triggerEmailOutbox } from "@/lib/email/outbox";
import { canSetFulfilment, canSetOrderStatus } from "@/lib/fulfilment";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { registerOrderTracking } from "@/lib/tracking/registration";
import { australiaPostTrackingUrl } from "@/supabase/functions/tracking-webhook/seventeen-track";

const schema = z.object({
  action: z.enum(["fulfill", "update", "delay", "cancel", "commission_update"]),
  notify: z.boolean(),
  fulfillmentStatus: z.enum([
    "unfulfilled",
    "preparing",
    "shipped",
    "delivered",
    "cancelled",
    "returned",
  ]),
  orderStatus: z.enum([
    "pending",
    "confirmed",
    "delayed",
    "cancelled",
    "refunded",
    "completed",
  ]),
  trackingCarrier: z.string().trim().max(100),
  trackingNumber: z.string().trim().max(200),
  trackingUrl: z.union([z.literal(""), z.url().max(1000)]),
  commissionEta: z.union([z.literal(""), z.iso.date()]),
  customerMessage: z.string().trim().max(3000),
  internalNotes: z.string().trim().max(5000),
  commissionStage: z.enum([
    "enquiry",
    "accepted",
    "deposit_paid",
    "in_progress",
    "review",
    "complete",
    "dispatched",
  ]),
  expectedDispatch: z.union([z.literal(""), z.iso.date()]),
});
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAccountIdentity();
  if (user?.profile.role !== "admin" || user.aal !== "aal2")
    return NextResponse.json(
      { error: "AAL2 administrator access required" },
      { status: 403 },
    );
  const id = (await params).id;
  const parsed = schema.safeParse(await request.json());
  if (!z.uuid().safeParse(id).success || !parsed.success)
    return NextResponse.json({ error: "Review the update" }, { status: 400 });
  const value = parsed.data;
  const supabase = await createClient();
  // The AAL2 check above permits reading is_demo, which is outside the customer column grant.
  // Keep the administrator's own session for every audited mutation.
  const { data: existingOrder, error: lookupError } = await createAdminClient()
    .from("orders")
    .select(
      "delivery_method, is_demo, tracking_number, tracking_url, fulfillment_status,payment_status,order_status",
    )
    .eq("id", id)
    .maybeSingle();
  if (lookupError)
    return NextResponse.json(
      { error: "Could not load the current order. Please retry." },
      { status: 503 },
    );
  if (!existingOrder)
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const collection = existingOrder.delivery_method === "collection";
  if (collection) {
    value.trackingNumber = "";
    value.trackingCarrier = "";
    value.trackingUrl = "";
  }
  if (value.trackingUrl && new URL(value.trackingUrl).protocol !== "https:")
    return NextResponse.json(
      { error: "Use a secure HTTPS tracking link." },
      { status: 400 },
    );
  const changing = existingOrder.fulfillment_status !== value.fulfillmentStatus;
  const paid =
    (["paid", "partially_refunded"].includes(existingOrder.payment_status) ||
      existingOrder.is_demo) &&
    !["refunded", "cancelled"].includes(existingOrder.order_status);
  if (
    value.action === "cancel" ||
    !canSetFulfilment(
      existingOrder.fulfillment_status,
      value.fulfillmentStatus,
      paid,
    ) ||
    !canSetOrderStatus(
      existingOrder.order_status,
      value.orderStatus,
      value.fulfillmentStatus,
      paid,
    ) ||
    (value.action === "commission_update" && changing)
  ) {
    return NextResponse.json(
      {
        error:
          "Check payment and save each fulfilment stage in order. Use the dedicated cancellation or return action when needed.",
      },
      { status: 409 },
    );
  }
  const defaultsToAustraliaPost =
    existingOrder.delivery_method === "shipping" &&
    value.fulfillmentStatus === "shipped" &&
    Boolean(value.trackingNumber);
  const detectedCarrier =
    value.trackingCarrier ||
    (/auspost\.com\.au/i.test(value.trackingUrl) ||
    /AU$/i.test(value.trackingNumber) ||
    defaultsToAustraliaPost
      ? "Australia Post"
      : "");
  const numberChanged =
    value.trackingNumber.trim().toUpperCase() !==
    (existingOrder.tracking_number ?? "").trim().toUpperCase();
  const priorGeneratedUrl = existingOrder.tracking_number
    ? australiaPostTrackingUrl(existingOrder.tracking_number)
    : "";
  const shouldRefreshGeneratedUrl =
    detectedCarrier === "Australia Post" &&
    numberChanged &&
    value.trackingUrl === priorGeneratedUrl;
  const trackingUrl =
    (shouldRefreshGeneratedUrl ? "" : value.trackingUrl) ||
    (detectedCarrier === "Australia Post"
      ? australiaPostTrackingUrl(value.trackingNumber)
      : "");
  if (value.fulfillmentStatus === "delivered" && changing) {
    const { error: detailError } = await supabase.rpc("admin_update_order", {
      p_order_id: id,
      p_action: "update",
      p_notify: false,
      p_changes: {
        tracking_carrier: detectedCarrier,
        tracking_number: value.trackingNumber,
        tracking_url: trackingUrl,
        customer_status_message: value.customerMessage,
        internal_admin_notes: value.internalNotes,
      },
    });
    const { error: deliveredError } = detailError
      ? { error: detailError }
      : await supabase.rpc("admin_mark_order_delivered", {
          p_order_id: id,
          p_tracking_status: collection ? "Collected" : "Delivered",
          p_latest_event: {
            description: collection
              ? "Collected from the studio."
              : "Marked as delivered by the studio.",
            date: new Date().toISOString(),
          },
        });
    if (deliveredError)
      return NextResponse.json({ error: "Order not updated" }, { status: 503 });
    await triggerEmailOutbox(id);
    return NextResponse.json({ ok: true });
  }
  const { error } =
    value.action === "commission_update"
      ? await supabase.rpc("admin_update_commission", {
          p_order_id: id,
          p_stage: value.commissionStage,
          // PostgreSQL function arguments are nullable, but generated
          // PostgREST types cannot represent argument nullability.
          p_eta: (value.commissionEta || null) as unknown as string,
          p_expected_dispatch: (value.expectedDispatch ||
            null) as unknown as string,
          p_customer_message: value.customerMessage,
          p_internal_notes: value.internalNotes,
          p_notify: value.notify,
        })
      : await supabase.rpc("admin_update_order", {
          p_order_id: id,
          p_action: value.action,
          p_notify: value.notify,
          p_changes: {
            ...(changing
              ? { fulfillment_status: value.fulfillmentStatus }
              : {}),
            order_status: value.orderStatus,
            tracking_carrier: detectedCarrier,
            tracking_number: value.trackingNumber,
            tracking_url: trackingUrl,
            commission_eta: value.commissionEta,
            customer_status_message: value.customerMessage,
            internal_admin_notes: value.internalNotes,
          },
        });
  if (error)
    return NextResponse.json({ error: "Order not updated" }, { status: 503 });
  if (value.notify) await triggerEmailOutbox(id);
  const trackingRegistration =
    !collection && value.fulfillmentStatus === "shipped" && value.trackingNumber
      ? await registerOrderTracking({ orderId: id, supabase }).catch(() => ({
          attempted: false,
          registered: false,
          message:
            "The order was saved, but automatic tracking could not start.",
        }))
      : null;
  return NextResponse.json({ ok: true, trackingRegistration });
}
