"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import {
  clearOAuthIntent,
  getAuthSession,
  mfaPendiente,
  readOAuthIntent,
  safeInternalPath,
  sessionEmail,
  vincularClinicaAuth,
  vincularTutorAuth,
} from "@/lib/chapitas/authAguara";
import { supabase } from "@/lib/chapitas/supabaseClient";

export default function AuthCallbackClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        const code = searchParams.get("code");
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError && !/already|verifier/i.test(exchangeError.message || "")) {
            throw exchangeError;
          }
        } else {
          await supabase.auth.getSession();
        }

        const session = await getAuthSession();
        if (!session?.user) {
          throw new Error("No se pudo completar el ingreso. Probá de nuevo.");
        }

        const intent = readOAuthIntent();
        const rol =
          String(searchParams.get("rol") || intent.rol || session.user.user_metadata?.aguara_rol || "")
            .toLowerCase() === "clinica"
            ? "clinica"
            : "tutor";
        const next = safeInternalPath(
          searchParams.get("next") || intent.from,
          rol === "clinica" ? "/clinica" : "/tutor",
        );

        if (await mfaPendiente()) {
          router.replace(`/login?rol=${rol}&mfa=1&from=${encodeURIComponent(next)}`);
          return;
        }

        if (rol === "clinica") {
          const linked = await vincularClinicaAuth();
          clearOAuthIntent();
          if (linked?.id) {
            router.replace(next.startsWith("/clinica") ? next : "/clinica");
            return;
          }
          router.replace(`/registro?rol=clinica&google=1`);
          return;
        }

        const linked = await vincularTutorAuth();
        clearOAuthIntent();
        if (linked?.id) {
          router.replace(next.startsWith("/tutor") ? next : "/tutor");
          return;
        }
        const email = sessionEmail(session);
        router.replace(
          `/registro?rol=tutor&google=1${email ? `&email=${encodeURIComponent(email)}` : ""}`,
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo completar el ingreso.");
        }
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  if (error) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm text-red-700">{error}</p>
        <a href="/login" className="mt-4 inline-block text-sm text-[#f37021] underline">
          Volver al ingreso
        </a>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
      Completando el ingreso…
    </section>
  );
}
