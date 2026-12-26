"use client";

import { useEffect, useState } from "react";

import { useClinicAccess } from "@/context/ClinicAccessContext";
import {
  DIAS_PRUEBA_AL_APROBAR,
  etiquetaModoAcceso,
} from "@/lib/chapitas/clinicaAcceso";
import { listarPagosClinica } from "@/lib/chapitas/clinicaPagos";
import HelpHint from "@/components/shared/HelpHint";
import { formatDate, formatDateTime } from "@/lib/dateFormat";

export default function ConfigPagosPanel({ clinica }) {
  const acceso = useClinicAccess();
  const [pagos, setPagos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const rows = await listarPagosClinica(clinica.id);
        if (!cancelled) setPagos(rows);
      } catch (err) {
        if (!cancelled) {
          setPagos([]);
          setError(err instanceof Error ? err.message : "No se pudieron cargar los pagos.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clinica.id]);

  const hastaLabel = acceso.accesoHasta
    ? formatDateTime(acceso.accesoHasta)
    : acceso.modo === "completo"
      ? "Sin vencimiento"
      : "—";

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-slate-900">Estado de acceso</h3>
          <HelpHint
            text={`Al aprobarse el alta, la clínica tiene ${DIAS_PRUEBA_AL_APROBAR} días de uso completo gratis. Después hace falta registrar el pago en Aguará para renovar.`}
          />
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-xs font-medium text-slate-500">Modo</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">
              {etiquetaModoAcceso(acceso.modo)}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-xs font-medium text-slate-500">Acceso completo hasta</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">{hastaLabel}</dd>
          </div>
          {acceso.diasRestantes != null && acceso.modo === "completo" ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">Días restantes</dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                {acceso.diasRestantes}
              </dd>
            </div>
          ) : null}
        </dl>
        {acceso.modo === "lectura" ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Tu período venció. Podés <strong>ver</strong> los datos ya cargados, pero no crear ni
            gestionar. Contactá a Aguará para renovar el acceso.
          </p>
        ) : null}
        {acceso.modo === "config" ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Todavía falta la aprobación de Aguará. Cuando te den el alta arranca el mes de prueba.
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-slate-900">Historial de pagos</h3>
        {loading ? (
          <p className="mt-3 text-sm text-slate-500">Cargando…</p>
        ) : error ? (
          <p className="mt-3 text-sm text-amber-800">{error}</p>
        ) : pagos.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Todavía no hay pagos registrados.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-2 py-2 font-medium">Fecha</th>
                  <th className="px-2 py-2 font-medium">Monto</th>
                  <th className="px-2 py-2 font-medium">Período</th>
                  <th className="px-2 py-2 font-medium">Acceso hasta</th>
                  <th className="px-2 py-2 font-medium">Nota</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50">
                    <td className="px-2 py-2 whitespace-nowrap">
                      {p.pagado_en ? formatDate(p.pagado_en) : "—"}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {p.monto != null
                        ? `${Number(p.monto).toLocaleString("es-AR")} ${p.moneda || "ARS"}`
                        : "—"}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">{p.periodo_dias || 30} días</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {p.acceso_hasta ? formatDate(p.acceso_hasta) : "—"}
                    </td>
                    <td className="px-2 py-2 text-slate-600">{p.nota || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
