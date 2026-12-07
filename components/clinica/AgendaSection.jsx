"use client";

import { useEffect, useMemo, useState } from "react";

import CitaForm from "@/components/clinica/CitaForm";
import {
  IconCalendar,
  IconFilter,
  IconList,
  IconSearch,
} from "@/components/clinica/v3/icons";
import {
  cardClass,
  EstadoBadge,
  formatDate,
  formatDateTime,
  primaryBtnClass,
} from "@/components/clinica/ui";
import {
  addDaysISO,
  cambiarEstadoCita,
  endOfDayISO,
  esCitaPasada,
  etiquetaEstado,
  liberarHorarioCitaCancelada,
  listarCitasPendientes,
  listarCitasRango,
  listarClientes,
  listarEspera,
  listarPacientes,
  listarVeterinarios,
  startOfDayISO,
} from "@/lib/chapitas/clinicaOps";
import { listarHorarios, listarServiciosActivos } from "@/lib/chapitas/clinicas";
import { horariosDeVeterinario } from "@/lib/chapitas/tutorPortal";
import { confirmAccion } from "@/lib/confirmAction";

const SLOT_MINUTES = 30;
const ROW_PX = 72;
const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function startOfWeekMonday(date = new Date()) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay(); // 0 domingo
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function weekDaysFrom(monday) {
  return Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i));
}

function parseMinutes(value) {
  const raw = String(value || "").slice(0, 5);
  const [h, m] = raw.split(":").map(Number);
  return h * 60 + (m || 0);
}

