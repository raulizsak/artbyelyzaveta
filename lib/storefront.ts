// A partial production configuration must never publish the private review.
export function publicStorefront() {
  return (
    process.env.STOREFRONT_MODE === "public" &&
    process.env.PREVIEW_GATE_ENABLED === "false" &&
    process.env.PAYMENT_MODE === "live" &&
    process.env.ENABLE_LIVE_CHECKOUT === "true" &&
    process.env.ENABLE_TEST_CHECKOUT === "false" &&
    process.env.ENABLE_DEMO_CHECKOUT !== "true" &&
    process.env.EMAIL_DELIVERY_MODE === "live" &&
    process.env.ENABLE_SEARCH_INDEXING === "true"
  );
}
export function isReviewArtwork(p: { slug: string; category: string | null }) {
  return (
    p.slug.startsWith("private-review-") ||
    p.category === "Pre-launch verification"
  );
}
export function liveEligible(p: {
  slug: string;
  category: string | null;
  marketplace_hold: boolean;
}) {
  return p.marketplace_hold === false && !isReviewArtwork(p);
}
export function privateReview() {
  return (
    process.env.PREVIEW_GATE_ENABLED === "true" ||
    (process.env.NODE_ENV === "production" && !publicStorefront())
  );
}
