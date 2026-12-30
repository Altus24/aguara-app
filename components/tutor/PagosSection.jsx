"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { PanelBadge, PanelEmpty, PanelPageHeader } from "@/components/panel/ui";
import { formatDate, formatTime } from "@/components/tutor/ui";
import { money } from "@/lib/chapitas/clinicaOps";
import {
  etiquetaEstadoPago,
  etiquetaMetodoPago,
  pagoEstaSaldado,
  urlPagoPublico,
} from "@/lib/chapitas/pagoClinica";
import { listarPagosTutor } from "@/lib/chapitas/tutorPortal";

function horaPago(pago) {
  return pago?.creado_en ? formatTime(pago.creado_en) : "";
}

export default function PagosSection({ tutor, isActive = true }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pagos, setPagos] = useState([]);

  const load = useCallback(async () => {
    if (!tutor?.id) return;
    setLoading(true);
    setError("");
    try {
      const rows = await listarPagosTutor(tutor.id, tutor.email);
      setPagos(rows || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los pagos.");
    } finally {
      setLoading(false);
    }
  }, [tutor?.id, tutor?.email]);

  useEffect(() => {
    if (!isActive) return undefined;
    void load();
    return undefined;
  }, [isActive, load]);

  const pendientes = pagos.filter((p) => !pagoEstaSaldado(p)).length;

  return (
    <div className="space-y-5">
      <PanelPageHeader
        title="Pagos"
        subtitle="Cobros de las clínicas donde atendés a tus mascotas"
      />

      {error ? (
        <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-slate-500">Cargando pagos…</p>
      ) : pagos.length === 0 ? (
        <PanelEmpty message="Todavía no hay pagos registrados a tu nombre." />
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
            <p className="text-sm text-slate-600">
              {pagos.length} pago{pagos.length === 1 ? "" : "s"}
              {pendientes ? ` · ${pendientes} pendiente${pendientes === 1 ? "" : "s"}` : ""}
            </p>
          </header>
          <ul className="divide-y divide-slate-100">
            {pagos.map((pago) => {
              const saldado = pagoEstaSaldado(pago);
              const href = urlPagoPublico(pago.token_publico);
              return (
                <li key={pago.id} className="px-4 py-3 sm:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {pago.clinicas?.nombre || "Clínica"}
                      </p>
                      <p className="mt-0.5 truncate text-sm text-slate-600">
                        {pago.concepto || "Consulta"} · {etiquetaMetodoPago(pago.metodo)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(pago.fecha)}
                        {horaPago(pago) ? ` · ${horaPago(pago)}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold tabular-nums text-slate-900">{money(pago.monto)}</p>
                      <div className="mt-1 flex justify-end">
                        <PanelBadge tone={saldado ? "green" : "yellow"}>
                          {etiquetaEstadoPago(pago.estado)}
                        </PanelBadge>
                      </div>
                    </div>
                  </div>
                  {href ? (
                    <Link
                      href={href}
                      className="mt-2 inline-flex text-xs font-medium text-[#f37021] hover:text-[#d85a12]"
                    >
                      Ver detalle
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
