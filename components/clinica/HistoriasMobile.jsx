"use client";

import { useEffect, useRef, useState } from "react";

import {
  AccionesConsulta,
  nombreVeterinarioConsulta,
} from "@/components/hc/ConsultaHistorialTable";
import {
  IconCalendar,
  IconChevronRight,
  IconList,
  IconPlus,
  IconSearch,
} from "@/components/panel/icons";
import { PanelAvatar, PanelBadge, PanelEmpty } from "@/components/panel/ui";
import { estadoConsultaClinica } from "@/lib/chapitas/clinicaOps";
import { formatDate, formatTime } from "@/lib/dateFormat";

const TABS = [
  { id: "todos", label: "Todas" },
  { id: "borradores", label: "Borrador" },
  { id: "cerradas", label: "Cerradas" },
];

const FECHAS = [
  { id: "hoy", label: "Hoy", Icon: IconCalendar },
  { id: "semana", label: "Esta semana", Icon: IconCalendar },
  { id: "todos", label: "Todas las fechas", Icon: IconList },
];

const controlClass =
  "h-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 shadow-sm";
const menuItemClass =
  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 disabled:opacity-50";
function useDismiss(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    function onPointer(e) {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    }
    function onKey(e) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
}

function Popover({ className = "", children, role = "menu" }) {
  return (
    <div
      role={role}
      className={`absolute top-full z-20 mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg ${className}`}
    >
      {children}
    </div>
  );
}