function minutesToLabel(mins) {
  return `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
}

function citaTimeLabel(cita) {
  if (!cita?.inicio) return null;
  const d = new Date(cita.inicio);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function citaDateKey(cita) {
  if (!cita?.inicio) return null;
  return toDateKey(new Date(cita.inicio));
}

function buildTimeAxis(horarios) {
  let min = 8 * 60;
  let max = 20 * 60;
  for (const h of horarios || []) {
    if (h.activo === false) continue;
    min = Math.min(min, parseMinutes(h.hora_inicio));
    max = Math.max(max, parseMinutes(h.hora_fin));
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    min = 8 * 60;
    max = 20 * 60;
  }
  const rows = [];
  for (let t = min; t < max; t += SLOT_MINUTES) rows.push(minutesToLabel(t));
  return rows;
}

function slotTone(estado) {
  if (estado === "pendiente") {
    return "border-yellow-300 bg-yellow-50 text-yellow-950 hover:bg-yellow-100";
  }
  if (estado === "confirmada") {
    return "border-orange-200 bg-[#fff4eb] text-stone-800 hover:bg-[#ffe8d6]";
  }
  if (estado === "en_espera" || estado === "en_atencion") {
    return "border-violet-200 bg-violet-50 text-violet-950";
  }
  if (estado === "finalizada") {
    return "border-stone-200 bg-stone-50 text-stone-600";
  }
  if (estado === "cancelada" || estado === "no_asistio") {
    return "border-stone-200 bg-stone-50 text-stone-400 line-through";
  }
  return "border-stone-200 bg-white text-stone-800";
}

function statusDotClass(estado) {
  if (estado === "pendiente") return "bg-yellow-400";
  if (estado === "confirmada") return "bg-orange-400";
  if (estado === "en_espera" || estado === "en_atencion") return "bg-violet-400";
  if (estado === "finalizada") return "bg-stone-400";
  if (estado === "cancelada" || estado === "no_asistio") return "bg-stone-300";
  return "bg-emerald-500";
}

function formatVetLabel(nombre) {
  const raw = String(nombre || "").trim();
  if (!raw) return "Sin vet";
  if (/^(dr\.?|dra\.?)\b/i.test(raw)) return raw;
  return raw;
}

function citaRangeLabel(cita) {
  if (!cita?.inicio) return "";
  const start = new Date(cita.inicio);
  const end = cita.fin
    ? new Date(cita.fin)
    : new Date(start.getTime() + SLOT_MINUTES * 60 * 1000);
  return `${pad2(start.getHours())}:${pad2(start.getMinutes())} - ${pad2(end.getHours())}:${pad2(end.getMinutes())}`;
}

function isHourMark(time) {
  return parseMinutes(time) % 60 === 0;
}

function citaSlotSpan(cita) {
  if (!cita?.inicio) return 1;
  const start = new Date(cita.inicio).getTime();
  const end = cita.fin
    ? new Date(cita.fin).getTime()
    : start + SLOT_MINUTES * 60 * 1000;
  const mins = Math.max(SLOT_MINUTES, Math.round((end - start) / 60000));
  return Math.max(1, Math.round(mins / SLOT_MINUTES));
}

const STACK_CARD_PX = 58;

export default function AgendaSection({
  clinicaId,
  focusPendientes = false,
  onFocusPendientesConsumed,
  onConsultaCreada,
  compactHeader = false,
}) {
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday());
  const [vetId, setVetId] = useState("");
  const [vets, setVets] = useState([]);
  const [horarios, setHorarios] = useState([]);
  const [citas, setCitas] = useState([]);
  const [pendientes, setPendientes] = useState([]);
  const [espera, setEspera] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedCita, setSelectedCita] = useState(null);
  const [defaultDay, setDefaultDay] = useState(() => new Date());
  const [vistaTurnos, setVistaTurnos] = useState("todos"); // todos | hoy | semana
  const [busquedaTurno, setBusquedaTurno] = useState("");
  const [vetAsignarId, setVetAsignarId] = useState("");

  const days = useMemo(() => weekDaysFrom(weekStart), [weekStart]);
  const weekLabel = useMemo(() => {
    const from = days[0];
    const to = days[6];
    const ddmm = (d) => formatDate(d).slice(0, 5);
    return `${ddmm(from)} – ${ddmm(to)}`;
  }, [days]);

  const horariosFiltrados = useMemo(() => {
    if (!vetId) {
      const propios = (horarios || []).filter((h) => h.veterinario_id);
      if (propios.length) return propios;
      return (horarios || []).filter((h) => !h.veterinario_id);
    }
    return horariosDeVeterinario(horarios, vetId);
  }, [horarios, vetId]);

  const timeAxis = useMemo(() => buildTimeAxis(horariosFiltrados.length ? horariosFiltrados : horarios), [
    horarios,
    horariosFiltrados,
  ]);

  const citasByDayTime = useMemo(() => {
    const map = new Map();
    for (const cita of citas) {
      const dayKey = citaDateKey(cita);
      const time = citaTimeLabel(cita);
      if (!dayKey || !time) continue;
      const key = `${dayKey}|${time}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(cita);
    }
    return map;
  }, [citas]);

  async function reload(currentWeekStart = weekStart, currentVet = vetId) {
    setLoading(true);
    setError("");
    try {
      const weekEnd = addDaysISO(currentWeekStart, 6);
      const [v, h, c, e, p, cl, s, pend] = await Promise.all([
        listarVeterinarios(clinicaId),
        listarHorarios(clinicaId),
        listarCitasRango(
          clinicaId,
          startOfDayISO(currentWeekStart),
          endOfDayISO(weekEnd),
          currentVet || undefined,
        ),
        listarEspera(clinicaId),
        listarPacientes(clinicaId),
        listarClientes(clinicaId),
        listarServiciosActivos(clinicaId),
        listarCitasPendientes(clinicaId),
      ]);
      setVets(v.filter((vet) => vet.activo !== false));
      setHorarios(h);
      setCitas(c);
      setEspera(e);
      setPacientes(p);
      setClientes(cl);
      setServicios(s);
      // Sin vet (según disponibilidad con varios) siempre visible para que la clínica asigne.
      setPendientes(
        currentVet
          ? pend.filter((x) => !x.veterinario_id || x.veterinario_id === currentVet)
          : pend,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la agenda.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  useEffect(() => {
    if (!focusPendientes) return;
    let cancelled = false;
    (async () => {
      try {
        const pend = await listarCitasPendientes(clinicaId);
        if (cancelled) return;
        const first = pend.find((c) => c.inicio) || pend[0] || null;
        if (first?.inicio) {
          const target = startOfWeekMonday(new Date(first.inicio));
          setWeekStart(target);
          await reload(target, vetId);
        } else {
          await reload(weekStart, vetId);
        }
        if (cancelled) return;
        setSelectedCita(first);
        requestAnimationFrame(() => {
          document.getElementById("cita-seleccionada")?.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
          });
        });
      } catch {
        /* ignore */
      } finally {
        onFocusPendientesConsumed?.();
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPendientes, clinicaId]);

  function shiftWeek(deltaWeeks) {
    const next = addDaysISO(weekStart, deltaWeeks * 7);
    setWeekStart(next);
    reload(next, vetId);
  }

  async function onEstado(id, estado, { veterinarioId } = {}) {
    try {
      const result = await cambiarEstadoCita(id, estado, { veterinarioId });
      setSelectedCita(null);
      setVetAsignarId("");
      setError("");
      const consultaId = result?.consulta_creada?.id || null;
      if (estado === "finalizada" && consultaId) {
        setMessage("Turno realizado. Abriendo la historia clínica…");
        await reload();
        onConsultaCreada?.(consultaId);
        return;
      }
      setMessage(
        estado === "cancelada"
          ? "Turno cancelado. Podés aceptar la cancelación para liberar el horario."
          : estado === "confirmada"
            ? "Turno confirmado."
            : "",
      );
      await reload();
    } catch (err) {
      setMessage("");
      setError(err instanceof Error ? err.message : "No se pudo cambiar el estado.");
    }
  }

  async function onConfirmarCita(cita) {
    if (!cita?.id) return;
    if (!cita.veterinario_id) {
      if (!vetAsignarId) {
        setError("Elegí un veterinario para confirmar este turno.");
        return;
      }
      await onEstado(cita.id, "confirmada", { veterinarioId: vetAsignarId });
      return;
    }
    await onEstado(cita.id, "confirmada");
  }

  async function onAceptarCancelacion(cita) {
    if (!cita?.id) return;
    if (
      !(await confirmAccion(
        "¿Aceptar la cancelación y liberar el horario? Vas a poder cargar otro turno en ese horario.",
      ))
    ) {
      return;
    }
    try {
      await liberarHorarioCitaCancelada(cita.id);
      setSelectedCita(null);
      setError("");
      setMessage("Horario liberado. Ya podés cargar un nuevo turno en ese horario.");
      await reload();
    } catch (err) {
      setMessage("");
      setError(err instanceof Error ? err.message : "No se pudo liberar el horario.");
    }
  }

  function selectCita(cita) {
    setSelectedCita(cita);
    setVetAsignarId(cita?.veterinario_id || "");
    setError("");
    if (cita?.inicio) {
      const monday = startOfWeekMonday(new Date(cita.inicio));
      if (toDateKey(monday) !== toDateKey(weekStart)) {
        setWeekStart(monday);
        reload(monday, vetId);
      }
    }
    requestAnimationFrame(() => {
      document.getElementById("cita-seleccionada")?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
  }

  function openReprogramar(cita) {
    if (!cita?.id) {
      setError("No se pudo abrir la reprogramación (turno sin id).");
      return;
    }
    setSelectedCita(cita);
    // Reprogramar desde clínica = actualizar la misma cita (no crear otra).
    // Si venía “A confirmar”, el nuevo horario queda confirmado.
    setEditing({
      ...cita,
      estado: cita.estado === "pendiente" ? "confirmada" : cita.estado,
    });
    setDefaultDay(cita?.inicio ? new Date(cita.inicio) : new Date());
    setShowForm(true);
    requestAnimationFrame(() => {
      document.getElementById("agenda-cita-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function openNewAt(day, timeLabel) {
    const start = new Date(day);
    const [hh, mm] = timeLabel.split(":").map(Number);
    start.setHours(hh, mm, 0, 0);
    const end = new Date(start.getTime() + SLOT_MINUTES * 60 * 1000);
    setDefaultDay(new Date(day));
    setEditing({
      inicio: start.toISOString(),
      fin: end.toISOString(),
      veterinario_id: vetId || "",
      estado: "confirmada",
    });
    setSelectedCita(null);
    setShowForm(true);
    requestAnimationFrame(() => {
      document.getElementById("agenda-cita-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  const todayKey = toDateKey(new Date());

  return (
    <div className="space-y-5">
      <div className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 shrink-0">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Turnos</h2>
            <p className="mt-1 text-sm text-slate-500">Calendario semanal de turnos</p>
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setVetId("");
                  setVistaTurnos("todos");
                  reload(weekStart, "");
                }}
                className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  !vetId
                    ? "border border-[#f37021] bg-white text-slate-800 shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                Todos los vets
              </button>
              {vets.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVetId(v.id);
                    setVistaTurnos("todos");
                    reload(weekStart, v.id);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                    vetId === v.id
                      ? "border border-[#f37021] bg-white text-slate-800 shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                  }`}
                >
                  {v.nombre}
                </button>
              ))}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:ml-2">
              <button
                type="button"
                aria-label="Semana anterior"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:border-stone-400"
                onClick={() => shiftWeek(-1)}
              >
                ←
              </button>
              <p className="min-w-[9.5rem] text-center text-sm font-medium tabular-nums text-slate-700">
                {weekLabel}
              </p>
              <button
                type="button"
                aria-label="Semana siguiente"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-stone-300 bg-white text-sm font-medium text-stone-700 hover:border-stone-400"
                onClick={() => shiftWeek(1)}
              >
                →
              </button>
              <button
                type="button"
                className={`${primaryBtnClass} shadow-sm`}
                onClick={() => {
                  setEditing(null);
                  setDefaultDay(new Date());
                  setShowForm(true);
                }}
              >
                + Nuevo turno
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-3">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: "todos", label: "Todos", Icon: IconList },
              { id: "hoy", label: "Hoy", Icon: IconCalendar },
              { id: "semana", label: "Esta semana", Icon: IconCalendar },
            ].map(({ id, label, Icon }) => {
              const active = vistaTurnos === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setVistaTurnos(id);
                    if (id === "hoy" || id === "semana") {
                      const monday = startOfWeekMonday(new Date());
                      setWeekStart(monday);
                      reload(monday, vetId);
                      if (id === "hoy") setDefaultDay(new Date());
                    }
                    if (id === "todos") {
                      setVetId("");
                      reload(weekStart, "");
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <IconSearch className="h-4 w-4" />
              </span>
              <input
                type="search"
                value={busquedaTurno}
                onChange={(e) => setBusquedaTurno(e.target.value)}
                placeholder="Buscar turno..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#f37021]/50 focus:ring-4 focus:ring-[#f37021]/10"
              />
            </label>
            <button
              type="button"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
              aria-label="Filtros"
              title="Filtros"
            >
              <IconFilter className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {pendientes.length > 0 ? (
        <div className="rounded-2xl border border-yellow-300 bg-yellow-50 px-4 py-3">
          <p className="text-sm font-semibold text-yellow-950">
            {pendientes.length} turno{pendientes.length === 1 ? "" : "s"} por confirmar
          </p>
          <ul className="mt-2 space-y-2">
            {pendientes.slice(0, 5).map((cita) => (
              <li
                key={cita.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/70 px-3 py-2"
              >
                <button
                  type="button"
                  className="text-left text-sm text-yellow-950"
                  onClick={() => selectCita(cita)}
                >
                  <span className="font-medium">
                    {cita.clinica_pacientes?.nombre || "Paciente"} ·{" "}
                    {cita.inicio ? formatDateTime(cita.inicio) : "Sin horario"}
                  </span>
                  <span className="mt-0.5 block text-xs text-yellow-900/80">
                    Cliente: {cita.clinica_clientes?.nombre_completo || "—"}
                    {cita.clinica_veterinarios?.nombre
                      ? ` · Vet: ${cita.clinica_veterinarios.nombre}`
                      : " · Sin vet (elegí al confirmar)"}
                    {cita.motivo ? ` · ${cita.motivo}` : ""}
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="rounded-full bg-orange-500 px-3 py-1 text-xs font-medium text-white"
                    onClick={() => {
                      if (!cita.veterinario_id) {
                        selectCita(cita);
                        setError("Elegí el veterinario abajo y confirmá el turno.");
                        return;
                      }
                      onConfirmarCita(cita);
                    }}
                  >
                    {cita.veterinario_id ? "Confirmar" : "Asignar vet"}
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-aguara-orange/40 bg-white px-3 py-1 text-xs font-medium text-aguara-orange"
                    onClick={() => openReprogramar(cita)}
                  >
                    Reprogramar
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-stone-300 bg-white px-3 py-1 text-xs text-stone-600"
                    onClick={() => onEstado(cita.id, "cancelada")}
                  >
                    Cancelar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {selectedCita ? (
        <div id="cita-seleccionada" className={`${cardClass} border-aguara-orange/30`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-aguara-orange">
                Turno seleccionado
              </p>
              <p className="mt-1 font-semibold text-aguara-ink">
                {selectedCita.clinica_pacientes?.nombre || "Sin paciente"} ·{" "}
                {selectedCita.inicio ? formatDateTime(selectedCita.inicio) : "Sin horario"}
              </p>
              <p className="mt-1 text-sm text-stone-500">
                Cliente: {selectedCita.clinica_clientes?.nombre_completo || "—"}
                {" · "}
                Vet: {selectedCita.clinica_veterinarios?.nombre || "Sin vet"}
                {selectedCita.motivo ? ` · Motivo: ${selectedCita.motivo}` : ""}
              </p>
            </div>
            <EstadoBadge
              estado={selectedCita.estado}
              label={etiquetaEstado(selectedCita.estado)}
            />
          </div>
          {selectedCita.estado === "pendiente" && !selectedCita.veterinario_id ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
              <p className="text-sm font-medium text-amber-950">
                Turno según disponibilidad: asigná el veterinario
              </p>
              <select
                className="mt-2 h-10 w-full max-w-sm rounded-full border border-stone-300 bg-white px-3 text-sm text-stone-800"
                value={vetAsignarId}
                onChange={(e) => setVetAsignarId(e.target.value)}
              >
                <option value="">Elegir veterinario…</option>
                {vets.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                    {v.especialidad ? ` · ${v.especialidad}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {esCitaPasada(selectedCita) &&
          !["finalizada", "no_asistio", "cancelada"].includes(selectedCita.estado) ? (
            <p className="mt-2 text-sm text-amber-800">
              El horario ya pasó. Marcá <strong>Realizada</strong> o <strong>No asistió</strong>{" "}
              (o Cancelada) para que el tutor lo vea bien en su historial.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {selectedCita.estado === "pendiente" ? (
              <button
                type="button"
                className="rounded-full bg-orange-500 px-3 py-1.5 text-xs font-medium text-white"
                onClick={() => onConfirmarCita(selectedCita)}
              >
                Confirmar
              </button>
            ) : null}
            {["pendiente", "confirmada", "en_espera", "en_atencion", "lista_espera"].includes(
              selectedCita.estado,
            ) ? (
              <>
                <button
                  type="button"
                  className="rounded-full border border-aguara-orange/40 bg-white px-3 py-1.5 text-xs font-medium text-aguara-orange"
                  onClick={() => openReprogramar(selectedCita)}
                >
                  Reprogramar
                </button>
                <button
                  type="button"
                  className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
                  onClick={() => onEstado(selectedCita.id, "cancelada")}
                >
                  Cancelar
                </button>
              </>
            ) : null}
            {esCitaPasada(selectedCita) &&
            !["finalizada", "no_asistio", "cancelada"].includes(selectedCita.estado) ? (
              <>
                <button
                  type="button"
                  className="rounded-full border border-stone-200 px-3 py-1.5 text-xs text-stone-700"
                  onClick={() => onEstado(selectedCita.id, "finalizada")}
                >
                  Realizada
                </button>
                <button
                  type="button"
                  className="rounded-full border border-stone-200 px-3 py-1.5 text-xs text-stone-700"
                  onClick={() => onEstado(selectedCita.id, "no_asistio")}
                >
                  No asistió
                </button>
              </>
            ) : null}
            {["cancelada", "no_asistio"].includes(selectedCita.estado) ? (
              <button
                type="button"
                className="rounded-full bg-aguara-orange px-3 py-1.5 text-xs font-medium text-white"
                onClick={() => onAceptarCancelacion(selectedCita)}
              >
                Aceptar cancelación · liberar horario
              </button>
            ) : null}
            <button
              type="button"
              className="rounded-full border border-stone-200 px-2.5 py-1 text-xs text-stone-500"
              onClick={() => setSelectedCita(null)}
            >
              Cerrar
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-stone-500">
          Tocá un turno en el calendario o en la lista de pendientes para Confirmar, Cancelar o
          Reprogramar. Si está cancelado, aceptá la cancelación para liberar el horario.
        </p>
      )}

      {showForm ? (
        <div id="agenda-cita-form">
          <CitaForm
            key={editing?.id ? `edit-${editing.id}` : `new-${editing?.inicio || "cita"}`}
            clinicaId={clinicaId}
            pacientes={pacientes}
            clientes={clientes}
            vets={vets}
            servicios={servicios}
            citaId={editing?.id || null}
            omitirPendiente={!editing?.id}
            initial={
              editing?.id
                ? editing
                : { ...(editing || {}), estado: editing?.estado || "confirmada" }
            }
            defaultDay={defaultDay}
            onPacientesChange={setPacientes}
            onClientesChange={setClientes}
            onCancel={() => {
              setShowForm(false);
              setEditing(null);
            }}
            onSaved={async () => {
              const wasEdit = Boolean(editing?.id);
              setShowForm(false);
              setEditing(null);
              setSelectedCita(null);
              setMessage(wasEdit ? "Turno reprogramado." : "Turno creado.");
              await reload();
            }}
          />
        </div>
      ) : null}

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {loading ? (
          <div className="border-b border-stone-100 px-4 py-2 sm:px-5">
            <p className="text-sm text-stone-500">Cargando…</p>
          </div>
        ) : null}

        <div className="w-full overflow-x-auto">
          <div
            className="agenda-week-grid w-full min-w-0"
            style={{
              display: "grid",
              gridTemplateColumns: "52px repeat(7, minmax(120px, 1fr))",
            }}
          >
            <div className="sticky top-0 z-10 border-b border-stone-200 bg-white" />
            {days.map((day) => {
              const key = toDateKey(day);
              const isToday = key === todayKey;
              return (
                <div
                  key={key}
                  className="sticky top-0 z-10 min-w-0 border-b border-l border-stone-200 bg-white px-2 py-3 text-center"
                >
                  <p
                    className={`truncate text-sm font-semibold ${
                      isToday ? "text-aguara-orange" : "text-slate-800"
                    }`}
                  >
                    {DAY_NAMES[day.getDay()]}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {formatDate(day).slice(0, 5)}
                  </p>
                </div>
              );
            })}

            {timeAxis.map((time) => {
              const mins = parseMinutes(time);
              const hourRow = isHourMark(time);
              // Divisoria visible en cada media hora (:00→:30 y :30→siguiente hora).
              const rowBorder = hourRow
                ? "border-b border-stone-200"
                : "border-b border-stone-300";
              // Color intercalado cada media hora.
              const halfBand = Math.floor(mins / SLOT_MINUTES) % 2 === 1;
              const rowBg = halfBand ? "bg-slate-50" : "bg-white";
              const maxStack = Math.max(
                1,
                ...days.map((day) => (citasByDayTime.get(`${toDateKey(day)}|${time}`) || []).length),
              );
              const rowHeight =
                maxStack > 1 ? maxStack * STACK_CARD_PX + 6 : ROW_PX;

              return (
                <div key={`row-${time}`} className="contents">
                  <div
                    className={`${rowBorder} ${rowBg} px-1.5 text-right text-[11px] font-medium text-slate-400`}
                    style={{ height: rowHeight, paddingTop: hourRow ? 8 : 0 }}
                  >
                    {hourRow ? time : ""}
                  </div>
                  {days.map((day) => {
                    const dayKey = toDateKey(day);
                    const cellKey = `${dayKey}|${time}`;
                    const cellCitas = citasByDayTime.get(cellKey) || [];
                    const stacked = cellCitas.length > 1;

                    return (
                      <div
                        key={cellKey}
                        className={`relative border-l border-stone-200 ${rowBg} ${rowBorder}`}
                        style={{ height: rowHeight }}
                      >
                        {cellCitas.length > 0
                          ? stacked
                            ? (
                                <div className="absolute inset-x-1 top-1 z-[2] flex flex-col gap-1">
                                  {cellCitas.map((cita) => {
                                    const mascota = cita.clinica_pacientes?.nombre || "Turno";
                                    const tutor =
                                      cita.clinica_clientes?.nombre_completo || "";
                                    const titulo = tutor ? `${mascota} - ${tutor}` : mascota;
                                    const vet = formatVetLabel(cita.clinica_veterinarios?.nombre);
                                    const rango = citaRangeLabel(cita);
                                    return (
                                      <button
                                        key={cita.id}
                                        type="button"
                                        onClick={() => selectCita(cita)}
                                        className={`h-[54px] w-full shrink-0 overflow-hidden rounded-xl border px-2 py-1 text-left transition ${slotTone(
                                          cita.estado,
                                        )} ${
                                          selectedCita?.id === cita.id
                                            ? "ring-2 ring-aguara-orange"
                                            : ""
                                        }`}
                                        title={`${titulo} · ${vet} · ${rango}`}
                                      >
                                        <span className="flex items-start gap-1.5">
                                          <span
                                            className={`mt-1 size-2 shrink-0 rounded-full ${statusDotClass(
                                              cita.estado,
                                            )}`}
                                            aria-hidden
                                          />
                                          <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[11px] font-semibold leading-tight text-slate-800 sm:text-[12px]">
                                              {titulo}
                                            </span>
                                            <span className="mt-0.5 block truncate text-[10px] leading-tight text-slate-600 sm:text-[11px]">
                                              {vet}
                                            </span>
                                            <span className="mt-0.5 block truncate text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                                              {rango}
                                            </span>
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )
                            : cellCitas.map((cita) => {
                                const span = citaSlotSpan(cita);
                                const mascota = cita.clinica_pacientes?.nombre || "Turno";
                                const tutor =
                                  cita.clinica_clientes?.nombre_completo || "";
                                const titulo = tutor ? `${mascota} - ${tutor}` : mascota;
                                const vet = formatVetLabel(cita.clinica_veterinarios?.nombre);
                                const rango = citaRangeLabel(cita);
                                return (
                                  <button
                                    key={cita.id}
                                    type="button"
                                    onClick={() => selectCita(cita)}
                                    className={`absolute inset-x-1 top-1 z-[2] overflow-hidden rounded-xl border px-2 py-1.5 text-left transition ${slotTone(
                                      cita.estado,
                                    )} ${
                                      selectedCita?.id === cita.id
                                        ? "ring-2 ring-aguara-orange"
                                        : ""
                                    }`}
                                    style={{
                                      height: Math.max(ROW_PX - 8, span * ROW_PX - 8),
                                    }}
                                    title={`${titulo} · ${vet} · ${rango}`}
                                  >
                                    <span className="flex items-start gap-1.5">
                                      <span
                                        className={`mt-1 size-2 shrink-0 rounded-full ${statusDotClass(
                                          cita.estado,
                                        )}`}
                                        aria-hidden
                                      />
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[11px] font-semibold leading-tight text-slate-800 sm:text-[12px]">
                                          {titulo}
                                        </span>
                                        <span className="mt-0.5 block truncate text-[10px] leading-tight text-slate-600 sm:text-[11px]">
                                          {vet}
                                        </span>
                                        <span className="mt-0.5 block truncate text-[10px] leading-tight text-slate-500 sm:text-[11px]">
                                          {rango}
                                        </span>
                                      </span>
                                    </span>
                                  </button>
                                );
                              })
                          : (
                              <button
                                type="button"
                                onClick={() => openNewAt(day, time)}
                                className="absolute inset-0 bg-transparent hover:bg-slate-50/80"
                                aria-label={`Nuevo turno ${DAY_NAMES[day.getDay()]} ${formatDate(day).slice(0, 5)} ${time}`}
                              />
                            )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-stone-200 px-4 py-3 text-xs text-stone-600 sm:px-5">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-yellow-400" /> A confirmar
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-orange-400" /> Confirmado
          </span>
          <span className="inline-flex items-center gap-1.5 text-stone-400">
            Hacé clic en un turno para ver detalles
          </span>
        </div>
      </div>

      {compactHeader ? null : (
        <div className={cardClass}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-aguara-ink">Lista de espera</h3>
            <button
              type="button"
              className="text-sm text-aguara-orange"
              onClick={() => {
                setEditing({ estado: "lista_espera" });
                setShowForm(true);
              }}
            >
              + Agregar
            </button>
          </div>
          {espera.length === 0 ? (
            <p className="mt-4 text-sm text-stone-500">Vacía.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {espera.map((cita) => (
                <li key={cita.id} className="rounded-xl bg-aguara-cream/40 p-3">
                  <p className="font-medium text-aguara-ink">
                    {cita.clinica_pacientes?.nombre || "Sin paciente"}
                  </p>
                  <p className="text-sm text-stone-500">
                    {cita.clinica_clientes?.nombre_completo || "—"} · {etiquetaEstado(cita.estado)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="text-xs text-aguara-orange underline"
                      onClick={() => onEstado(cita.id, "en_espera")}
                    >
                      Pasar a espera
                    </button>
                    <button
                      type="button"
                      className="text-xs text-aguara-orange underline"
                      onClick={() => {
                        setEditing(cita);
                        setShowForm(true);
                      }}
                    >
                      Asignar turno
                    </button>
                    <button
                      type="button"
                      className="text-xs text-stone-500 underline"
                      onClick={() => onEstado(cita.id, "cancelada")}
                    >
                      Quitar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
