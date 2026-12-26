"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  DIAS_PERIODO_PAGO_DEFAULT,
  etiquetaModoAcceso,
  resolveClinicaAcceso,
} from "@/lib/chapitas/clinicaAcceso";
import {
  actualizarAccesoClinica,
  listarPagosClinicasAdmin,
  registrarPagoClinica,
} from "@/lib/chapitas/clinicaPagos";
import { listarClinicasAdminOpciones } from "@/lib/chapitas/clinicas";
import HelpHint from "@/components/shared/HelpHint";
import { confirmGuardar } from "@/lib/confirmAction";
import { formatDate, formatDateTime } from "@/lib/dateFormat";

const emptyForm = {
  clinica_id: "",
  monto: "",
  moneda: "ARS",
  periodo_dias: String(DIAS_PERIODO_PAGO_DEFAULT),
  pagado_en: "",
  nota: "",
};

export default function AdminClinicaPagosSection({ onClinicaUpdated }) {
  const [pagos, setPagos] = useState([]);
  const [clinicas, setClinicas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [accesoForm, setAccesoForm] = useState({
    clinica_id: "",
    dias: String(DIAS_PERIODO_PAGO_DEFAULT),
    acceso_hasta: "",
    ilimitado: false,
  });

  const clinicasOpts = useMemo(
    () =>
      [...(clinicas || [])].sort((a, b) =>
        String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"),
      ),
    [clinicas],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [rows, clinicasRows] = await Promise.all([
        listarPagosClinicasAdmin({ limit: 150 }),
        listarClinicasAdminOpciones(),
      ]);
      setPagos(rows);
      setClinicas(clinicasRows);
    } catch (err) {
      setPagos([]);
      setError(err instanceof Error ? err.message : "No se pudieron cargar los pagos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleRegistrarPago(event) {
    event.preventDefault();
    if (!form.clinica_id) {
      setError("Elegí una clínica.");
      return;
    }
    if (!(await confirmGuardar("el pago de la clínica"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await registrarPagoClinica(form.clinica_id, {
        monto: form.monto,
        moneda: form.moneda,
        periodo_dias: Number(form.periodo_dias) || DIAS_PERIODO_PAGO_DEFAULT,
        pagado_en: form.pagado_en || undefined,
        nota: form.nota,
      });
      if (result.clinica?.id) {
        setClinicas((prev) =>
          prev.map((c) => (c.id === result.clinica.id ? { ...c, ...result.clinica } : c)),
        );
      }
      onClinicaUpdated?.(result.clinica);
      setForm(emptyForm);
      setMessage(
        `Pago registrado. Acceso hasta ${
          result.clinica?.acceso_hasta
            ? formatDateTime(result.clinica.acceso_hasta)
            : "—"
        }.`,
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  }

  async function handleActualizarAcceso(event) {
    event.preventDefault();
    if (!accesoForm.clinica_id) {
      setError("Elegí una clínica para ajustar el acceso.");
      return;
    }
    if (!(await confirmGuardar("el permiso de acceso de la clínica"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const updated = await actualizarAccesoClinica(accesoForm.clinica_id, {
        ilimitado: accesoForm.ilimitado,
        dias: accesoForm.ilimitado || accesoForm.acceso_hasta ? undefined : Number(accesoForm.dias),
        acceso_hasta: accesoForm.ilimitado
          ? null
          : accesoForm.acceso_hasta || undefined,
      });
      if (updated?.id) {
        setClinicas((prev) =>
          prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
        );
      }
      onClinicaUpdated?.(updated);
      setMessage(
        accesoForm.ilimitado
          ? `Acceso ilimitado para “${updated.nombre}”.`
          : `Acceso actualizado para “${updated.nombre}”.`,
      );
      setAccesoForm({
        clinica_id: "",
        dias: String(DIAS_PERIODO_PAGO_DEFAULT),
        acceso_hasta: "",
        ilimitado: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el acceso.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mb-10 space-y-6">
      <div className="flex items-center gap-1.5">
        <h2 className="text-xl font-semibold text-blue-700">Pagos y acceso de clínicas</h2>
        <HelpHint text="Registrá pagos para renovar el acceso completo. Si vence, la clínica queda en solo lectura (puede ver datos, no crear ni gestionar)." />
      </div>

      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {error}
        </p>
      ) : null}

      <form
        onSubmit={handleRegistrarPago}
        className="grid gap-3 rounded-xl border border-blue-100 bg-white p-4 sm:grid-cols-2"
      >
        <h3 className="sm:col-span-2 text-sm font-semibold text-blue-900">Registrar pago</h3>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-gray-700">Clínica</span>
          <OptionCombobox
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            value={form.clinica_id}
            onChange={(e) => setForm((f) => ({ ...f, clinica_id: e.target.value }))}
            required
          >
            <option value="">Elegí…</option>
            {clinicasOpts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.email})
              </option>
            ))}
          </OptionCombobox>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">Monto</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            inputMode="decimal"
            value={form.monto}
            onChange={(e) => setForm((f) => ({ ...f, monto: e.target.value }))}
            placeholder="Opcional"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">Moneda</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            value={form.moneda}
            onChange={(e) => setForm((f) => ({ ...f, moneda: e.target.value }))}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">Período (días)</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            type="number"
            min={1}
            value={form.periodo_dias}
            onChange={(e) => setForm((f) => ({ ...f, periodo_dias: e.target.value }))}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">Fecha de pago</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            type="date"
            value={form.pagado_en}
            onChange={(e) => setForm((f) => ({ ...f, pagado_en: e.target.value }))}
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-gray-700">Nota</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            value={form.nota}
            onChange={(e) => setForm((f) => ({ ...f, nota: e.target.value }))}
            placeholder="Transferencia, factura, etc."
          />
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Registrar pago y extender acceso"}
          </button>
        </div>
      </form>

      <form
        onSubmit={handleActualizarAcceso}
        className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
      >
        <h3 className="sm:col-span-2 text-sm font-semibold text-slate-900">
          Ajustar permiso de acceso (sin pago)
        </h3>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block font-medium text-gray-700">Clínica</span>
          <OptionCombobox
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            value={accesoForm.clinica_id}
            onChange={(e) => setAccesoForm((f) => ({ ...f, clinica_id: e.target.value }))}
            required
          >
            <option value="">Elegí…</option>
            {clinicasOpts.map((c) => {
              const acc = resolveClinicaAcceso(c);
              return (
                <option key={c.id} value={c.id}>
                  {c.nombre} — {etiquetaModoAcceso(acc.modo)}
                  {c.acceso_hasta ? ` · hasta ${formatDate(c.acceso_hasta)}` : ""}
                </option>
              );
            })}
          </OptionCombobox>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">Extender (días)</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            type="number"
            min={1}
            disabled={accesoForm.ilimitado || Boolean(accesoForm.acceso_hasta)}
            value={accesoForm.dias}
            onChange={(e) => setAccesoForm((f) => ({ ...f, dias: e.target.value }))}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-gray-700">O fijar fecha fin</span>
          <input
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            type="date"
            disabled={accesoForm.ilimitado}
            value={accesoForm.acceso_hasta}
            onChange={(e) =>
              setAccesoForm((f) => ({ ...f, acceso_hasta: e.target.value, ilimitado: false }))
            }
          />
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={accesoForm.ilimitado}
            onChange={(e) =>
              setAccesoForm((f) => ({
                ...f,
                ilimitado: e.target.checked,
                acceso_hasta: e.target.checked ? "" : f.acceso_hasta,
              }))
            }
          />
          Acceso ilimitado (sin vencimiento)
        </label>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Aplicar permiso"}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-blue-100 bg-white p-4">
        <h3 className="text-sm font-semibold text-blue-900">Pagos recientes</h3>
        {loading ? (
          <p className="mt-3 text-sm text-gray-500">Cargando…</p>
        ) : pagos.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">Sin pagos todavía.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-2 py-2">Clínica</th>
                  <th className="px-2 py-2">Fecha</th>
                  <th className="px-2 py-2">Monto</th>
                  <th className="px-2 py-2">Días</th>
                  <th className="px-2 py-2">Hasta</th>
                  <th className="px-2 py-2">Nota</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((p) => (
                  <tr key={p.id} className="border-b border-gray-50">
                    <td className="px-2 py-2">
                      {p.clinica?.nombre || p.clinica_id}
                      <div className="text-xs text-gray-500">{p.clinica?.email}</div>
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {p.pagado_en ? formatDate(p.pagado_en) : "—"}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {p.monto != null
                        ? `${Number(p.monto).toLocaleString("es-AR")} ${p.moneda || ""}`
                        : "—"}
                    </td>
                    <td className="px-2 py-2">{p.periodo_dias}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {p.acceso_hasta ? formatDate(p.acceso_hasta) : "—"}
                    </td>
                    <td className="px-2 py-2 text-gray-600">{p.nota || "—"}</td>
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
