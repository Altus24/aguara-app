import type { Metadata } from "next";
import { Suspense } from "react";

import TutorMascotaPerfil from "@/components/tutor/TutorMascotaPerfil";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Mi mascota",
  robots: NOINDEX_ROBOTS,
};

export const instant = false;

export default function TutorMascotaPage() {
  return (
    <main className="clinica-v3 tutor-v3 min-h-screen bg-[#f8fafc] text-slate-900">
      <Suspense
        fallback={
          <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-stone-500">
            Cargando…
          </div>
        }
      >
        <TutorMascotaPerfil />
      </Suspense>
    </main>
  );
}
