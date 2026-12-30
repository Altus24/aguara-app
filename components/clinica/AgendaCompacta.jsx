"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import {
  IconCheck,
  IconChevronRight,
  IconFilter,
  IconPlus,
  IconSearch,
  IconUser,
} from "@/components/panel/icons";
import HelpHint from "@/components/shared/HelpHint";
import { formatDateTime } from "@/components/clinica/ui";
import { etiquetaEstado } from "@/lib/chapitas/clinicaOps";

const DAY_SHORT = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
const DAY_NAMES = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const VET_EMOJIS = ["🐕", "🐈", "🐦", "🐾"];
const ROW_PX = 56;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseMinutes(value) {
  const raw = String(value || "").slice(0, 5);
  const [h, m] = raw.split(":").map(Number);
  return h * 60 + (m || 0);
}

function citaDateKey(cita) {
  if (!cita?.inicio) return null;
  return toDateKey(new Date(cita.inicio));
}

function citaTimeLabel(cita) {
  if (!cita?.inicio) return null;
  const d = new Date(cita.inicio);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function especieCorta(paciente) {
  const raza = String(paciente?.raza || "").trim();
  if (raza) return raza;
  const especie = String(paciente?.especie || "").trim();
  if (!especie) return "";
  if (/^canino$/i.test(especie) || /^perro$/i.test(especie)) return "Perro";
  if (/^felino$/i.test(especie) || /^gato$/i.test(especie)) return "Gato";
  return especie.replace(/^ave:\s*/i, "");
}

function minutosDesde(iso) {
  if (!iso) return null;
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return null;
  return Math.max(0, Math.floor((Date.now() - start) / 60000));
}

function cardTone(estado) {
  if (estado === "pendiente") {
    return "border border-amber-200/80 border-l-[4px] border-l-amber-400 bg-[#fff8e6] text-amber-950";
  }
  if (estado === "confirmada") {
    return "border border-emerald-200/80 border-l-[4px] border-l-emerald-400 bg-[#eef8f1] text-stone-800";
  }
  if (estado === "en_espera" || estado === "en_atencion" || estado === "lista_espera") {
    return "border border-violet-200/80 border-l-[4px] border-l-violet-400 bg-violet-50 text-violet-950";
  }
  if (estado === "finalizada") {
    return "border border-stone-200 border-l-[4px] border-l-stone-400 bg-stone-50 text-stone-600";
  }
  if (estado === "cancelada" || estado === "no_asistio") {
    return "border border-stone-200 border-l-[4px] border-l-stone-300 bg-stone-50 text-stone-400";
  }
  return "border border-stone-200 border-l-[4px] border-l-emerald-400 bg-white text-stone-800";
}

function badgeTone(estado) {
  if (estado === "pendiente") return "bg-amber-100 text-amber-800";
  if (estado === "confirmada") return "bg-orange-100 text-orange-800";
  if (estado === "en_espera" || estado === "en_atencion" || estado === "lista_espera") {
    return "bg-violet-100 text-violet-800";
  }
  return "bg-stone-100 text-stone-600";
}

function badgeLabel(estado) {
  if (estado === "en_espera" || estado === "en_atencion") return "En sala de espera";
  if (estado === "pendiente") return "A confirmar";
  if (estado === "confirmada") return "Confirmado";
  return etiquetaEstado(estado);
}

function monthGridDays(anchor) {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const first = new Date(year, month, 1, 12);
  const startOffset = (first.getDay() + 6) % 7; // lunes = 0
  const start = new Date(first);
  start.setDate(first.getDate() - startOffset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function CitaCard({ cita, onSelect, compact = false }) {
  const paciente = cita.clinica_pacientes;
  const mascota = paciente?.nombre || "Turno";
  const extra = especieCorta(paciente);
  const servicio = cita.clinica_servicios?.nombre || cita.motivo || "Consulta";
  const vet = cita.clinica_veterinarios?.nombre || "Sin vet";
  const tutor = cita.clinica_clientes?.nombre_completo || "";
  const hora = citaTimeLabel(cita) || "";

  return (
    <button
      type="button"
      onClick={() => onSelect(cita)}
      className={`flex w-full min-w-0 flex-col rounded-xl px-2.5 py-2 text-left shadow-sm transition active:scale-[0.99] ${cardTone(
        cita.estado,
      )}`}
    >
      <span className="truncate text-[13px] font-semibold leading-tight">
        {hora ? `${hora} · ` : ""}
        {mascota}
        {extra ? ` (${extra})` : ""}
      </span>
      <span className="mt-0.5 truncate text-[11px] leading-tight text-stone-600">
        Motivo: {servicio} · {vet}
      </span>
      {compact ? null : (
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badgeTone(
              cita.estado,
            )}`}
          >
            {cita.estado === "pendiente" ? "⏱" : cita.estado === "confirmada" ? "✓" : "●"}
            {badgeLabel(cita.estado)}
          </span>
          {tutor ? (
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] text-stone-500">
              <IconUser className="h-3 w-3 shrink-0" />
              Tutor: {tutor}
            </span>
          ) : null}
        </span>
      )}
    </button>
  );
}

function EsperaRow({
  cita,
  desde,
  horario = null,
  estado,
  estadoClassName = "text-slate-400",
  onSelect,
}) {
  const mascota = cita.clinica_pacientes?.nombre || "Paciente";
  const extra = especieCorta(cita.clinica_pacientes);
  const tutor = cita.clinica_clientes?.nombre_completo || "";
  const motivo = cita.clinica_servicios?.nombre || cita.motivo || "";
  const vet = cita.clinica_veterinarios?.nombre || "";
  const detalle = [motivo, vet].filter(Boolean).join(" · ");
  const mins = minutosDesde(desde);

  return (
    <button
      type="button"
      onClick={() => onSelect(cita)}
      className="flex w-full items-start justify-between gap-3 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-slate-800">
          <span className="font-semibold">{mascota}</span>
          {extra ? <span className="text-slate-500"> · {extra}</span> : null}
          <span className={estadoClassName}> · {estado}</span>
        </span>
        {horario ? (
          <span className="mt-0.5 block truncate text-xs font-medium text-slate-700">
            {formatDateTime(horario)}
          </span>
        ) : null}
        {detalle ? (
          <span className="mt-0.5 block truncate text-xs text-slate-500">{detalle}</span>
        ) : null}
        {tutor ? (
          <span className="mt-1 flex min-w-0 items-center gap-1 text-[11px] text-slate-500">
            <IconUser className="h-3 w-3 shrink-0" />
            <span className="truncate">Tutor: {tutor}</span>
          </span>
        ) : null}
      </span>
      {mins != null ? (
        <span className="shrink-0 text-xs tabular-nums text-slate-400">{mins} min</span>
      ) : null}
    </button>
  );
}

function normalizarBusqueda(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function VetIcon({ emoji }) {
  return (
    <span aria-hidden className="inline-flex w-5 shrink-0 items-center justify-center">
      {emoji || <span className="size-2 rounded-full bg-[#f37021]" />}
    </span>
  );
}

function VetSelector({ vets, vetId, onVetChange }) {
  const listId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const searchRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const opciones = useMemo(
    () =>
      (vets || []).map((v, idx) => ({
        id: v.id,
        nombre: v.nombre,
        emoji: VET_EMOJIS[idx % VET_EMOJIS.length],
      })),
    [vets],
  );
  const todos = { id: "", nombre: "Todos los vets", emoji: null };
  const seleccionado = opciones.find((o) => o.id === vetId) || todos;
  const q = normalizarBusqueda(query);
  const resultados = q
    ? opciones.filter((o) => normalizarBusqueda(o.nombre).includes(q))
    : opciones;

  useEffect(() => {
    if (!open) return undefined;
    searchRef.current?.focus({ preventScroll: true });
    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function cerrar() {
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function elegir(id) {
    cerrar();
    if (id !== (vetId || "")) onVetChange(id);
  }

  function renderOpcion(opcion) {
    const activa = opcion.id === seleccionado.id;
    return (
      <li key={opcion.id || "todos"} role="none">
        <button
          type="button"
          role="option"
          aria-selected={activa}
          onClick={() => elegir(opcion.id)}
          className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm transition ${
            activa
              ? "bg-[#fff4eb] font-medium text-slate-900"
              : "text-slate-700 hover:bg-slate-50"
          }`}
        >
          <VetIcon emoji={opcion.emoji} />
          <span className="min-w-0 flex-1 truncate">{opcion.nombre}</span>
          {activa ? <IconCheck className="h-4 w-4 shrink-0 text-[#f37021]" /> : null}
        </button>
      </li>
    );
  }

  return (
    <div
      ref={rootRef}
      className="relative z-20 sm:max-w-sm"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          cerrar();
        }
      }}
      onBlur={(e) => {
        if (open && e.relatedTarget && !rootRef.current?.contains(e.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Filtrar por veterinario: ${seleccionado.nombre}`}
        onClick={() => {
          setQuery("");
          setOpen((v) => !v);
        }}
        className={`flex h-10 w-full items-center gap-2 rounded-xl border bg-white px-3 text-left text-sm font-medium text-slate-800 shadow-sm transition ${
          open || vetId ? "border-[#f37021]" : "border-slate-200"
        }`}
      >
        <VetIcon emoji={seleccionado.emoji} />
        <span className="min-w-0 flex-1 truncate">{seleccionado.nombre}</span>
        <IconChevronRight
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            open ? "-rotate-90" : "rotate-90"
          }`}
        />
      </button>

      {open ? (
        <div className="absolute inset-x-0 top-full mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="relative border-b border-slate-100 p-2">
            <span className="pointer-events-none absolute inset-y-0 left-4.5 flex items-center text-slate-400">
              <IconSearch className="h-4 w-4" />
            </span>
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && q && resultados[0]) {
                  e.preventDefault();
                  elegir(resultados[0].id);
                }
              }}
              placeholder="Buscar vet…"
              aria-label="Buscar vet"
              autoComplete="off"
              enterKeyHint="search"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-base text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#f37021]/50 sm:text-sm"
            />
          </div>
          <ul id={listId} role="listbox" aria-label="Veterinarios" className="max-h-64 overflow-y-auto overscroll-contain py-1">
            {renderOpcion(todos)}
            {resultados.map(renderOpcion)}
            {q && resultados.length === 0 ? (
              <li role="none" className="px-3 py-2.5 text-sm text-slate-400">
                No se encontraron vets
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export default function AgendaCompacta({
  tabActiva,
  onTabChange,
  vets,
  vetId,
  onVetChange,
  vistaTurnos,
  onVistaChange,
  weekDays,
  days,
  selectedDay,
  onSelectDay,
  onShift,
  monthAnchor,
  citasFiltradas,
  timeAxis,
  loading,
  sinHorariosConfigurados,
  pendientesFiltrados,
  walkIns,
  enSala,
  busquedaTurno,
  onBusquedaChange,
  onBuscarSubmit,
  estadosFiltro,
  onToggleEstado,
  onClearEstados,
  estadosDisponibles,
  onSelectCita,
  onNuevoTurno,
  onNuevoWalkIn,
  onOpenSlot,
  readOnly,
}) {
  const [showSearch, setShowSearch] = useState(false);
  const [showFiltros, setShowFiltros] = useState(false);

  const todayKey = toDateKey(new Date());
  const selectedKey = toDateKey(selectedDay);
  const stripDays = weekDays?.length ? weekDays : days;
  const monthLabel = `${MONTHS[monthAnchor.getMonth()]} ${monthAnchor.getFullYear()}`;

  const citasDelDia = useMemo(() => {
    return (citasFiltradas || [])
      .filter((c) => citaDateKey(c) === selectedKey)
      .sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  }, [citasFiltradas, selectedKey]);

  const ejeDia = useMemo(() => {
    if (timeAxis?.length) return timeAxis;
    return [];
  }, [timeAxis]);

  const horasDia = useMemo(() => {
    const hours = new Set();
    for (const t of ejeDia) hours.add(`${String(t).slice(0, 2)}:00`);
    for (const cita of citasDelDia) {
      const label = citaTimeLabel(cita);
      if (label) hours.add(`${label.slice(0, 2)}:00`);
    }
    return [...hours].sort();
  }, [ejeDia, citasDelDia]);

  function citasEnHora(hora) {
    const start = parseMinutes(hora);
    return citasDelDia.filter((cita) => {
      const mins = parseMinutes(citaTimeLabel(cita));
      return mins >= start && mins < start + 60;
    });
  }

  function slotDeHora(hora) {
    const start = parseMinutes(hora);
    return (
      ejeDia.find((t) => {
        const mins = parseMinutes(t);
        return mins >= start && mins < start + 60;
      }) || hora
    );
  }

  function horaAbierta(hora) {
    const start = parseMinutes(hora);
    return ejeDia.some((t) => {
      const mins = parseMinutes(t);
      return mins >= start && mins < start + 60;
    });
  }

  const citasPorDia = useMemo(() => {
    const map = new Map();
    for (const cita of citasFiltradas || []) {
      const key = citaDateKey(cita);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(cita);
    }
    for (const list of map.values()) {
      list.sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
    }
    return map;
  }, [citasFiltradas]);

  const monthDays = useMemo(() => monthGridDays(monthAnchor), [monthAnchor]);

  return (
    <div className={`relative space-y-3 ${tabActiva === "turnos" ? "pb-24" : ""}`}>
      <div className="flex items-center gap-1.5">
        <h2 className="text-[22px] font-semibold tracking-tight text-slate-900">
          Turnos y Agenda
        </h2>
        <HelpHint text="Tocá un turno o a alguien de la lista de espera para ver el detalle. En un horario libre podés cargar un turno nuevo." />
      </div>

      <div role="tablist" aria-label="Agenda" className="flex gap-1 border-b border-slate-200">
        {[
          { id: "turnos", label: "Lista de turnos" },
          { id: "espera", label: "Lista de espera", count: walkIns.length },
        ].map(({ id, label, count }) => {
          const active = tabActiva === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`agenda-tab-${id}`}
              aria-selected={active}
              aria-controls={`agenda-panel-${id}`}
              onClick={() => onTabChange(id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition sm:px-4 ${
                active
                  ? "border-[#f37021] text-[#f37021]"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {label}
              {count ? (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white">
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {tabActiva === "turnos" ? (
      <div
        role="tabpanel"
        id="agenda-panel-turnos"
        aria-labelledby="agenda-tab-turnos"
        className="space-y-3"
      >
      <VetSelector vets={vets} vetId={vetId} onVetChange={onVetChange} />

      <div className="relative flex items-center gap-2">
        <div className="flex min-w-0 flex-1 rounded-full bg-slate-100 p-1">
          {[
            { id: "hoy", label: "Hoy" },
            { id: "semana", label: "Esta semana" },
            { id: "mensual", label: "Mensual" },
          ].map(({ id, label }) => {
            const active = vistaTurnos === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onVistaChange(id)}
                className={`flex-1 whitespace-nowrap rounded-full px-1.5 py-1.5 text-[12px] font-medium transition sm:text-[13px] ${
                  active
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-label="Buscar turno"
          onClick={() => {
            setShowSearch((v) => !v);
            setShowFiltros(false);
          }}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-white ${
            showSearch || busquedaTurno
              ? "border-[#f37021] text-[#f37021]"
              : "border-slate-200 text-slate-500"
          }`}
        >
          <IconSearch className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Filtros por estado"
          aria-expanded={showFiltros}
          onClick={() => {
            setShowFiltros((v) => !v);
            setShowSearch(false);
          }}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-white ${
            estadosFiltro.length || showFiltros
              ? "border-[#f37021] text-[#f37021]"
              : "border-slate-200 text-slate-500"
          }`}
        >
          <IconFilter className="h-4 w-4" />
        </button>
      </div>

      {showSearch ? (
        <form
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            onBuscarSubmit?.();
          }}
        >
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
            <IconSearch className="h-4 w-4" />
          </span>
          <input
            type="search"
            value={busquedaTurno}
            onChange={(e) => onBusquedaChange(e.target.value)}
            placeholder="Mascota, tutor, vet…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#f37021]/50 focus:ring-4 focus:ring-[#f37021]/10"
            enterKeyHint="search"
          />
        </form>
      ) : null}

      {showFiltros ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Estado del turno
          </p>
          <ul className="mt-2 grid grid-cols-2 gap-1.5">
            {(estadosDisponibles || []).map((estado) => {
              const checked = estadosFiltro.includes(estado.id);
              return (
                <li key={estado.id}>
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-[#f37021] focus:ring-[#f37021]"
                      checked={checked}
                      onChange={() => onToggleEstado(estado.id)}
                    />
                    {estado.label}
                  </label>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="mt-3 text-xs font-medium text-[#f37021]"
            onClick={onClearEstados}
          >
            Limpiar filtros
          </button>
        </div>
      ) : null}

      {pendientesFiltrados.length > 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3">
          <p className="text-sm font-semibold text-amber-950">
            {pendientesFiltrados.length} turno
            {pendientesFiltrados.length === 1 ? "" : "s"} por confirmar
          </p>
          <ul className="mt-2 space-y-1.5">
            {pendientesFiltrados.slice(0, 4).map((cita) => (
              <li key={cita.id}>
                <button
                  type="button"
                  className="w-full rounded-xl bg-white/80 px-3 py-2 text-left text-sm text-amber-950"
                  onClick={() => onSelectCita(cita)}
                >
                  <span className="font-medium">
                    {cita.clinica_pacientes?.nombre || "Paciente"}
                  </span>
                  <span className="mt-0.5 block text-xs text-amber-900/80">
                    {cita.inicio ? formatDateTime(cita.inicio) : "Sin horario"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {vistaTurnos !== "mensual" ? (
            <div
              className="grid gap-1 px-2 pt-3"
              style={{
                gridTemplateColumns: `repeat(${Math.max(stripDays.length, 1)}, minmax(0, 1fr))`,
              }}
            >
              {stripDays.map((day) => {
                const key = toDateKey(day);
                const selected = key === selectedKey;
                const isToday = key === todayKey;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectDay(day)}
                    className="flex flex-col items-center gap-1 py-1"
                  >
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wide ${
                        selected || isToday ? "text-[#f37021]" : "text-slate-400"
                      }`}
                    >
                      {DAY_SHORT[day.getDay()]}
                    </span>
                    <span
                      className={`grid size-9 place-items-center rounded-full text-sm font-semibold tabular-nums ${
                        selected
                          ? "bg-[#f37021] text-white shadow-sm"
                          : isToday
                            ? "text-[#f37021]"
                            : "text-slate-800"
                      }`}
                    >
                      {pad2(day.getDate())}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="mt-2 flex items-center justify-between px-3 pb-2">
            <button
              type="button"
              aria-label={vistaTurnos === "mensual" ? "Mes anterior" : "Semana anterior"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50"
              onClick={() => onShift(-1)}
            >
              ‹
            </button>
            <p className="text-sm font-semibold text-slate-800">{monthLabel}</p>
            <button
              type="button"
              aria-label={vistaTurnos === "mensual" ? "Mes siguiente" : "Semana siguiente"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50"
              onClick={() => onShift(1)}
            >
              ›
            </button>
          </div>

          {loading ? (
            <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
              Cargando…
            </p>
          ) : null}

          {loading ? null : sinHorariosConfigurados ? (
            <p className="border-t border-slate-100 px-4 py-8 text-center text-sm text-slate-600">
              No hay horarios de atención cargados. Configuralos en Configuración → Perfil
              para ver el calendario.
            </p>
          ) : vistaTurnos === "mensual" ? (
            <div className="border-t border-slate-100 px-2 pb-3">
              <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                  <span key={d} className="py-1">
                    {d}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-1">
                {monthDays.map((day) => {
                  const key = toDateKey(day);
                  const inMonth = day.getMonth() === monthAnchor.getMonth();
                  const selected = key === selectedKey;
                  const isToday = key === todayKey;
                  const count = (citasPorDia.get(key) || []).length;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onSelectDay(day, { goHoy: true })}
                      className={`flex flex-col items-center rounded-xl py-1.5 ${
                        inMonth ? "text-slate-800" : "text-slate-300"
                      }`}
                    >
                      <span
                        className={`grid size-8 place-items-center rounded-full text-sm tabular-nums ${
                          selected
                            ? "bg-[#f37021] font-semibold text-white"
                            : isToday
                              ? "font-semibold text-[#f37021]"
                              : ""
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      <span className="mt-0.5 flex h-1.5 items-center justify-center gap-0.5">
                        {count > 0
                          ? Array.from({ length: Math.min(3, count) }).map((_, i) => (
                              <span
                                key={i}
                                className={`size-1 rounded-full ${
                                  selected ? "bg-[#f37021]" : "bg-slate-400"
                                }`}
                              />
                            ))
                          : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : vistaTurnos === "semana" ? (
            <div className="space-y-3 border-t border-slate-100 px-3 py-3">
              {stripDays.map((day) => {
                const key = toDateKey(day);
                const list = citasPorDia.get(key) || [];
                return (
                  <div key={key}>
                    <button
                      type="button"
                      onClick={() => onSelectDay(day, { goHoy: true })}
                      className="mb-1.5 flex items-center gap-2 text-left"
                    >
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {DAY_NAMES[day.getDay()]} {pad2(day.getDate())}
                      </span>
                      {key === todayKey ? (
                        <span className="rounded-full bg-[#fff4eb] px-1.5 py-0.5 text-[10px] font-semibold text-[#f37021]">
                          Hoy
                        </span>
                      ) : null}
                    </button>
                    {list.length === 0 ? (
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-400">
                        Sin turnos
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {list.map((cita) => (
                          <li key={cita.id}>
                            <CitaCard cita={cita} onSelect={onSelectCita} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          ) : horasDia.length === 0 ? (
            <p className="border-t border-slate-100 px-4 py-8 text-center text-sm text-slate-600">
              Este día no hay horarios de atención.
            </p>
          ) : (
            <div className="relative border-t border-slate-100">
              {horasDia.map((hora) => {
                const cellCitas = citasEnHora(hora);
                const abierto = horaAbierta(hora);
                const slot = slotDeHora(hora);
                return (
                  <div
                    key={hora}
                    className="grid grid-cols-[48px_minmax(0,1fr)]"
                    style={{ minHeight: ROW_PX + 16 }}
                  >
                    <div className="relative pr-1.5 text-right">
                      <span className="absolute right-1.5 top-0 -translate-y-1/2 bg-white px-0.5 text-[11px] font-medium tabular-nums text-slate-400">
                        {hora}
                      </span>
                    </div>
                    <div
                      className={`relative border-l border-t border-slate-200 ${
                        abierto ? "bg-white" : "bg-slate-50/80"
                      }`}
                    >
                      {cellCitas.length > 0 ? (
                        <div className="relative z-[1] flex flex-col gap-1.5 px-1.5 py-1.5">
                          {cellCitas.map((cita) => (
                            <CitaCard key={cita.id} cita={cita} onSelect={onSelectCita} />
                          ))}
                        </div>
                      ) : abierto && !readOnly ? (
                        <button
                          type="button"
                          className="absolute inset-0"
                          aria-label={`Nuevo turno ${slot}`}
                          onClick={() => onOpenSlot(selectedDay, slot)}
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-3 py-2.5 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-amber-400" /> A confirmar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#f37021]" /> Confirmado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-violet-500" /> En sala / Espera
            </span>
          </div>
        </section>
      </div>
      ) : (
        <section
          role="tabpanel"
          id="agenda-panel-espera"
          aria-labelledby="agenda-tab-espera"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 px-3.5 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">En espera</h3>
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                {walkIns.length}
              </span>
            </div>
            {readOnly ? null : (
              <button
                type="button"
                onClick={onNuevoWalkIn}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm"
              >
                <IconPlus className="size-3.5" />
                Agregar a sala
              </button>
            )}
          </div>
          <div className="border-t border-slate-100 px-3.5 py-2">
            {loading ? (
              <p className="py-4 text-sm text-slate-500">Cargando…</p>
            ) : walkIns.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                Nadie en lista de espera por ahora.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {walkIns.map((cita) => (
                  <li key={cita.id}>
                    <EsperaRow
                      cita={cita}
                      desde={cita.creado_en}
                      horario={cita.inicio}
                      estado="Esperando"
                      onSelect={onSelectCita}
                    />
                  </li>
                ))}
              </ul>
            )}

            {!loading && enSala.length > 0 ? (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  En sala ({enSala.length})
                </p>
                <ul className="divide-y divide-slate-100">
                  {enSala.map((cita) => (
                    <li key={cita.id}>
                      <EsperaRow
                        cita={cita}
                        desde={cita.inicio || cita.creado_en}
                        estado="En sala"
                        estadoClassName="text-violet-600"
                        onSelect={onSelectCita}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
      )}

      {readOnly || tabActiva !== "turnos" ? null : (
        <button
          type="button"
          onClick={onNuevoTurno}
          className="fixed bottom-5 right-4 z-40 inline-flex h-12 items-center gap-1.5 rounded-full bg-[#f37021] px-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/30"
        >
          <IconPlus className="h-5 w-5" />
          Nuevo turno
        </button>
      )}
    </div>
  );
}
