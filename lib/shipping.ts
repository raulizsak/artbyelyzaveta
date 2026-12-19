/** AUD cents per original. Incomplete drafts cannot be published. */
export function shippingCents(width: number | null, height: number | null) {
  if (!width || !height) return 0;
  const longest = Math.max(width, height);
  return longest <= 40 ? 1500 : longest <= 60 ? 2000 : 3000;
}
export function paintingTerms(input: {
  widthCm: number | null;
  heightCm: number | null;
  shippingOverride: boolean;
  shippingAud: number;
}) {
  return {
    shipping_cents: input.shippingOverride
      ? input.shippingAud
      : shippingCents(input.widthCm, input.heightCm),
    shipping_override: input.shippingOverride,
    framed: false,
    frame_description: null,
    signed: true,
    certificate: false,
  };
}
