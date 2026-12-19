import Link from "next/link";
import { requireAdminAal2 } from "@/lib/auth/authorization";
import { formatMelbourneDateTime } from "@/lib/date-time";
import { createClient } from "@/lib/supabase/server";

export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; page?: string }>;
}) {
  await requireAdminAal2("/admin/enquiries");
  const params = await searchParams;
  const commissions = params.view === "commissions";
  const page = Math.min(
    10000,
    Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1),
  );
  const from = (page - 1) * 25;
  const base =
    "/admin/enquiries?view=" + (commissions ? "commissions" : "contact");
  const db = await createClient();
  const result = commissions
    ? await db
        .from("commission_enquiries")
        .select(
          "id,created_at,name,email,subject,phone,notes,inspiration,dimensions,budget,timing",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, from + 24)
    : await db
        .from("contact_enquiries")
        .select("id,created_at,name,email,subject,message", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, from + 24);
  if (result.error) throw new Error("Enquiries could not be loaded.");
  return (
    <section className="account-panel">
      <p className="eyebrow">Studio inbox</p>
      <h1>Enquiries</h1>
      <nav aria-label="Enquiry type" className="button-row">
        <Link
          className={commissions ? "secondary-action" : "primary-action"}
          aria-current={!commissions ? "page" : undefined}
          href="/admin/enquiries"
        >
          Contact
        </Link>
        <Link
          className={commissions ? "primary-action" : "secondary-action"}
          aria-current={commissions ? "page" : undefined}
          href="/admin/enquiries?view=commissions"
        >
          Commissions
        </Link>
      </nav>
      <p>
        Open a message to read it. Check{" "}
        <Link href="/admin/notifications">Notifications</Link> for delivery
        issues.
      </p>
      <div className="order-list" style={{ overflowWrap: "anywhere" }}>
        {result.data.map((row) => (
          <details key={base + row.id} className="account-panel">
            <summary style={{ cursor: "pointer" }}>
              <strong>{row.subject}</strong> · {row.name} ·{" "}
              {formatMelbourneDateTime(row.created_at)}
            </summary>
            <p>
              {row.email}
              {"phone" in row && row.phone ? " · " + row.phone : null}
            </p>
            {"message" in row ? (
              <p style={{ whiteSpace: "pre-wrap" }}>{row.message}</p>
            ) : (
              <div style={{ whiteSpace: "pre-wrap" }}>
                {row.dimensions && (
                  <p>
                    <strong>Dimensions</strong> {row.dimensions}
                  </p>
                )}
                {row.budget && (
                  <p>
                    <strong>Budget</strong> {row.budget}
                  </p>
                )}
                {row.timing && (
                  <p>
                    <strong>Timing</strong> {row.timing}
                  </p>
                )}
                {row.inspiration && (
                  <p>
                    <strong>Inspiration</strong> {row.inspiration}
                  </p>
                )}
                {row.notes && <p>{row.notes}</p>}
              </div>
            )}
            <small>Reference {row.id.slice(0, 8)}</small>
          </details>
        ))}
        {!result.data.length && <p>No enquiries on this page.</p>}
      </div>
      <nav className="button-row" aria-label="Enquiry pages">
        {page > 1 && (
          <Link
            className="secondary-action"
            href={base + "&page=" + (page - 1)}
          >
            Previous
          </Link>
        )}
        {(result.count ?? 0) > from + 25 && (
          <Link
            className="secondary-action"
            href={base + "&page=" + (page + 1)}
          >
            Next
          </Link>
        )}
      </nav>
    </section>
  );
}
