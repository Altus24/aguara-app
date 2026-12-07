import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Identificador mascota",
  robots: NOINDEX_ROBOTS,
};

export default function MascotaLayout({ children }: { children: ReactNode }) {
  return children;
}
