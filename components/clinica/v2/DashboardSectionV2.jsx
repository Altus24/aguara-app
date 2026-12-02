"use client";

import { useEffect, useMemo, useState } from "react";

import {
  DashboardOcultosTab,
  DashboardPanelChrome,
} from "@/components/clinica/DashboardPanelChrome";
import { EstadoBadge, formatDate, formatTime, primaryBtnClass } from "@/components/clinica/ui";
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
import { listarProductos as listarStock } from "@/lib/chapitas/clinicas";

export default function DashboardSectionV2({ clinicaId, onNavigate }) {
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
  const [totalProductos, setTotalProductos] = useState(0);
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
      const [citasHoy, esperaRows, pend, ingreso, alerts, productos] = await Promise.all([
        listarCitasHoy(clinicaId),
        listarEspera(clinicaId),
        listarCitasPendientes(clinicaId),
        ingresosHoy(clinicaId),
        alertasProximas(clinicaId),
        listarStock(clinicaId),
      ]);
      setCitas(citasHoy);
      setEspera(esperaRows.filter((c) => c.estado === "en_espera" || c.estado === "lista_espera"));
      setPendientes(pend);
      setIngresos(ingreso);
      setAlertas(alerts);
      setTotalProductos(productos.length);
      setStockBajo(productos.filter((p) => Number(p.stock) <= 3));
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
  const finalizadas = citas.filter((c) => c.estado === "finalizada").length;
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
      <div className="grid gap-3 sm:grid-cols-2">
        <KpiCard
          title="Citas hoy"
          value={String(citas.length)}
          hint={`${finalizadas} completadas · ${activas.length} activas`}
          tone="orange"
          icon="calendar"
        />
        <KpiCard
          title="Pendientes"
          value={String(pendientes.length)}
          hint="Por confirmar"
          tone="amber"
          icon="clock"
        />
        <KpiCard
          title="Ingresos hoy"
          value={money(ingresos)}
          hint={`${espera.length} en espera`}
          tone="violet"
          icon="money"
        />
        <KpiCard
          title="Stock bajo"
          value={String(stockBajo.length)}
          hint={
            stockBajo.length
              ? "Requieren reposición"
              : `${totalProductos} producto${totalProductos === 1 ? "" : "s"}`
          }
          tone="rose"
          icon="box"
        />
      </div>
    ),
    acciones: (
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryBtnClass} onClick={() => onNavigate("agenda")}>
          Nueva cita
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
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-aguara-ink">Citas de hoy</h2>
          <button
            type="button"
            className="text-sm font-medium text-aguara-orange hover:underline"
            onClick={() => onNavigate("agenda")}
          >
            Ver todas
          </button>
        </div>
        {citas.length === 0 ? (
          <p className="mt-6 text-sm text-stone-500">No hay citas para hoy.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {citas.slice(0, 6).map((cita) => (
              <li
                key={cita.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-aguara-ink">
                      {cita.clinica_pacientes?.nombre || "Sin paciente"}
                    </p>
                    <EstadoBadge estado={cita.estado} label={etiquetaEstado(cita.estado)} />
                  </div>
                  <p className="mt-1 text-sm text-stone-500">
                    Tutor: {cita.clinica_clientes?.nombre_completo || "—"}
                  </p>
                  <p className="text-sm text-stone-500">
                    {formatTime(cita.inicio)} · {cita.clinica_veterinarios?.nombre || "Sin vet"}
                  </p>
                </div>
                <button
                  type="button"
                  className="rounded-full bg-aguara-orange px-3 py-1.5 text-sm font-medium text-white hover:bg-aguara-orange-deep"
                  onClick={() => onNavigate("agenda")}
                >
                  Abrir
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    ),
    en_espera: (
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-aguara-ink">Pacientes en espera</h2>
        {espera.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">Nadie en espera ahora.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {espera.map((cita) => (
              <li
                key={cita.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 px-3 py-2"
              >
                <div>
                  <p className="font-medium text-aguara-ink">
                    {cita.clinica_pacientes?.nombre || "Sin paciente"}
                  </p>
                  <p className="text-sm text-stone-500">
                    {cita.clinica_clientes?.nombre_completo || "—"}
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
      </section>
    ),
    alertas: (
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-aguara-ink">Alertas</h2>
          <button
            type="button"
            className="text-sm font-medium text-aguara-orange hover:underline"
            onClick={() => onNavigate("config")}
          >
            Ver stock
          </button>
        </div>
        <p className="mt-1 text-sm text-stone-500">Vacunas, desparasitaciones y stock bajo</p>
        <div className="mt-4 space-y-3">
          {alertas.vacunas.length === 0 &&
          alertas.desparasitaciones.length === 0 &&
          (alertas.recordatorios?.length || 0) === 0 &&
          stockBajo.length === 0 ? (
            <p className="text-sm text-stone-500">Sin alertas por ahora.</p>
          ) : null}
          {stockBajo.slice(0, 4).map((p) => (
            <div key={p.id} className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-rose-950">{p.nombre}</p>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                  Bajo stock
                </span>
              </div>
              <p className="mt-1 text-sm text-rose-900/80">
                Stock actual: {p.stock} {p.unidad || "u."}
              </p>
            </div>
          ))}
          {alertas.vacunas.slice(0, 3).map((v) => (
            <div
              key={`vac-${v.id}`}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950"
            >
              <p className="font-medium">Vacuna · {v.nombre}</p>
              <p className="mt-0.5 text-amber-900/80">
                {v.clinica_pacientes?.nombre || "Paciente"} · vence {formatDate(v.proxima_fecha)}
              </p>
            </div>
          ))}
          {alertas.desparasitaciones.slice(0, 2).map((d) => (
            <div
              key={`desp-${d.id}`}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950"
            >
              <p className="font-medium">Desparasitación · {d.producto}</p>
              <p className="mt-0.5 text-amber-900/80">
                {d.clinica_pacientes?.nombre || "Paciente"} · vence {formatDate(d.proxima_fecha)}
              </p>
            </div>
          ))}
        </div>
      </section>
    ),
    ingresos: (
      <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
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
      </section>
    ),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-aguara-ink sm:text-3xl">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-stone-500">
          Resumen general · personalizá qué paneles ver y en qué orden
        </p>
      </div>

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

function KpiCard({ title, value, hint, tone = "orange", icon = "calendar" }) {
  const tones = {
    orange: "bg-orange-50 text-aguara-orange",
    amber: "bg-amber-50 text-amber-700",
    violet: "bg-violet-50 text-violet-700",
    rose: "bg-rose-50 text-rose-700",
  };
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">{title}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-aguara-ink">{value}</p>
          <p className="mt-1 text-xs text-stone-400">{hint}</p>
        </div>
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone] || tones.orange}`}
          aria-hidden
        >
          <KpiIcon name={icon} />
        </span>
      </div>
    </div>
  );
}

function KpiIcon({ name }) {
  const common = "h-5 w-5";
  if (name === "money") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={common} stroke="currentColor" strokeWidth="1.8">
        <path d="M12 3v18M17 8.5c0-1.4-2.2-2.5-5-2.5s-5 1.1-5 2.5 2.2 2.5 5 2.5 5 1.1 5 2.5-2.2 2.5-5 2.5-5-1.1-5-2.5" />
      </svg>
    );
  }
  if (name === "box") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={common} stroke="currentColor" strokeWidth="1.8">
        <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" />
        <path d="M3 8.5 12 14l9-5.5M12 14v7" />
      </svg>
    );
  }
  if (name === "clock") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={common} stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={common} stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}
