import { publicStorefront } from "@/lib/storefront";
import { NextResponse } from "next/server";
import { getAccountIdentity } from "@/lib/auth/authorization";
import type { StripeMode } from "@/lib/env";
import { generateInvoicePdf } from "@/lib/invoice-pdf";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ reference: string }> },
) {
  const reference = (await params).reference;
  const token = new URL(request.url).searchParams.get("token");
  const user = await getAccountIdentity();
  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("*, order_items(*), invoices(*)")
    .eq("order_reference", reference)
    .maybeSingle();
  if (!order) return new NextResponse("Invoice unavailable", { status: 404 });
  if (
    publicStorefront() &&
    (order.is_demo || order.stripe_mode === "test") &&
    !(user?.profile.role === "admin" && user.aal === "aal2")
  )
    return new NextResponse("Invoice unavailable", { status: 404 });
  let allowed =
    user?.id === order.customer_user_id ||
    (user?.profile.role === "admin" && user.aal === "aal2");
  if (!allowed && token) {
    const { data: tokenOrderId } = await admin.rpc("lookup_guest_order", {
      p_token: token,
    });
    allowed = tokenOrderId === order.id;
  }
  if (!allowed) return new NextResponse("Invoice unavailable", { status: 404 });

  const stripeInvoice = order.invoices
    .filter((invoice) => invoice.stripe_invoice_id)
    .sort((a, b) => b.version - a.version)[0];
  if (stripeInvoice?.stripe_invoice_id) {
    const mode = stripeInvoice.stripe_mode as StripeMode | null;
    let pdfUrl: string | null = null;
    if ((mode === "test" || mode === "live") && mode === order.stripe_mode) {
      try {
        const current = await getStripe(mode, false).invoices.retrieve(
          stripeInvoice.stripe_invoice_id,
        );
        if (
          current.metadata?.order_id !== order.id ||
          current.livemode !== (mode === "live") ||
          current.status !== "paid" ||
          current.amount_remaining !== 0 ||
          current.total !== order.total_cents ||
          current.currency !== order.currency.toLowerCase()
        ) {
          return new NextResponse(
            "Your invoice is being prepared. Please try again shortly.",
            {
              status: 503,
              headers: {
                "Cache-Control": "private, no-store",
                "Retry-After": "15",
              },
            },
          );
        }
        pdfUrl = current.invoice_pdf ?? null;
        if (
          pdfUrl !== stripeInvoice.invoice_pdf_url ||
          stripeInvoice.stripe_status !== "paid"
        )
          await admin
            .from("invoices")
            .update({
              stripe_status: current.status,
              hosted_invoice_url: current.hosted_invoice_url ?? null,
              invoice_pdf_url: pdfUrl,
            })
            .eq("id", stripeInvoice.id);
      } catch {
        // During an outage, only use a previously confirmed paid invoice.
        if (stripeInvoice.stripe_status === "paid")
          pdfUrl = stripeInvoice.invoice_pdf_url;
      }
    }
    if (pdfUrl && /^https:\/\/([a-z0-9-]+\.)+stripe\.com\//i.test(pdfUrl))
      return NextResponse.redirect(pdfUrl, {
        headers: {
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    return new NextResponse("Stripe invoice is still being prepared", {
      status: 503,
      headers: { "Retry-After": "15", "Cache-Control": "private, no-store" },
    });
  }

  if (!order.is_demo)
    return new NextResponse(
      "Invoice unavailable or still being prepared. Please try again shortly.",
      {
        status: order.payment_status === "paid" ? 503 : 404,
        headers: { "Cache-Control": "private, no-store" },
      },
    );

  // Historical demo orders have no Stripe payment and retain their preview PDF.
  const pdf = await generateInvoicePdf(
    order as unknown as Record<string, unknown>,
    order.order_items as unknown as Record<string, unknown>[],
  );
  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${order.order_reference}.pdf"`,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
