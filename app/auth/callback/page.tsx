import type { Metadata } from "next";
import { Suspense } from "react";

import AuthCallbackClient from "@/components/auth/AuthCallbackClient";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Ingresando",
  robots: NOINDEX_ROBOTS,
};

export default function AuthCallbackPage() {
  return (
    <main className="min-h-screen bg-[#f8fafc]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
            Completando el ingreso…
          </div>
        }
      >
        <AuthCallbackClient />
      </Suspense>
    </main>
  );
}
