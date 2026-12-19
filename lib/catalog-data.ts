import "server-only";

import { unstable_noStore as noStore } from "next/cache";
import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { LOCAL_CATALOGUE_FIXTURE } from "@/lib/catalog-fixture";
import type {
  MediaKind,
  MediaVariant,
  Painting,
  PaintingMedia,
  PaintingStatus,
} from "@/lib/catalog";
import { createAdminClient } from "@/lib/supabase/admin";
import { publicStorefront } from "@/lib/storefront";

type PaintingRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  story: string;
  price_cents: number;
  shipping_cents: number;
  currency: string;
  width_cm: number | string | null;
  height_cm: number | string | null;
  depth_cm: number | string | null;
  medium: string | null;
  surface: string | null;
  category: string | null;
  orientation: Painting["orientation"];
  framed: boolean;
  frame_description: string | null;
  signed: boolean;
  ready_to_hang: boolean;
  certificate: boolean;
  status: PaintingStatus;
  featured: boolean;
  year: number | null;
  seo_title: string | null;
  seo_description: string | null;
  created_at: string;
  painting_media: MediaRow[] | null;
};

type MediaRow = {
  id: string;
  kind: MediaKind;
  storage_path: string;
  variant: MediaVariant;
  width: number;
  height: number;
  alt_text: string;
  position: number;
};

const toNumber = (value: number | string | null) =>
  value === null ? null : Number(value);

const publicStorageUrl = (path: string) => {
  if (path.startsWith("/")) return path;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  return base
    ? `${base}/storage/v1/object/public/artwork-public/${path}`
    : path;
};

const groupMedia = (rows: MediaRow[] | null): PaintingMedia[] => {
  const grouped = new Map<string, MediaRow[]>();
  for (const row of rows ?? []) {
    if (row.variant === "original") continue;
    const key = `${row.kind}:${row.position}`;
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }

  return [...grouped.values()]
    .sort((a, b) => a[0].position - b[0].position)
    .map((variants) => {
      const byVariant = new Map(variants.map((row) => [row.variant, row]));
      const main =
        byVariant.get("main") ??
        byVariant.get("card") ??
        byVariant.get("large") ??
        byVariant.get("thumbnail") ??
        variants[0];
      const thumbnail = byVariant.get("thumbnail") ?? main;
      const large = byVariant.get("large") ?? main;
      return {
        id: main.id,
        src: publicStorageUrl(main.storage_path),
        thumbnailSrc: publicStorageUrl(thumbnail.storage_path),
        thumbnailWidth: thumbnail.width,
        cardSrc: publicStorageUrl((byVariant.get("card") ?? main).storage_path),
        cardWidth: (byVariant.get("card") ?? main).width,
        largeSrc: publicStorageUrl(large.storage_path),
        alt: main.alt_text,
        width: main.width,
        height: main.height,
        kind: main.kind,
        position: main.position,
      };
    });
};

const mapPainting = (row: PaintingRow): Painting => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  description: row.description,
  story: row.story,
  priceCents: row.price_cents,
  shippingCents: row.shipping_cents,
  currency: row.currency,
  widthCm: toNumber(row.width_cm),
  heightCm: toNumber(row.height_cm),
  depthCm: toNumber(row.depth_cm),
  medium: row.medium,
  surface: row.surface,
  category: row.category,
  orientation: row.orientation,
  framed: row.framed,
  frameDescription: row.frame_description,
  signed: row.signed,
  readyToHang: row.ready_to_hang,
  certificate: row.certificate,
  status: row.status,
  featured: row.featured,
  year: row.year,
  media: groupMedia(row.painting_media),
  seoTitle: row.seo_title,
  seoDescription: row.seo_description,
  createdAt: row.created_at,
});

async function loadPaintings(slug?: string): Promise<Painting[]> {
  noStore();
  if (!isSupabaseConfigured()) {
    if (
      process.env.ALLOW_LOCAL_CATALOGUE_FIXTURE === "true" &&
      process.env.NODE_ENV !== "production"
    )
      return slug
        ? LOCAL_CATALOGUE_FIXTURE.filter((painting) => painting.slug === slug)
        : LOCAL_CATALOGUE_FIXTURE;
    throw new Error("The collection is temporarily unavailable.");
  }
  const supabase = createAdminClient();
  let query = supabase
    .from("paintings")
    .select(
      `
      id, slug, title, description, story, price_cents, shipping_cents, currency,
      width_cm, height_cm, depth_cm, medium, surface, category, orientation,
      framed, frame_description, signed, ready_to_hang, certificate,
      status, featured, year, seo_title, seo_description, created_at,
      painting_media (
        id, kind, storage_path, variant, width, height, alt_text, position
      )
    `,
    )
    .in("status", ["available", "reserved", "sold"])
    .not("published_at", "is", null)
    .order("featured", { ascending: false })
    .order("created_at", { ascending: false });
  if (publicStorefront()) query = query.eq("marketplace_hold", false);
  if (slug) query = query.eq("slug", slug);
  const { data, error } = await query.abortSignal(AbortSignal.timeout(20_000));

  if (error) throw new Error(`Unable to load paintings: ${error.message}`);
  return (data as PaintingRow[]).map(mapPainting).filter((item) => {
    if (!item.media.length) return false;
    if (
      !item.slug.startsWith("private-review-") &&
      item.category !== "Pre-launch verification"
    )
      return true;
    // Fixtures are never part of the collection or sitemap. Only the allowlisted
    // detail URLs can open, and only in the password-protected test deployment.
    return Boolean(
      !publicStorefront() &&
        slug &&
        process.env.PREVIEW_GATE_ENABLED === "true" &&
        process.env.PAYMENT_MODE === "test" &&
        process.env.ENABLE_TEST_CHECKOUT === "true" &&
        process.env.PRELAUNCH_TEST_PAINTING_IDS?.split(",").some(
          (id) => id.trim() === item.id,
        ),
    );
  });
}

export const getPaintings = cache(() => loadPaintings());

export const getPaintingBySlug = cache(async (slug: string) => {
  const paintings = await loadPaintings(slug);
  return paintings.find((painting) => painting.slug === slug) ?? null;
});
