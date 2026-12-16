"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Logo } from "@/components/logo";
import TurneroPublicoClinica from "@/components/turnos/TurneroPublicoClinica";
import { obtenerClinicaTurneroPublico } from "@/lib/chapitas/turneroPublico";

function TurneroNoDisponible({ mensaje }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16 text-center">
      <Link href="/" className="inline-flex justify-center">
        <Logo />
      </Link>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight text-aguara-ink">
        Turnero no disponible
      </h1>
      <p className="mt-2 text-sm leading-6 text-stone-600">{mensaje}</p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-aguara-orange px-4 text-sm font-medium text-white hover:bg-aguara-orange-deep"
      >
        Ir al inicio
      </Link>
    </div>
  );
}

export default function TurneroPublicoPage({ clinicaId }) {
  const [clinica, setClinica] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const row = await obtenerClinicaTurneroPublico(clinicaId);
        if (cancelled) return;
        setClinica(row);
        if (!row) {
          setError(
            "Esta clínica no existe o no tiene turnos online habilitados.",
          );
        }
      } catch (err) {
        if (!cancelled) {
          setClinica(null);
          setError(
            err instanceof Error
              ? err.message
              : "No pudimos cargar esta clínica. Probá de nuevo más tarde.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [clinicaId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-slate-500">
        Cargando turnero…
      </div>
    );
  }

  if (!clinica) {
    return <TurneroNoDisponible mensaje={error || "Turnero no disponible."} />;
  }

  return <TurneroPublicoClinica clinica={clinica} />;
}
