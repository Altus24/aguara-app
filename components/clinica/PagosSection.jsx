"use client";

import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useState } from "react";

import OptionCombobox from "@/components/ui/OptionCombobox";
import { formatDate, formatTime } from "@/components/clinica/ui";
import BackButton from "@/components/shared/BackButton";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import {
  IconCard,
  IconCheck,
  IconClock,
  IconCopy,
  IconDollar,
  IconEye,
  IconMail,
  IconMoreVertical,
  IconPlus,
  IconSearch,
} from "@/components/panel/icons";
import {
  PanelBadge,
  PanelKpiCard,
  PanelModal,
  panelField,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  actualizarEstadoPago,
  crearPago,
  listarClientes,
  listarPagos,
  money,
} from "@/lib/chapitas/clinicaOps";
import { loadCached } from "@/lib/chapitas/clinicaCatalogCache";
import {
  etiquetaEstadoPago,
  etiquetaMetodoPago,
  mailtoPagoHref,
  pagoEstaSaldado,
  urlPagoPublico,
  whatsappPagoHref,
} from "@/lib/chapitas/pagoClinica";

const METODO_FILTROS = [
  { id: "todos", label: "Todos" },
  { id: "efectivo", label: "Efectivo" },
  { id: "transferencia", label: "Transferencia" },
  { id: "tarjeta", label: "Tarjeta" },
];

const PERIODOS = [
  { id: "dia", label: "Día" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mes" },
];

function hoyISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function inicioMesISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${d.getFullYear()}-${m}-01`;
}

function inicioSemanaISO() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dayNum = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dayNum}`;
}

