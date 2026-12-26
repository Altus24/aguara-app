"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import {
  clearOAuthIntent,
  esperarSesionAuth,
  estadoAuthClinica,
  estadoAuthTutor,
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
      const code = searchParams.get("code");
      try {
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError && !/already|verifier/i.test(exchangeError.message || "")) {
            throw exchangeError;
          }
        } else {
          await supabase.auth.getSession();
        }

        const session = code ? await esperarSesionAuth() : await getAuthSession();
        const intent = readOAuthIntent();
        const rol =
          String(searchParams.get("rol") || intent.rol || session?.user?.user_metadata?.aguara_rol || "")
            .toLowerCase() === "clinica"
            ? "clinica"
            : "tutor";

        if (!session?.user) {
          const hash = new URLSearchParams(window.location.hash.slice(1));
          if (searchParams.get("error_code") || hash.get("error_code")) {
            throw new Error(
              "El enlace venció o ya fue usado. Probá ingresar directamente con tu contraseña nueva.",
            );
          }
          // Los enlaces de email traen ?rol= (Google vuelve sin él). Con ?code= el email ya quedó
          // confirmado, pero la sesión solo se abre en el navegador donde se pidió la contraseña.
          if (code && searchParams.get("rol")) {
            if (!cancelled) router.replace(`/login?rol=${rol}&confirmado=1`);
            return;
          }
          throw new Error("No se pudo completar el ingreso. Probá de nuevo.");
        }
        const next = safeInternalPath(
          searchParams.get("next") || intent.from,
          rol === "clinica" ? "/clinica" : "/tutor",
        );

        if (await mfaPendiente()) {
          router.replace(`/login?rol=${rol}&mfa=1&from=${encodeURIComponent(next)}`);
          return;
        }

        const email = sessionEmail(session);

        if (rol === "clinica") {
          const linked = await vincularClinicaAuth();
          clearOAuthIntent();
          if (linked?.id) {
            router.replace(next.startsWith("/clinica") ? next : "/clinica");
            return;
          }
          // El alta ya cargó la ficha: no pedir de nuevo los datos ni otra contraseña.
          const estado = email ? await estadoAuthClinica(email) : { existe: false };
          if (estado?.existe) {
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
        const estadoTutor = email ? await estadoAuthTutor(email) : { existe: false };
        if (estadoTutor?.existe) {
          router.replace(next.startsWith("/tutor") ? next : "/tutor");
          return;
        }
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
