import type { Metadata } from "next";
import { Suspense } from "react";

import ClinicaPanelV2 from "@/components/clinica/v2/ClinicaPanelV2";

export const metadata: Metadata = {
  title: "Panel clínica v2",
};

export default function ClinicaV2Page() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center px-4 text-sm text-stone-500">
          Cargando panel v2…
        </div>
      }
    >
      <ClinicaPanelV2 />
    </Suspense>
  );
}
