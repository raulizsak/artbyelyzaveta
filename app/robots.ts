import { publicStorefront } from "@/lib/storefront";
import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  const enabled = publicStorefront();
  return {
    rules: enabled
      ? {
          userAgent: "*",
          allow: "/",
          disallow: [
            "/account",
            "/admin",
            "/api/",
            "/checkout",
            "/cart",
            "/order-confirmation",
            "/order-access",
            "/login",
            "/signup",
            "/forgot-password",
            "/reset-password",
            "/preview",
            "/auth/",
          ],
        }
      : { userAgent: "*", disallow: "/" },
    sitemap: enabled
      ? `${process.env.NEXT_PUBLIC_SITE_URL ?? "https://artbyelyzaveta.shop"}/sitemap.xml`
      : undefined,
  };
}
