import type { Metadata } from "next";
import { Suspense } from "react";

import UnifiedLogin from "@/components/auth/UnifiedLogin";

export const metadata: Metadata = {
  title: "Iniciar sesión",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#f8fafc]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
            Cargando…
          </div>
        }
      >
        <UnifiedLogin />
      </Suspense>
    </main>
  );
}
