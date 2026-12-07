import type { Metadata } from "next";
import { Suspense } from "react";

import ClinicaPanelV3 from "@/components/clinica/v3/ClinicaPanelV3";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Panel clínica",
  robots: NOINDEX_ROBOTS,
};

export default function ClinicaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center px-4 text-sm text-stone-400">
          Cargando…
        </div>
      }
    >
      <ClinicaPanelV3 />
    </Suspense>
  );
}
