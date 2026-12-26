import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { NewPatient } from "@/components/patients/new-patient";
import HelpHint from "@/components/shared/HelpHint";
import { FormSkeleton } from "@/components/patients/skeletons";
import { SetupRequired } from "@/components/patients/states";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Nuevo paciente",
  robots: { index: false, follow: false },
};

export default function NuevoPacientePage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequired />;
  }

  return (
    <div className="max-w-2xl">
      <Link href="/pacientes" className="text-sm text-stone-500 hover:text-stone-950">
        ← Pacientes
      </Link>
      <div className="mt-4 flex items-center gap-1.5">
        <h1 className="text-2xl font-medium tracking-tight text-stone-950">Nuevo paciente</h1>
        <HelpHint text="El tutor y la mascota se guardan en Supabase." />
      </div>
      <div className="mt-6">
        <Suspense fallback={<FormSkeleton />}>
          <NewPatient />
        </Suspense>
      </div>
    </div>
  );
}
