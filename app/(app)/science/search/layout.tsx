import type { ReactNode } from "react";

export const metadata = {
  title: "Literature Search",
  description: "Search Europe PMC and Crossref ranked by evidence tier.",
};

export default function ScienceSearchLayout({ children }: { children: ReactNode }) {
  return children;
}
