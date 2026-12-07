import type { Metadata } from "next";
import { Suspense } from "react";

import UnifiedRegistro from "@/components/auth/UnifiedRegistro";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Crear cuenta",
  robots: NOINDEX_ROBOTS,
};

export default function RegistroPage() {
  return (
    <main className="min-h-screen bg-[#f8fafc]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
            Cargando…
          </div>
        }
      >
        <UnifiedRegistro />
      </Suspense>
    </main>
  );
}