function toDateInput(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function FechaSelector({ vistaFecha, diaActivo, fechaLabel, onVista, onShift, onPickDay }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const label =
    vistaFecha === "todos" ? "Todas" : vistaFecha === "semana" ? "Semana" : fechaLabel;

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        className={`${controlClass} inline-flex items-center gap-1.5 px-2.5 font-medium tabular-nums`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Filtrar por fecha: ${vistaFecha === "todos" ? "todas" : fechaLabel}`}
        onClick={() => setOpen((v) => !v)}
      >
        <IconCalendar className="h-4 w-4 text-slate-500" />
        {label}
        <IconChevronRight className="h-3.5 w-3.5 rotate-90 text-slate-500" />
      </button>
      {open ? (
        <Popover role="dialog" className="left-0 w-64">
          {FECHAS.map(({ id, label: opcion, Icon }) => (
            <button
              key={id}
              type="button"
              className={`${menuItemClass} ${vistaFecha === id ? "bg-slate-100 font-medium" : ""}`}
              onClick={() => {
                onVista(id);
                setOpen(false);
              }}
            >
              <Icon className="h-4 w-4 text-slate-500" />
              {opcion}
            </button>
          ))}
          <div className="mt-1.5 space-y-2 border-t border-slate-100 px-1.5 pb-1 pt-2.5">
            {vistaFecha !== "todos" ? (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600"
                  aria-label={vistaFecha === "semana" ? "Semana anterior" : "Día anterior"}
                  onClick={() => onShift(-1)}
                >
                  <IconChevronRight className="h-4 w-4 rotate-180" />
                </button>
                <p className="text-sm font-medium tabular-nums text-slate-700">{fechaLabel}</p>
                <button
                  type="button"
                  className="grid size-9 place-items-center rounded-lg border border-slate-200 text-slate-600"
                  aria-label={vistaFecha === "semana" ? "Semana siguiente" : "Día siguiente"}
                  onClick={() => onShift(1)}
                >
                  <IconChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : null}
            <input
              type="date"
              aria-label="Elegir día"
              className="h-9 w-full rounded-lg border border-slate-200 px-2 text-sm text-slate-700"
              value={toDateInput(diaActivo)}
              onChange={(e) => {
                const [y, m, d] = e.target.value.split("-").map(Number);
                if (!y || !m || !d) return;
                onPickDay(new Date(y, m - 1, d, 12));
                setOpen(false);
              }}
            />
          </div>
        </Popover>
      ) : null}
    </div>
  );
}

function formatoEspecie(especie) {
  const raw = String(especie || "").trim();
  const s = raw.toLowerCase();
  if (s === "perro" || s === "canino") return "Canino";
  if (s === "gato" || s === "felino") return "Felino";
  return raw;
}

function Dato({ label, value, className = "" }) {
  return (
    <p className={`truncate text-sm text-slate-500 ${className}`}>
      {label}: <span className="text-slate-900">{value || "—"}</span>
    </p>
  );
}

function HistoriaRow({ consulta, clinicaId, archivos, mostrarFecha, onOpen, onDownload, onDelete }) {
  const paciente = consulta.clinica_pacientes;
  const nombre = consulta.mascota_nombre || paciente?.nombre || "Paciente";
  const sub = [
    formatoEspecie(paciente?.especie),
    paciente?.raza?.trim(),
    mostrarFecha ? formatDate(consulta.fecha, "") : "",
    formatTime(consulta.fecha, ""),
  ]
    .filter(Boolean)
    .join(" · ");
  const estado = estadoConsultaClinica(consulta, clinicaId);

  return (
    <li className="space-y-3 px-4 py-4">
      <div className="flex items-center gap-3">
        <PanelAvatar
          name={nombre}
          tone="orange"
          src={paciente?.foto_url || null}
          className="!h-10 !w-10"
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-medium text-slate-900">{nombre}</h2>
          {sub ? <p className="truncate text-xs text-slate-500">{sub}</p> : null}
        </div>
        <span className="shrink-0">
          <PanelBadge tone={estado.tone}>{estado.label}</PanelBadge>
        </span>
      </div>
      <div className="space-y-1">
        <Dato label="Motivo" value={consulta.motivo} />
        <Dato label="Diagnóstico" value={consulta.diagnostico} />
        <div className="flex items-center justify-between gap-2">
          <Dato
            label="Vet"
            value={nombreVeterinarioConsulta(consulta)}
            className="min-w-0 flex-1"
          />
          <div className="-my-1 -mr-2">
            <AccionesConsulta
              consulta={consulta}
              archivos={archivos}
              clinicaId={clinicaId}
              onOpen={onOpen}
              onDownload={onDownload}
              onDelete={onDelete}
            />
          </div>
        </div>
      </div>
    </li>
  );
}

export default function HistoriasMobile({
  clinicaId,
  consultas,
  archivos,
  loading,
  emptyMessage,
  readOnly,
  busqueda,
  onBusqueda,
  tab,
  tabCounts,
  onTab,
  vistaFecha,
  diaActivo,
  fechaLabel,
  onVistaFecha,
  onShiftFecha,
  onPickDay,
  onNueva,
  onOpen,
  onDownload,
  onDelete,
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <FechaSelector
          vistaFecha={vistaFecha}
          diaActivo={diaActivo}
          fechaLabel={fechaLabel}
          onVista={onVistaFecha}
          onShift={onShiftFecha}
          onPickDay={onPickDay}
        />
        <label className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">
            <IconSearch />
          </span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => onBusqueda(e.target.value)}
            placeholder="Buscar…"
            aria-label="Buscar historia clínica"
            className={`${controlClass} w-full pl-8 pr-2 outline-none transition placeholder:text-slate-400 focus:border-[#f37021]/50 focus:ring-4 focus:ring-[#f37021]/10`}
          />
        </label>
        {readOnly ? null : (
          <button
            type="button"
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-[#f37021] px-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#d85a12]"
            aria-label="Nueva historia clínica"
            onClick={onNueva}
          >
            <IconPlus />
            Nueva
          </button>
        )}
      </div>

      <div
        className="flex items-center rounded-lg bg-slate-200/60 p-1"
        role="group"
        aria-label="Filtro de historiales"
      >
        {TABS.map((item, idx) => {
          const active = tab === item.id;
          const prevActive = idx > 0 && tab === TABS[idx - 1].id;
          return (
            <div key={item.id} className="flex min-w-0 flex-auto items-center">
              {idx > 0 ? (
                <span
                  aria-hidden
                  className={`h-4 w-px shrink-0 ${active || prevActive ? "bg-transparent" : "bg-slate-300"}`}
                />
              ) : null}
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onTab(item.id)}
                className={`min-h-8 w-full rounded-md px-1 py-1 text-xs font-medium leading-tight transition min-[380px]:text-[13px] ${
                  active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                {`${item.label} (${tabCounts[item.id] || 0})`}
              </button>
            </div>
          );
        })}
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-slate-500">Cargando historiales…</p>
      ) : consultas.length === 0 ? (
        <PanelEmpty message={emptyMessage} />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
          {consultas.map((c) => (
            <HistoriaRow
              key={c.id}
              consulta={c}
              clinicaId={clinicaId}
              archivos={archivos}
              mostrarFecha={vistaFecha !== "hoy"}
              onOpen={onOpen}
              onDownload={onDownload}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
