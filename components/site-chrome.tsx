"use client";

import { usePathname } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export function SiteChrome({
  children,
  publicHome,
}: {
  children: React.ReactNode;
  publicHome: boolean;
}) {
  const pathname = usePathname();
  if (
    (pathname === "/" && !publicHome) ||
    pathname === "/preview" ||
    pathname.startsWith("/admin")
  )
    return children;
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteHeader homeHref={publicHome ? "/" : "/home"} />
      {children}
      <SiteFooter homeHref={publicHome ? "/" : "/home"} />
    </>
  );
}
