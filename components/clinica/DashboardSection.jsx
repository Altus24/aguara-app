"use client";

import { useEffect, useMemo, useState } from "react";

import {
  DashboardOcultosTab,
  DashboardPanelChrome,
} from "@/components/clinica/DashboardPanelChrome";
import { cardClass, EstadoBadge, formatDate, formatTime, primaryBtnClass } from "@/components/clinica/ui";
import {
  getDashboardPrefs,
  hiddenPanels,
  hidePanel,
  movePanel,
  setDashboardPrefs,
  showPanel,
  visiblePanels,
} from "@/lib/chapitas/dashboardPrefs";
import {
  alertasProximas,
  etiquetaEstado,
  ingresosHoy,
  listarCitasHoy,
  listarCitasPendientes,
  listarEspera,
  money,
} from "@/lib/chapitas/clinicaOps";
import { listarHorarios as listarHorariosClinica, listarProductos as listarStock } from "@/lib/chapitas/clinicas";

export default function DashboardSection({ clinicaId, onNavigate }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [citas, setCitas] = useState([]);
  const [espera, setEspera] = useState([]);
  const [pendientes, setPendientes] = useState([]);
  const [ingresos, setIngresos] = useState(0);
  const [alertas, setAlertas] = useState({
    vacunas: [],
    desparasitaciones: [],
    recordatorios: [],
  });
  const [stockBajo, setStockBajo] = useState([]);
  const [slotsHoy, setSlotsHoy] = useState(0);
  const [prefs, setPrefs] = useState(() => getDashboardPrefs(clinicaId));

  useEffect(() => {
    setPrefs(getDashboardPrefs(clinicaId));
  }, [clinicaId]);

  function updatePrefs(next) {
    const saved = setDashboardPrefs(clinicaId, next);
    setPrefs(saved);
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [citasHoy, esperaRows, pend, ingreso, alerts, productos, horarios] = await Promise.all([
        listarCitasHoy(clinicaId),
        listarEspera(clinicaId),
        listarCitasPendientes(clinicaId),
        ingresosHoy(clinicaId),
        alertasProximas(clinicaId),
        listarStock(clinicaId),
        listarHorariosClinica(clinicaId),
      ]);
      setCitas(citasHoy);
      setEspera(esperaRows.filter((c) => c.estado === "en_espera" || c.estado === "lista_espera"));
      setPendientes(pend);
      setIngresos(ingreso);
      setAlertas(alerts);
      setStockBajo(productos.filter((p) => Number(p.stock) <= 3));
      const dia = new Date().getDay();
      setSlotsHoy(horarios.filter((h) => Number(h.dia_semana) === dia && h.activo !== false).length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  const activas = citas.filter((c) =>
    ["confirmada", "en_espera", "en_atencion"].includes(c.estado),
  );
  const visibles = useMemo(() => visiblePanels(prefs), [prefs]);
  const ocultos = useMemo(() => hiddenPanels(prefs), [prefs]);

  if (loading) {
    return <p className="text-sm text-stone-500">Cargando dashboard…</p>;
  }

  function wrap(id, node) {
    const idx = visibles.indexOf(id);
    if (idx < 0) return null;
    return (
      <DashboardPanelChrome
        key={id}
        id={id}
        canUp={idx > 0}
        canDown={idx < visibles.length - 1}
        onMoveUp={() => updatePrefs(movePanel(prefs, id, "up"))}
        onMoveDown={() => updatePrefs(movePanel(prefs, id, "down"))}
        onHide={() => updatePrefs(hidePanel(prefs, id))}
      >
        {node}
      </DashboardPanelChrome>
    );
  }

  const panels = {
    kpis: (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat title="Turnos del día" value={String(citas.length)} hint={`${activas.length} activas`} />
        <Stat title="Pendientes" value={String(pendientes.length)} hint="Por confirmar" />
        <Stat title="En espera" value={String(espera.length)} hint="Sala / lista" />
        <Stat title="Ingresos hoy" value={money(ingresos)} hint={`${slotsHoy} franjas hoy`} />
      </div>
    ),
    acciones: (
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryBtnClass} onClick={() => onNavigate("agenda")}>
          Nuevo turno
        </button>
        <button type="button" className={primaryBtnClass} onClick={() => onNavigate("historias")}>
          Nueva consulta
        </button>
        <button type="button" className={primaryBtnClass} onClick={() => onNavigate("pacientes")}>
          Nuevo paciente
        </button>
        <button type="button" className={primaryBtnClass} onClick={() => onNavigate("clientes")}>
          Registrar pago
        </button>
      </div>
    ),
    citas_hoy: (
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-aguara-ink">Turnos de hoy</h2>
          <button
            type="button"
            className="text-sm font-medium text-aguara-orange"
            onClick={() => onNavigate("agenda")}
          >
            Ver agenda
          </button>
        </div>
        {citas.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">No hay turnos para hoy.</p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-100">
            {citas.slice(0, 8).map((cita) => (
              <li key={cita.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-aguara-ink">
                    {cita.clinica_pacientes?.nombre || "Sin paciente"}
                  </p>
                  <p className="text-sm text-stone-500">
                    {formatTime(cita.inicio)} · {cita.clinica_veterinarios?.nombre || "Sin vet"}
                  </p>
                </div>
                <EstadoBadge estado={cita.estado} label={etiquetaEstado(cita.estado)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    ),
    en_espera: (
      <div className={cardClass}>
        <h2 className="text-lg font-semibold text-aguara-ink">Pacientes en espera</h2>
        {espera.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">Nadie en espera ahora.</p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-100">
            {espera.map((cita) => (
              <li key={cita.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-aguara-ink">
                    {cita.clinica_pacientes?.nombre || "Sin paciente"}
                  </p>
                  <p className="text-sm text-stone-500">
                    {cita.clinica_clientes?.nombre_completo || "—"} · {etiquetaEstado(cita.estado)}
                  </p>
                </div>
                <button
                  type="button"
                  className="text-sm text-aguara-orange underline"
                  onClick={() => onNavigate("agenda")}
                >
                  Gestionar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    ),
    alertas: (
      <div className={cardClass}>
        <h2 className="text-lg font-semibold text-aguara-ink">Alertas</h2>
        <p className="mt-1 text-sm text-stone-500">Vencimientos de los próximos 5 días</p>
        <div className="mt-4 space-y-3">
          {alertas.vacunas.length === 0 &&
          alertas.desparasitaciones.length === 0 &&
          (alertas.recordatorios?.length || 0) === 0 &&
          stockBajo.length === 0 ? (
            <p className="text-sm text-stone-500">Sin vencimientos en los próximos 5 días.</p>
          ) : null}
          {alertas.vacunas.map((v) => (
            <p key={`vac-${v.id}`} className="text-sm text-stone-700">
              Vacuna <strong>{v.nombre}</strong> · {v.clinica_pacientes?.nombre || "Paciente"}
              {v.clinica_pacientes?.clinica_clientes?.nombre_completo
                ? ` (${v.clinica_pacientes.clinica_clientes.nombre_completo})`
                : ""}{" "}
              · vence {formatDate(v.proxima_fecha)}
            </p>
          ))}
          {alertas.desparasitaciones.map((d) => (
            <p key={`desp-${d.id}`} className="text-sm text-stone-700">
              Desparasitación <strong>{d.producto}</strong> ·{" "}
              {d.clinica_pacientes?.nombre || "Paciente"}
              {d.clinica_pacientes?.clinica_clientes?.nombre_completo
                ? ` (${d.clinica_pacientes.clinica_clientes.nombre_completo})`
                : ""}{" "}
              · vence {formatDate(d.proxima_fecha)}
            </p>
          ))}
          {(alertas.recordatorios || []).map((r) => (
            <p key={`rec-${r.id}`} className="text-sm text-stone-700">
              Recordatorio <strong>{r.titulo}</strong> · {r.clinica_pacientes?.nombre || "Paciente"}
              {r.clinica_clientes?.nombre_completo ||
              r.clinica_pacientes?.clinica_clientes?.nombre_completo
                ? ` (${
                    r.clinica_clientes?.nombre_completo ||
                    r.clinica_pacientes?.clinica_clientes?.nombre_completo
                  })`
                : ""}{" "}
              · vence {formatDate(r.fecha_proxima)}
            </p>
          ))}
          {stockBajo.map((p) => (
            <p key={p.id} className="text-sm text-amber-800">
              Stock bajo: <strong>{p.nombre}</strong> ({p.stock} {p.unidad})
            </p>
          ))}
        </div>
      </div>
    ),
    ingresos: (
      <div className={cardClass}>
        <h2 className="text-lg font-semibold text-aguara-ink">Ingresos rápidos</h2>
        <p className="mt-3 text-3xl font-semibold text-aguara-ink">{money(ingresos)}</p>
        <p className="mt-1 text-sm text-stone-500">Total cobrado hoy</p>
        <button
          type="button"
          className={`${primaryBtnClass} mt-5`}
          onClick={() => onNavigate("clientes")}
        >
          Cargar cobro
        </button>
      </div>
    ),
  };

  return (
    <div className="space-y-6">
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {pendientes.length > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-950">
                {pendientes.length} turno{pendientes.length === 1 ? "" : "s"} pendiente
                {pendientes.length === 1 ? "" : "s"} de tutores
              </p>
              <p className="text-sm text-amber-900/80">Confirmalos desde la agenda.</p>
            </div>
            <button type="button" className={primaryBtnClass} onClick={() => onNavigate("agenda")}>
              Revisar
            </button>
          </div>
        </div>
      ) : null}

      <DashboardOcultosTab
        hiddenIds={ocultos}
        onShow={(id) => updatePrefs(showPanel(prefs, id))}
        onReset={() => updatePrefs({ order: prefs.order, hidden: [] })}
      />

      <div className="space-y-6">
        {visibles.map((id) => {
          const node = panels[id];
          if (!node) return null;
          return wrap(id, node);
        })}
      </div>
    </div>
  );
}

function Stat({ title, value, hint }) {
  return (
    <div className={cardClass}>
      <p className="text-sm text-stone-500">{title}</p>
      <p className="mt-2 text-2xl font-semibold text-aguara-ink">{value}</p>
      <p className="mt-1 text-xs text-stone-400">{hint}</p>
    </div>
  );
}
