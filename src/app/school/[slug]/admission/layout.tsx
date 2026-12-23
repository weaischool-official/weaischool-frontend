import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admission form", robots: { index: false } };

export default function AdmissionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