function etiquetaMesActual() {
  const raw = new Date().toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function fechaPago(p) {
  return String(p?.fecha || "").slice(0, 10);
}

function horaPago(p) {
  return p?.creado_en ? formatTime(p.creado_en) : "";
}

function nombreCliente(p) {
  return p?.clinica_clientes?.nombre_completo || "—";
}

function chipClass(active) {
  return active
    ? "inline-flex h-6 shrink-0 items-center rounded-full bg-[#f37021] px-2 text-[11px] font-medium text-white lg:h-8 lg:px-3 lg:text-xs"
    : "inline-flex h-6 shrink-0 items-center rounded-full border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 lg:h-8 lg:px-3 lg:text-xs";
}

function metodoBadgeClass(metodo) {
  if (metodo === "transferencia") return "bg-violet-50 text-violet-700 ring-violet-600/15";
  if (metodo === "efectivo") return "bg-emerald-50 text-emerald-700 ring-emerald-600/15";
  if (metodo === "tarjeta") return "bg-sky-50 text-sky-700 ring-sky-600/15";
  return "bg-slate-100 text-slate-600 ring-slate-500/15";
}

export default function PagosSection({
  clinicaId,
  clinicaNombre = "",
  isActive = true,
  readOnly = false,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pagos, setPagos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [metodo, setMetodo] = useState("todos");
  const [periodo, setPeriodo] = useState("dia");
  const [vistaPendientes, setVistaPendientes] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [enviarDe, setEnviarDe] = useState(null);
  const [qrDe, setQrDe] = useState(null);
  const [qrSrc, setQrSrc] = useState("");
  const [menuId, setMenuId] = useState(null);
  const [copiado, setCopiado] = useState("");
  const [form, setForm] = useState({
    cliente_id: "",
    monto: "",
    concepto: "Consulta",
    metodo: "efectivo",
    estado: "saldado",
  });

  const loadPagos = useCallback(async () => {
    const rows = await listarPagos(clinicaId);
    setPagos(rows);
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

  useEffect(() => {
    if (!menuId) return undefined;
    function onDoc(e) {
      const target = e.target;
      // Hay una copia del menú en tarjetas (móvil) y otra en la tabla (escritorio).
      // El clic vale si cae en cualquiera de las dos; si no, se cierra.
      if (target instanceof Element && target.closest("[data-pago-menu]")) return;
      setMenuId(null);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuId]);

  async function abrirQr(pago) {
    setMenuId(null);
    setQrDe(pago);
    setQrSrc("");
    if (!pago?.token_publico) return;
    try {
      const src = await QRCode.toDataURL(urlPagoPublico(pago.token_publico), {
        width: 240,
        margin: 1,
        errorCorrectionLevel: "M",
      });
      setQrSrc(src);
    } catch {
      setQrSrc("");
    }
  }

  const hoy = hoyISO();
  const mesDesde = inicioMesISO();
  const semanaDesde = inicioSemanaISO();

  const ingresosMes = useMemo(
    () =>
      pagos
        .filter((p) => pagoEstaSaldado(p) && fechaPago(p) >= mesDesde && fechaPago(p) <= hoy)
        .reduce((acc, p) => acc + Number(p.monto || 0), 0),
    [pagos, mesDesde, hoy],
  );

  const pagosHoy = useMemo(
    () => pagos.filter((p) => pagoEstaSaldado(p) && fechaPago(p) === hoy),
    [pagos, hoy],
  );

  const totalHoy = useMemo(
    () => pagosHoy.reduce((acc, p) => acc + Number(p.monto || 0), 0),
    [pagosHoy],
  );

  const pagosPendientes = useMemo(
    () => pagos.filter((p) => !pagoEstaSaldado(p)),
    [pagos],
  );

  const totalPendiente = useMemo(
    () => pagosPendientes.reduce((acc, p) => acc + Number(p.monto || 0), 0),
    [pagosPendientes],
  );

  const pagosPeriodo = useMemo(() => {
    if (periodo === "dia") return pagos.filter((p) => fechaPago(p) === hoy);
    if (periodo === "semana") {
      return pagos.filter((p) => fechaPago(p) >= semanaDesde && fechaPago(p) <= hoy);
    }
    return pagos.filter((p) => fechaPago(p) >= mesDesde && fechaPago(p) <= hoy);
  }, [pagos, periodo, hoy, mesDesde, semanaDesde]);

  const pagosBase = vistaPendientes ? pagosPendientes : pagosPeriodo;

  const pagosFiltrados = useMemo(() => {
    const term = q.trim().toLowerCase();
    return pagosBase.filter((p) => {
      if (metodo !== "todos" && p.metodo !== metodo) return false;
      if (!term) return true;
      const haystack = `${nombreCliente(p)} ${p.concepto || ""}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [pagosBase, metodo, q]);

  const periodoLabel =
    periodo === "dia" ? "del día" : periodo === "semana" ? "de la semana" : "del mes";
  const faltaEsquemaEstado = pagos.length > 0 && !("estado" in pagos[0]);
  const pendientesHint =
    pagosPendientes.length === 0
      ? "Sin cobros pendientes"
      : pagosPendientes.length === 1
        ? "1 pago pendiente"
        : `${pagosPendientes.length} pagos pendientes`;

  function cerrarPendientes() {
    setVistaPendientes(false);
    setMenuId(null);
    setQ("");
    setMetodo("todos");
  }

  function abrirPendientes() {
    setMenuId(null);
    setQ("");
    setMetodo("todos");
    setVistaPendientes(true);
  }

  usePanelNestedView(
    isActive && vistaPendientes,
    () => {
      if (!vistaPendientes) return false;
      cerrarPendientes();
      return true;
    },
    { chromeBack: false },
  );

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
        estado: form.estado,
      });
      if (pago) setPagos((prev) => [pago, ...(prev || [])]);
      setForm({
        cliente_id: "",
        monto: "",
        concepto: "Consulta",
        metodo: "efectivo",
        estado: "saldado",
      });
      setModalOpen(false);
      void loadPagos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  }

  async function cambiarEstado(pago, estado) {
    if (readOnly || !pago?.id) return;
    const label = estado === "pendiente" ? "el pago como pendiente" : "el pago como saldado";
    setMenuId(null);
    if (!(await confirmGuardar(label))) return;
    setError("");
    const previo = pago.estado;
    setPagos((prev) => prev.map((row) => (row.id === pago.id ? { ...row, estado } : row)));
    setDetalle((cur) => (cur?.id === pago.id ? { ...cur, estado } : cur));
    try {
      const updated = await actualizarEstadoPago(pago.id, estado);
      const nextEstado = updated?.estado || estado;
      setPagos((prev) =>
        prev.map((row) => (row.id === pago.id ? { ...row, ...updated, estado: nextEstado } : row)),
      );
      setDetalle((cur) =>
        cur?.id === pago.id ? { ...cur, ...updated, estado: nextEstado } : cur,
      );
    } catch (err) {
      setPagos((prev) => prev.map((row) => (row.id === pago.id ? { ...row, estado: previo } : row)));
      setDetalle((cur) => (cur?.id === pago.id ? { ...cur, estado: previo } : cur));
      setError(err instanceof Error ? err.message : "No se pudo actualizar el estado.");
    }
  }

  async function copiarLink(pago) {
    const url = urlPagoPublico(pago?.token_publico);
    if (!url) {
      setError("Para generar el link, ejecutá supabase/chapitas/103_clinica_pagos_estado.sql en Supabase.");
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(pago.id);
      window.setTimeout(() => setCopiado(""), 2000);
    } catch {
      setError("No se pudo copiar el link.");
    }
  }

  function abrirEnviar(pago) {
    setMenuId(null);
    setEnviarDe(pago);
  }

  function linkDe(pago) {
    return urlPagoPublico(pago?.token_publico);
  }

  if (loading) {
    return <p className="text-center text-sm text-slate-500 xl:text-left">Cargando pagos…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        {vistaPendientes ? (
          <BackButton onClick={cerrarPendientes} label="Volver a pagos" />
        ) : null}
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 min-[380px]:text-2xl sm:text-3xl">
          {vistaPendientes ? "Pagos pendientes" : "Gestión de Pagos"}
        </h1>
        {readOnly ? null : (
          <button
            type="button"
            className={`${panelPrimaryBtn} !h-9 !w-9 shrink-0 !px-0`}
            title="Registrar Pago"
            aria-label="Registrar Pago"
            onClick={() => setModalOpen(true)}
          >
            <IconPlus className="h-5 w-5" />
          </button>
        )}
      </div>

      {error ? (
        <p className="text-center text-sm text-red-600 xl:text-left" role="alert">
          {error}
        </p>
      ) : null}

      {faltaEsquemaEstado ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Para usar Saldado, Pendiente, el link y el QR, ejecutá{" "}
          <strong>supabase/chapitas/103_clinica_pagos_estado.sql</strong> en Supabase.
        </p>
      ) : null}

      {vistaPendientes ? null : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <PanelKpiCard
            centeredUntilXl
            tone="purple"
            label="Ingresos del mes"
            value={money(ingresosMes)}
            hint={etiquetaMesActual()}
            icon={<IconCard className="h-5 w-5" />}
          />
          <PanelKpiCard
            centeredUntilXl
            tone="red"
            label="Pendientes"
            value={money(totalPendiente)}
            hint={pendientesHint}
            icon={<IconClock className="h-5 w-5" />}
            onClick={abrirPendientes}
          />
          <PanelKpiCard
            centeredUntilXl
            tone="yellow"
            label="Pagos hoy"
            value={String(pagosHoy.length)}
            icon={<IconCard className="h-5 w-5" />}
          />
          <PanelKpiCard
            centeredUntilXl
            tone="green"
            label="Total hoy"
            value={money(totalHoy)}
            icon={<IconDollar className="h-5 w-5" />}
          />
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <h2 className="text-base font-semibold text-slate-900">
            {vistaPendientes
              ? `Cobros pendientes (${pagosBase.length})`
              : `Historial de pagos (${pagosPeriodo.length})`}
          </h2>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <label className="relative block min-w-0 flex-1 sm:w-56 sm:flex-none">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className={`${panelField} pl-9`}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar…"
                aria-label="Buscar pagos"
              />
            </label>
            {vistaPendientes ? null : (
              <div className="w-[8.25rem] shrink-0">
                <OptionCombobox
                  className={panelField}
                  value={periodo}
                  onChange={(e) => setPeriodo(e.target.value)}
                  aria-label="Filtrar por período"
                >
                  {PERIODOS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </OptionCombobox>
              </div>
            )}
          </div>
        </header>

        <div className="flex flex-nowrap gap-1 overflow-x-auto border-b border-slate-100 px-3 py-2.5 sm:gap-1.5 sm:px-4 lg:gap-2 lg:px-5 lg:py-3">
          {METODO_FILTROS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={chipClass(metodo === item.id)}
              onClick={() => setMetodo(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {pagosFiltrados.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            {vistaPendientes
              ? pagosPendientes.length === 0
                ? "No hay pagos pendientes."
                : "No hay pagos pendientes con esos filtros."
              : pagos.length === 0
                ? "Sin pagos registrados."
                : "No hay pagos con esos filtros."}
          </p>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 md:hidden">
              {pagosFiltrados.map((p) => (
                <li key={p.id} className="px-4 py-3">
                  <PagoCard
                    pago={p}
                    readOnly={readOnly}
                    menuOpen={menuId === p.id}
                    copiado={copiado === p.id}
                    onVer={() => setDetalle(p)}
                    onEnviar={() => abrirEnviar(p)}
                    onMenu={() => setMenuId((cur) => (cur === p.id ? null : p.id))}
                    onEstado={(estado) => cambiarEstado(p, estado)}
                    onLink={() => copiarLink(p)}
                    onQr={() => abrirQr(p)}
                  />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-center text-sm xl:text-left">
                <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Fecha</th>
                    <th className="px-5 py-3">Cliente</th>
                    <th className="px-5 py-3">Concepto</th>
                    <th className="px-5 py-3">Método</th>
                    <th className="px-5 py-3">Estado</th>
                    <th className="px-5 py-3 xl:text-right">Monto</th>
                    <th className="px-5 py-3">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagosFiltrados.map((p) => (
                    <tr key={p.id} className="text-slate-700">
                      <td className="whitespace-nowrap px-5 py-3 tabular-nums">
                        {formatDate(p.fecha)}
                        {horaPago(p) ? ` · ${horaPago(p)}` : ""}
                      </td>
                      <td className="px-5 py-3">{nombreCliente(p)}</td>
                      <td className="px-5 py-3">{p.concepto || "—"}</td>
                      <td className="px-5 py-3">{etiquetaMetodoPago(p.metodo)}</td>
                      <td className="px-5 py-3">
                        <PanelBadge tone={pagoEstaSaldado(p) ? "green" : "yellow"}>
                          {etiquetaEstadoPago(p.estado)}
                        </PanelBadge>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-medium tabular-nums text-slate-900 xl:text-right">
                        {money(p.monto)}
                      </td>
                      <td className="px-5 py-3">
                        <PagoAcciones
                          pago={p}
                          readOnly={readOnly}
                          menuOpen={menuId === p.id}
                          copiado={copiado === p.id}
                          compact
                          onVer={() => setDetalle(p)}
                          onEnviar={() => abrirEnviar(p)}
                          onMenu={() => setMenuId((cur) => (cur === p.id ? null : p.id))}
                          onEstado={(estado) => cambiarEstado(p, estado)}
                          onLink={() => copiarLink(p)}
                          onQr={() => abrirQr(p)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <p className="border-t border-slate-100 px-5 py-3 text-center text-xs text-slate-500">
          {vistaPendientes
            ? `Mostrando ${pagosFiltrados.length} de ${pagosBase.length} pagos pendientes`
            : `Mostrando ${pagosFiltrados.length} de ${pagosPeriodo.length} pagos ${periodoLabel}`}
        </p>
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
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Estado</span>
            <OptionCombobox
              className={panelField}
              value={form.estado}
              onChange={(e) => setForm((f) => ({ ...f, estado: e.target.value }))}
            >
              <option value="saldado">Saldado</option>
              <option value="pendiente">Pendiente</option>
            </OptionCombobox>
          </label>
        </form>
      </PanelModal>

      <PanelModal
        open={Boolean(detalle)}
        title="Recibo"
        onClose={() => setDetalle(null)}
        footer={
          <button type="button" className={panelSecondaryBtn} onClick={() => setDetalle(null)}>
            Cerrar
          </button>
        }
      >
        {detalle ? <ReciboPago pago={detalle} clinicaNombre={clinicaNombre} /> : null}
      </PanelModal>

      <PanelModal
        open={Boolean(enviarDe)}
        title="Enviar pago"
        onClose={() => setEnviarDe(null)}
        footer={
          <button type="button" className={panelSecondaryBtn} onClick={() => setEnviarDe(null)}>
            Cerrar
          </button>
        }
      >
        {enviarDe ? (
          <EnviarPago
            pago={enviarDe}
            clinicaNombre={clinicaNombre}
            url={linkDe(enviarDe)}
          />
        ) : null}
      </PanelModal>

      <PanelModal
        open={Boolean(qrDe)}
        title="QR del pago"
        onClose={() => setQrDe(null)}
        footer={
          <>
            <button type="button" className={panelSecondaryBtn} onClick={() => setQrDe(null)}>
              Cerrar
            </button>
            {qrDe ? (
              <button type="button" className={panelPrimaryBtn} onClick={() => copiarLink(qrDe)}>
                <IconCopy />
                {copiado === qrDe.id ? "Link copiado" : "Copiar link"}
              </button>
            ) : null}
          </>
        }
      >
        {qrDe ? (
          <div className="flex flex-col items-center gap-3 text-center">
            {qrSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrSrc} alt="QR del pago" className="h-56 w-56 rounded-xl border border-slate-200" />
            ) : (
              <p className="text-sm text-slate-500">
                {qrDe.token_publico
                  ? "Generando QR…"
                  : "Para generar el QR, ejecutá supabase/chapitas/103_clinica_pagos_estado.sql en Supabase."}
              </p>
            )}
            <p className="break-all text-xs text-slate-500">{linkDe(qrDe) || "Sin link público"}</p>
          </div>
        ) : null}
      </PanelModal>
    </div>
  );
}

function PagoCard({
  pago,
  readOnly,
  menuOpen,
  copiado,
  onVer,
  onEnviar,
  onMenu,
  onEstado,
  onLink,
  onQr,
}) {
  const saldado = pagoEstaSaldado(pago);
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 truncate font-semibold text-slate-900">{nombreCliente(pago)}</p>
        <span
          className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${metodoBadgeClass(pago.metodo)}`}
        >
          {etiquetaMetodoPago(pago.metodo)}
        </span>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm text-slate-600">{pago.concepto || "—"}</p>
          <p className="mt-1 text-xs text-slate-500">
            {formatDate(pago.fecha)}
            {horaPago(pago) ? ` · ${horaPago(pago)}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold tabular-nums text-slate-900">{money(pago.monto)}</p>
          <p
            className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${
              saldado ? "text-emerald-600" : "text-amber-600"
            }`}
          >
            {saldado ? <IconCheck className="h-3.5 w-3.5" /> : null}
            {etiquetaEstadoPago(pago.estado)}
          </p>
        </div>
      </div>
      <PagoAcciones
        pago={pago}
        readOnly={readOnly}
        menuOpen={menuOpen}
        copiado={copiado}
        onVer={onVer}
        onEnviar={onEnviar}
        onMenu={onMenu}
        onEstado={onEstado}
        onLink={onLink}
        onQr={onQr}
      />
    </div>
  );
}

function PagoAcciones({
  pago,
  readOnly,
  menuOpen,
  copiado,
  compact = false,
  onVer,
  onEnviar,
  onMenu,
  onEstado,
  onLink,
  onQr,
}) {
  const saldado = pagoEstaSaldado(pago);
  return (
    <div className={`relative flex items-center gap-2 ${compact ? "justify-center xl:justify-start" : ""}`}>
      <button
        type="button"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        title="Ver recibo"
        aria-label="Ver recibo"
        onClick={onVer}
      >
        <IconEye className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        title="Enviar"
        aria-label="Enviar pago"
        onClick={onEnviar}
      >
        <IconMail className="h-4 w-4" />
      </button>
      <div className="relative ml-auto" data-pago-menu="">
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Más acciones"
          onClick={onMenu}
        >
          <IconMoreVertical />
        </button>
        {menuOpen ? (
          <div className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg">
            {readOnly ? null : (
              <button
                type="button"
                className="block w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
                onClick={() => onEstado(saldado ? "pendiente" : "saldado")}
              >
                Marcar como {saldado ? "Pendiente" : "Saldado"}
              </button>
            )}
            <button
              type="button"
              className="block w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
              onClick={onLink}
            >
              {copiado ? "Link copiado" : "Copiar link"}
            </button>
            <button
              type="button"
              className="block w-full px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50"
              onClick={onQr}
            >
              Ver QR
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ReciboPago({ pago, clinicaNombre }) {
  return (
    <dl className="space-y-3">
      {clinicaNombre ? (
        <div>
          <dt className="text-xs text-slate-500">Clínica</dt>
          <dd className="font-medium text-slate-900">{clinicaNombre}</dd>
        </div>
      ) : null}
      <div>
        <dt className="text-xs text-slate-500">Cliente</dt>
        <dd className="font-medium text-slate-900">{nombreCliente(pago)}</dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Concepto</dt>
        <dd>{pago.concepto || "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Método</dt>
        <dd>{etiquetaMetodoPago(pago.metodo)}</dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Fecha</dt>
        <dd>
          {formatDate(pago.fecha)}
          {horaPago(pago) ? ` · ${horaPago(pago)}` : ""}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Estado</dt>
        <dd>
          <PanelBadge tone={pagoEstaSaldado(pago) ? "green" : "yellow"}>
            {etiquetaEstadoPago(pago.estado)}
          </PanelBadge>
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Monto</dt>
        <dd className="text-lg font-semibold tabular-nums text-slate-900">{money(pago.monto)}</dd>
      </div>
    </dl>
  );
}

function EnviarPago({ pago, clinicaNombre, url }) {
  const email = pago?.clinica_clientes?.email;
  const telefono = pago?.clinica_clientes?.telefono;
  const moneyLabel = money(pago.monto);
  const mailHref = mailtoPagoHref({ email, pago, url, clinicaNombre, moneyLabel });
  const waHref = whatsappPagoHref({ telefono, pago, url, clinicaNombre, moneyLabel });

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Se abre el correo o WhatsApp del dispositivo con el detalle y el link del pago.
      </p>
      {url ? <p className="break-all text-xs text-slate-500">{url}</p> : (
        <p className="text-xs text-amber-700">
          Para incluir el link, ejecutá supabase/chapitas/103_clinica_pagos_estado.sql en Supabase.
        </p>
      )}
      <div className="flex flex-col gap-2">
        {mailHref ? (
          <a href={mailHref} className={`${panelSecondaryBtn} w-full`}>
            <IconMail />
            Enviar por mail
          </a>
        ) : (
          <p className="text-xs text-slate-500">El cliente no tiene email cargado.</p>
        )}
        {waHref ? (
          <a href={waHref} target="_blank" rel="noreferrer" className={`${panelPrimaryBtn} w-full`}>
            Enviar por WhatsApp
          </a>
        ) : (
          <p className="text-xs text-slate-500">El cliente no tiene teléfono cargado.</p>
        )}
      </div>
    </div>
  );
}
