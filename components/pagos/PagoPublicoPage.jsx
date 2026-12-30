"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Logo } from "@/components/logo";
import { formatDate, formatTime } from "@/lib/dateFormat";
import { money, obtenerPagoPublico } from "@/lib/chapitas/clinicaOps";
import {
  esTokenPagoPublico,
  etiquetaEstadoPago,
  etiquetaMetodoPago,
  pagoEstaSaldado,
} from "@/lib/chapitas/pagoClinica";

export default function PagoPublicoPage({ token }) {
  const [pago, setPago] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      if (!esTokenPagoPublico(token)) {
        setPago(null);
        setError("El link del pago no es válido.");
        setLoading(false);
        return;
      }
      try {
        const row = await obtenerPagoPublico(token);
        if (cancelled) return;
        if (!row) {
          setPago(null);
          setError("No encontramos este pago.");
        } else {
          setPago(row);
        }
      } catch (err) {
        if (!cancelled) {
          setPago(null);
          setError(err instanceof Error ? err.message : "No se pudo cargar el pago.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const saldado = pagoEstaSaldado(pago);

  return (
    <main className="min-h-screen bg-[#f8fafc] px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link href="/" className="inline-flex">
          <Logo />
        </Link>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {loading ? (
            <p className="text-center text-sm text-slate-500">Cargando pago…</p>
          ) : error ? (
            <>
              <h1 className="text-xl font-semibold text-slate-900">Pago no disponible</h1>
              <p className="mt-2 text-sm leading-6 text-slate-600">{error}</p>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3">
                {pago.clinica_logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pago.clinica_logo}
                    alt=""
                    className="h-12 w-12 rounded-xl object-cover ring-1 ring-slate-200"
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {saldado ? "Recibo" : "Cobro pendiente"}
                  </p>
                  <h1 className="truncate text-xl font-semibold text-slate-900">
                    {pago.clinica_nombre || "Clínica"}
                  </h1>
                </div>
              </div>

              <p className="mt-6 text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                {money(pago.monto)}
              </p>
              <p
                className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  saldado ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"
                }`}
              >
                {etiquetaEstadoPago(pago.estado)}
              </p>

              <dl className="mt-6 space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Cliente</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {pago.cliente_nombre || "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Concepto</dt>
                  <dd className="text-right text-slate-800">{pago.concepto || "—"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Método</dt>
                  <dd className="text-right text-slate-800">{etiquetaMetodoPago(pago.metodo)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Fecha</dt>
                  <dd className="text-right tabular-nums text-slate-800">
                    {formatDate(pago.fecha)}
                    {pago.creado_en ? ` · ${formatTime(pago.creado_en)}` : ""}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
