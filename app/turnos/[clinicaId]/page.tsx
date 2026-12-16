import type { Metadata } from "next";
import { Suspense } from "react";

import TurneroPublicoPage from "@/components/turnos/TurneroPublicoPage";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Turnos online",
  robots: NOINDEX_ROBOTS,
};

export default async function TurneroClinicaPage({
  params,
}: {
  params: Promise<{ clinicaId: string }>;
}) {
  const { clinicaId } = await params;

  return (
    <main className="min-h-screen bg-[#f8fafc]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-slate-500">
            Cargando turnero…
          </div>
        }
      >
        <TurneroPublicoPage clinicaId={clinicaId} />
      </Suspense>
    </main>
  );
}
