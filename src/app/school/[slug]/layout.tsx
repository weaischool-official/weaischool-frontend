import type { Metadata } from "next";
import { Suspense } from "react";
import { API_BASE_URL } from "@/lib/api";

// Every page here is the same for all visitors (data loads in the browser), so a page is made once,
// on its first visit, and then served from the nearest edge instead of being rendered on each click.
export const generateStaticParams = () => [];

// The browser tab shows the school, not WeAI. The logo comes from the server, so a changed logo needs no new build.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const name = decodeURIComponent(slug).replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { title: `${name} | School Panel`, description: "School management panel", icons: `${API_BASE_URL}/files/icons/${slug}` };
}

// Suspense: pages that read the address (?class=...) could not be made ahead without it.
export default function SchoolLayout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
