import type { Metadata } from "next";
import { Suspense } from "react";

import RestablecerPasswordForm from "@/components/auth/RestablecerPasswordForm";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Nueva contraseña",
  robots: NOINDEX_ROBOTS,
};

export default function RestablecerPage() {
  return (
    <main className="min-h-screen bg-[#f8fafc]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
            Cargando…
          </div>
        }
      >
        <RestablecerPasswordForm />
      </Suspense>
    </main>
  );
}
