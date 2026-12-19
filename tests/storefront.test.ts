import { it, expect, vi, afterEach } from "vitest";
import {
  publicStorefront,
  privateReview,
  liveEligible,
} from "../lib/storefront";
import { shippingCents, paintingTerms } from "../lib/shipping";
import { checkoutSchema } from "../lib/checkout";
const launch = {
  STOREFRONT_MODE: "public",
  PREVIEW_GATE_ENABLED: "false",
  PAYMENT_MODE: "live",
  ENABLE_LIVE_CHECKOUT: "true",
  ENABLE_TEST_CHECKOUT: "false",
  ENABLE_DEMO_CHECKOUT: "false",
  EMAIL_DELIVERY_MODE: "live",
  ENABLE_SEARCH_INDEXING: "true",
};
afterEach(() => vi.unstubAllEnvs());
it("only releases the public storefront as a complete configuration", () => {
  vi.stubEnv("NODE_ENV", "production");
  for (const [key, value] of Object.entries(launch)) vi.stubEnv(key, value);
  expect(publicStorefront()).toBe(true);
  expect(privateReview()).toBe(false);
  for (const [key, value] of Object.entries(launch)) {
    vi.stubEnv(key, key === "ENABLE_DEMO_CHECKOUT" ? "true" : "wrong");
    expect(privateReview()).toBe(true);
    vi.stubEnv(key, value);
  }
});
it("withholds affected and review artwork even when the shop opens", () => {
  const art = { slug: "painting", category: null, marketplace_hold: false };
  expect(liveEligible(art)).toBe(true);
  expect(liveEligible({ ...art, marketplace_hold: true })).toBe(false);
  expect(liveEligible({ ...art, slug: "private-review-abc" })).toBe(false);
  expect(liveEligible({ ...art, category: "Pre-launch verification" })).toBe(
    false,
  );
});
it.each([
  [40, 30, 1500],
  [40.01, 30, 2000],
  [30, 60, 2000],
  [30, 60.01, 3000],
])("validates %s × %s on both axes", (w, h, c) => {
  expect(shippingCents(w, h)).toBe(c);
  expect(shippingCents(h, w)).toBe(c);
  const input = {
    widthCm: w,
    heightCm: h,
    shippingAud: 1200,
    shippingOverride: false,
  };
  expect(paintingTerms(input)).toMatchObject({
    shipping_cents: c,
    framed: false,
    signed: true,
    certificate: false,
  });
  expect(
    paintingTerms({ ...input, shippingOverride: true }).shipping_cents,
  ).toBe(1200);
});
it("does not apply domestic rates to an international shipment", () => {
  const cart = {
    firstName: "Test",
    lastName: "Buyer",
    email: "buyer@example.test",
    phone: "0411111111",
    paintingIds: ["ae000000-0000-4000-8000-000000000001"],
    address: "1 Test",
    suburb: "Test",
    state: "Test",
    postcode: "1000",
    country: "New Zealand",
    notes: "",
    delivery: "shipping",
  };
  expect(checkoutSchema.safeParse(cart).success).toBe(false);
  expect(
    checkoutSchema.safeParse({ ...cart, country: "Australia" }).success,
  ).toBe(true);
  expect(
    checkoutSchema.safeParse({ ...cart, delivery: "collection" }).success,
  ).toBe(true);
});
