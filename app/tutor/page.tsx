import type { Metadata } from "next";
import { Suspense } from "react";

import TutorPanelV3 from "@/components/tutor/v3/TutorPanelV3";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: NOINDEX_ROBOTS,
};

export default function TutorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center px-4 text-sm text-slate-500">
          Cargando…
        </div>
      }
    >
      <TutorPanelV3 />
    </Suspense>
  );
}
