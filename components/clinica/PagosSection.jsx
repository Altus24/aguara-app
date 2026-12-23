"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useState } from "react";

import { formatDate } from "@/components/clinica/ui";
import { IconCard, IconPlus } from "@/components/panel/icons";
import {
  PanelKpiCard,
  PanelModal,
  PanelPageHeader,
  panelField,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  crearPago,
  listarClientes,
  listarPagos,
  money,
} from "@/lib/chapitas/clinicaOps";
import { loadCached } from "@/lib/chapitas/clinicaCatalogCache";

function inicioMesISO() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function etiquetaMetodo(m) {
  const map = {
    efectivo: "Efectivo",
    tarjeta: "Tarjeta",
    transferencia: "Transferencia",
    otro: "Otro",
  };
  return map[m] || m || "—";
}

export default function PagosSection({ clinicaId, readOnly = false }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pagos, setPagos] = useState([]);
  const [ingresosMes, setIngresosMes] = useState(0);
  const [countHoy, setCountHoy] = useState(0);
  const [totalHoy, setTotalHoy] = useState(0);
  const [clientes, setClientes] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    cliente_id: "",
    monto: "",
    concepto: "Consulta",
    metodo: "efectivo",
  });

  const loadPagos = useCallback(async () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const [todos, mes] = await Promise.all([
      listarPagos(clinicaId),
      listarPagos(clinicaId, { desde: inicioMesISO(), hasta: hoy }),
    ]);
    const hoyRows = todos.filter((p) => String(p.fecha).slice(0, 10) === hoy);
    setPagos(todos);
    setIngresosMes(mes.reduce((acc, p) => acc + Number(p.monto || 0), 0));
    setCountHoy(hoyRows.length);
    setTotalHoy(hoyRows.reduce((acc, p) => acc + Number(p.monto || 0), 0));
  }, [clinicaId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [, clientesRows] = await Promise.all([
        loadPagos(),
        loadCached(clinicaId, "clientes", () => listarClientes(clinicaId)),
      ]);
      setClientes(clientesRows || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los pagos.");
    } finally {
      setLoading(false);
    }
  }, [clinicaId, loadPagos]);

  useEffect(() => {
    load();
  }, [load]);

  async function onSubmit(e) {
    e.preventDefault();
    if (!form.cliente_id) {
      setError("Seleccioná un cliente (cliente_id es obligatorio).");
      return;
    }
    if (!(await confirmGuardar("el pago"))) return;
    setSaving(true);
    setError("");
    try {
      const pago = await crearPago(clinicaId, {
        cliente_id: form.cliente_id,
        monto: form.monto,
        concepto: form.concepto,
        metodo: form.metodo,
      });
      if (pago) setPagos((prev) => [pago, ...(prev || [])]);
      setForm({ cliente_id: "", monto: "", concepto: "Consulta", metodo: "efectivo" });
      setModalOpen(false);
      void loadPagos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando pagos…</p>;
  }

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title="Gestión de Pagos"
        subtitle="Cobros, ingresos e historial financiero"
        action={
          readOnly ? null : (
            <button type="button" className={panelPrimaryBtn} onClick={() => setModalOpen(true)}>
              <IconPlus />
              Nuevo Pago
            </button>
          )
        }
      />

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:gap-4 xl:grid-cols-3">
        <PanelKpiCard
          tone="purple"
          label="Ingresos del mes"
          value={money(ingresosMes)}
          hint="Suma de pagos registrados"
          icon={<IconCard className="h-5 w-5" />}
        />
        <PanelKpiCard
          tone="blue"
          label="Pagos hoy"
          value={String(countHoy)}
          hint="Cantidad de cobros"
          icon={<IconCard className="h-5 w-5" />}
        />
        <PanelKpiCard
          tone="green"
          label="Total hoy"
          value={money(totalHoy)}
          hint="Monto acumulado del día"
          icon={<IconCard className="h-5 w-5" />}
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Historial de pagos</h2>
        </header>
        {pagos.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">Sin pagos registrados.</p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 md:hidden">
              {pagos.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {p.clinica_clientes?.nombre_completo || "—"}
                    </p>
                    <p className="mt-0.5 truncate text-sm text-slate-600">{p.concepto || "—"}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(p.fecha)} · {etiquetaMetodo(p.metodo)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                    {money(p.monto)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Fecha</th>
                    <th className="px-5 py-3">Cliente</th>
                    <th className="px-5 py-3">Concepto</th>
                    <th className="px-5 py-3">Método</th>
                    <th className="px-5 py-3 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagos.map((p) => (
                    <tr key={p.id} className="text-slate-700">
                      <td className="whitespace-nowrap px-5 py-3 tabular-nums">
                        {formatDate(p.fecha)}
                      </td>
                      <td className="px-5 py-3">
                        {p.clinica_clientes?.nombre_completo || "—"}
                      </td>
                      <td className="px-5 py-3">{p.concepto || "—"}</td>
                      <td className="px-5 py-3">{etiquetaMetodo(p.metodo)}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums text-slate-900">
                        {money(p.monto)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <PanelModal
        open={modalOpen}
        title="Registrar nuevo pago"
        onClose={() => !saving && setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="v3-pago-form"
              className={panelPrimaryBtn}
              disabled={saving}
            >
              {saving ? "Guardando…" : "Registrar pago"}
            </button>
          </>
        }
      >
        <form id="v3-pago-form" className="space-y-4" onSubmit={onSubmit}>
          <p className="rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            El campo <strong>cliente</strong> (cliente_id) es obligatorio para crear el pago.
          </p>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Cliente</span>
            <OptionCombobox
              required
              className={panelField}
              value={form.cliente_id}
              onChange={(e) => setForm((f) => ({ ...f, cliente_id: e.target.value }))}
            >
              <option value="">Seleccionar cliente…</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre_completo || c.email || c.id}
                </option>
              ))}
            </OptionCombobox>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Monto</span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              className={panelField}
              value={form.monto}
              onChange={(e) => setForm((f) => ({ ...f, monto: e.target.value }))}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Concepto</span>
            <input
              className={panelField}
              value={form.concepto}
              onChange={(e) => setForm((f) => ({ ...f, concepto: e.target.value }))}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Método de pago</span>
            <OptionCombobox
              className={panelField}
              value={form.metodo}
              onChange={(e) => setForm((f) => ({ ...f, metodo: e.target.value }))}
            >
              <option value="efectivo">Efectivo</option>
              <option value="tarjeta">Tarjeta</option>
              <option value="transferencia">Transferencia</option>
            </OptionCombobox>
          </label>
        </form>
      </PanelModal>
    </div>
  );
}