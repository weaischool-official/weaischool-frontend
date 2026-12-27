import { Suspense } from "react";

// Every page here is the same for all visitors (data loads in the browser), so a page is made once,
// on its first visit, and then served from the nearest edge instead of being rendered on each click.
export const generateStaticParams = () => [];

// Suspense: pages that read the address (?class=...) could not be made ahead without it.
export default function SchoolLayout({ children }: { children: React.ReactNode }) {
  return <Suspense>{children}</Suspense>;
}
