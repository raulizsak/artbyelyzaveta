import { publicStorefront } from "@/lib/storefront";
import { redirect } from "next/navigation";
import StoreHome from "@/components/store-home";
export const metadata = {
  title: "Original oil paintings from Melbourne",
  alternates: { canonical: "/home" },
};
export default function HomePage() {
  if (publicStorefront()) redirect("/");
  return <StoreHome />;
}
