"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useMemo, useRef, useState } from "react";

import AgendaCompacta from "@/components/clinica/AgendaCompacta";
import CitaForm from "@/components/clinica/CitaForm";
import HistoriaClinicaTurnoField from "@/components/clinica/HistoriaClinicaTurnoField";
import { CargasPendientesCitaModal } from "@/components/clinica/VacunacionTurnoField";
import {
  IconCalendar,
  IconCheck,
  IconClock,
  IconFile,
  IconFilter,
  IconList,
  IconPlus,
  IconSearch,
  IconUser,
  IconX,
} from "@/components/panel/icons";
import { PanelAvatar, PanelModal } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";
import {
  EstadoBadge,
  formatDate,
  formatDateTime,
  formatTime,
} from "@/components/clinica/ui";
import {
  addDaysISO,
  CITA_ESTADOS,
  cambiarEstadoCita,
  endOfDayISO,
  esCitaPasada,
  etiquetaEstado,
  actualizarCita,
  crearConsulta,
  liberarHorarioCitaCancelada,
  etiquetaConsultaParaTurno,
  listarArchivosPorCitaId,
  listarCitasPendientes,
  listarCitasRango,
  listarClientes,
  listarConsultasParaVincularCita,
  listarEspera,
  listarOrdenesMedicasPaciente,
  listarPacientes,
  listarVeterinarios,
  obtenerConsultaPorCitaId,
  startOfDayISO,
  vincularConsultaACita,
} from "@/lib/chapitas/clinicaOps";
import {
  fechaHoraLocalDesdeValor,
  generarSlotsDeHorario,
  horariosAperturaClinica,
  horariosDeVeterinario,
  slotsVeterinarioEnClinica,
} from "@/lib/chapitas/agendaSlots";
import {
  filtrarVeterinariosPorServicio,
  listarHorarios,
  listarServiciosActivos,
} from "@/lib/chapitas/clinicas";
import { listarSlotsSegunDisponibilidad } from "@/lib/chapitas/tutorPortal";
import { useAgendaCompacta } from "@/lib/chapitas/useAgendaCompacta";
import { leerCargasPendientesCita } from "@/lib/chapitas/vacunacionTurno";
import { confirmAccion, confirmGuardar } from "@/lib/confirmAction";

const SLOT_MINUTES = 30;
/** Altura por media hora: alcanza para mascota + vet (~88px/hora). */
const ROW_PX = 44;
const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const DAY_SHORT = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];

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

function rangoCargaAgenda(weekMonday, compactMode, day) {
  const weekEnd = addDaysISO(weekMonday, 6);
  if (!compactMode) {
    return { desde: weekMonday, hasta: weekEnd };
  }
  const anchor = day || weekMonday;
  const monthStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12, 0, 0, 0);
  const monthEnd = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12, 0, 0, 0);
  const desde = weekMonday.getTime() < monthStart.getTime() ? weekMonday : monthStart;
  const hasta = weekEnd.getTime() > monthEnd.getTime() ? weekEnd : monthEnd;
  return { desde, hasta };
}

function parseMinutes(value) {
  const raw = String(value || "").slice(0, 5);
  const [h, m] = raw.split(":").map(Number);
  return h * 60 + (m || 0);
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

/** Horarios que definen la grilla: apertura del local, o agenda del vet / todos. */
function horariosParaCalendario(horarios, vetId) {
  const all = horarios || [];
  const apertura = horariosAperturaClinica(all);
  if (!vetId) {
    if (apertura.length) return apertura;
    return all.filter((h) => h.activo !== false);
  }
  return horariosDeVeterinario(all, vetId);
}

function slotsDelDiaEnCalendario(horarios, day, vetId) {
  const fechaISO = toDateKey(day);
  if (vetId) {
    return slotsVeterinarioEnClinica(horarios, fechaISO, vetId, SLOT_MINUTES);
  }
  const base = horariosParaCalendario(horarios, "");
  return generarSlotsDeHorario(base, fechaISO, SLOT_MINUTES);
}

function slotTone(estado) {
  // Bloques compactos con acento lateral (estilo Google Calendar).
  if (estado === "pendiente") {
    return "border border-yellow-200/80 border-l-[3px] border-l-yellow-500 bg-yellow-50 text-yellow-950 hover:bg-yellow-100/90";
  }
  if (estado === "confirmada") {
    return "border border-orange-200/70 border-l-[3px] border-l-[#f37021] bg-[#fff4eb] text-stone-800 hover:bg-[#ffe8d6]";
  }
  if (estado === "lista_espera") {
    return "border border-dashed border-violet-300 border-l-[3px] border-l-violet-500 bg-violet-50/80 text-violet-950 hover:bg-violet-100";
  }
  if (estado === "en_espera" || estado === "en_atencion") {
    return "border border-violet-200/80 border-l-[3px] border-l-violet-500 bg-violet-50 text-violet-950";
  }
  if (estado === "finalizada") {
    return "border border-stone-200 border-l-[3px] border-l-stone-400 bg-stone-50 text-stone-600";
  }
  if (estado === "cancelada" || estado === "no_asistio") {
    return "border border-stone-200 border-l-[3px] border-l-stone-300 bg-stone-50 text-stone-400 line-through";
  }
  return "border border-stone-200 border-l-[3px] border-l-emerald-500 bg-white text-stone-800";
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

function citaEsArrastrable(estado) {
  return [
    "pendiente",
    "confirmada",
    "en_espera",
    "en_atencion",
    "lista_espera",
    "cancelada",
    "no_asistio",
  ].includes(estado);
}

function citaCoincideBusqueda(cita, q) {
  const needle = String(q || "").trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    cita?.clinica_pacientes?.nombre,
    cita?.clinica_clientes?.nombre_completo,
    cita?.clinica_veterinarios?.nombre,
    cita?.clinica_servicios?.nombre,
    cita?.motivo,
    cita?.notas,
    etiquetaEstado(cita?.estado),
    cita?.estado,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

const ESTADOS_FILTRO_AGENDA = CITA_ESTADOS.filter((e) => e.id !== "lista_espera");

/** Al reprogramar, reabre el turno como confirmado si venía pendiente/cancelado/no asistió.
 *  Lista de espera: al asignar horario queda confirmado. */
function estadoAlReprogramar(estado) {
  if (["lista_espera", "pendiente", "cancelada", "no_asistio"].includes(estado)) {
    return "confirmada";
  }
  return estado;
}

function esWalkIn(cita) {
  return cita?.estado === "lista_espera";
}

function minutosEsperaWalkIn(cita) {
  if (!cita?.creado_en) return null;
  const start = new Date(cita.creado_en).getTime();
  if (Number.isNaN(start)) return null;
  return Math.max(0, Math.floor((Date.now() - start) / 60000));
}

function llegadaWalkInLabel(cita) {
  if (!cita?.creado_en) return "";
  try {
    const mins = minutosEsperaWalkIn(cita);
    const base = `Llegó: ${formatDateTime(cita.creado_en)}`;
    return mins == null ? base : `${base} · Espera: ${mins} min`;
  } catch {
    return "";
  }
}

function citaHorarioLabel(cita) {
  if (!cita?.inicio) {
    return esWalkIn(cita) ? "Sin horario asignado" : "Sin horario";
  }
  return `${formatDate(cita.inicio)} — ${formatTime(cita.inicio)} hs`;
}

function DetailRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      {Icon ? (
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-stone-100 text-stone-500">
          <Icon className="h-3.5 w-3.5" />
        </span>
      ) : null}
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-medium text-aguara-ink">{value || "—"}</p>
      </div>
    </div>
  );
}

const btnPrimaryClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-aguara-orange px-3.5 text-sm font-medium text-white hover:bg-aguara-orange-deep disabled:opacity-60";
const btnSecondaryClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 text-sm font-medium text-stone-700 hover:border-stone-400 disabled:opacity-60";
const btnAccentOutlineClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-aguara-orange/40 bg-white px-3.5 text-sm font-medium text-aguara-orange hover:bg-[#fff4eb] disabled:opacity-60";
const btnGhostLinkClass =
  "inline-flex items-center gap-1.5 text-sm font-medium text-aguara-orange hover:underline";


function IconGrip({ className = "size-4" }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      <circle cx="5" cy="3.5" r="1.1" />
      <circle cx="11" cy="3.5" r="1.1" />
      <circle cx="5" cy="8" r="1.1" />
      <circle cx="11" cy="8" r="1.1" />
      <circle cx="5" cy="12.5" r="1.1" />
      <circle cx="11" cy="12.5" r="1.1" />
    </svg>
  );
}

function citaDurationMs(cita) {
  if (!cita?.inicio) return SLOT_MINUTES * 60 * 1000;
  const start = new Date(cita.inicio).getTime();
  const end = cita.fin
    ? new Date(cita.fin).getTime()
    : start + SLOT_MINUTES * 60 * 1000;
  return Math.max(SLOT_MINUTES * 60 * 1000, end - start);
}

const DND_CITA_MIME = "application/x-aguara-cita-id";

function minutosAhora() {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}

/** Offset vertical de la línea “ahora” dentro del cuerpo del grid (bajo el header). */
function offsetAhoraEnEje(timeAxis) {
  if (!timeAxis?.length) return null;
  const nowMins = minutosAhora();
  const first = parseMinutes(timeAxis[0]);
  const last = parseMinutes(timeAxis[timeAxis.length - 1]) + SLOT_MINUTES;
  if (nowMins < first || nowMins >= last) return null;

  for (let i = 0; i < timeAxis.length; i++) {
    const t = parseMinutes(timeAxis[i]);
    const next =
      i + 1 < timeAxis.length ? parseMinutes(timeAxis[i + 1]) : t + SLOT_MINUTES;
    if (nowMins >= t && nowMins < next) {
      return i * ROW_PX + ((nowMins - t) / Math.max(1, next - t)) * ROW_PX;
    }
  }
  return null;
}

export default function AgendaSection({
  clinicaId,
  focusPendientes = false,
  onFocusPendientesConsumed,
  focusListaEspera = false,
  onFocusListaEsperaConsumed,
  onConsultaCreada,
  onOpenPaciente,
  compactHeader = false,
  readOnly = false,
  isActive = true,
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
  const [cargasPendientes, setCargasPendientes] = useState(null);
  const [cargasCitaFinalizada, setCargasCitaFinalizada] = useState(null);
  const [ordenMedicaArchivos, setOrdenMedicaArchivos] = useState([]);
  const [loadingOrdenMedica, setLoadingOrdenMedica] = useState(false);
  const [consultaVinculada, setConsultaVinculada] = useState(null);
  const [consultasAsignables, setConsultasAsignables] = useState([]);
  const [errorConsultaCita, setErrorConsultaCita] = useState("");
  const [loadingConsultaCita, setLoadingConsultaCita] = useState(false);
  const [guardandoConsultaCita, setGuardandoConsultaCita] = useState(false);
  const [defaultDay, setDefaultDay] = useState(() => new Date());
  const compactLayout = useAgendaCompacta();
  const [tabCompacta, setTabCompacta] = useState("turnos");
  const [resaltarEspera, setResaltarEspera] = useState(false);
  const [focoAplicado, setFocoAplicado] = useState(null);
  const listaEsperaRef = useRef(null);
  const [vistaTurnos, setVistaTurnos] = useState("todos"); // todos | hoy | semana | mensual
  const [selectedDay, setSelectedDay] = useState(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  });
  const [busquedaTurno, setBusquedaTurno] = useState("");
  const [estadosFiltro, setEstadosFiltro] = useState([]); // vacío = todos
  const [showFiltros, setShowFiltros] = useState(false);
  const [vetAsignarId, setVetAsignarId] = useState("");
  const [vetsAsignables, setVetsAsignables] = useState([]);
  const [loadingVetsAsignables, setLoadingVetsAsignables] = useState(false);
  const [draggingCitaId, setDraggingCitaId] = useState(null);
  const [dropTargetKey, setDropTargetKey] = useState(null);
  const [reprogramandoDrop, setReprogramandoDrop] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const dragMovedRef = useRef(false);
  const draggingCitaIdRef = useRef(null);
  const agendaScrollRef = useRef(null);
  const agendaHeaderRef = useRef(null);
  const [agendaHeaderH, setAgendaHeaderH] = useState(76);
  const dragAutoScrollRafRef = useRef(null);
  const dragPointerRef = useRef({ x: 0, y: 0 });
  const compactLayoutRef = useRef(compactLayout);
  const vistaTurnosRef = useRef(vistaTurnos);
  const selectedDayRef = useRef(selectedDay);
  useEffect(() => {
    compactLayoutRef.current = compactLayout;
    vistaTurnosRef.current = vistaTurnos;
    selectedDayRef.current = selectedDay;
  }, [compactLayout, vistaTurnos, selectedDay]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!showForm && !isActive) return;
    void reloadServicios();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showForm, isActive, clinicaId]);

  const weekDays = useMemo(() => weekDaysFrom(weekStart), [weekStart]);
  const weekLabel = useMemo(() => {
    const from = weekDays[0];
    const to = weekDays[6];
    const ddmm = (d) => formatDate(d).slice(0, 5);
    return `${ddmm(from)} – ${ddmm(to)}`;
  }, [weekDays]);

  const horariosCalendario = useMemo(
    () => horariosParaCalendario(horarios, vetId),
    [horarios, vetId],
  );

  /** Solo columnas de días en los que hay atención según horarios. */
  const days = useMemo(() => {
    const diasAbiertos = new Set(
      (horariosCalendario || []).map((h) => Number(h.dia_semana)),
    );
    if (!diasAbiertos.size) return [];
    return weekDays.filter((d) => diasAbiertos.has(d.getDay()));
  }, [weekDays, horariosCalendario]);

  const slotsByDayKey = useMemo(() => {
    const map = new Map();
    for (const day of days) {
      map.set(toDateKey(day), new Set(slotsDelDiaEnCalendario(horarios, day, vetId)));
    }
    return map;
  }, [days, horarios, vetId]);

  /** Filas = unión de franjas reales (respeta cortes / almuerzo). */
  const timeAxis = useMemo(() => {
    const all = new Set();
    for (const set of slotsByDayKey.values()) {
      for (const t of set) all.add(t);
    }
    return [...all].sort();
  }, [slotsByDayKey]);

  const selectedDayKey = toDateKey(selectedDay);
  const slotsDelDiaSeleccionado = useMemo(() => {
    const fromWeek = slotsByDayKey.get(selectedDayKey);
    if (fromWeek) return fromWeek;
    return new Set(slotsDelDiaEnCalendario(horarios, selectedDay, vetId));
  }, [slotsByDayKey, selectedDayKey, horarios, selectedDay, vetId]);
  const timeAxisDia = useMemo(
    () => [...slotsDelDiaSeleccionado].sort(),
    [slotsDelDiaSeleccionado],
  );

  const sinHorariosConfigurados = !(horarios || []).some((h) => h.activo !== false);

  const todayKey = toDateKey(new Date());
  const nowLineTop = useMemo(() => {
    void nowTick;
    return offsetAhoraEnEje(timeAxis);
  }, [timeAxis, nowTick]);
  const showNowLine = Boolean(
    nowLineTop != null && days.some((d) => toDateKey(d) === todayKey),
  );

  useEffect(() => {
    const el = agendaHeaderRef.current;
    if (!el) return undefined;
    const measure = () => setAgendaHeaderH(el.offsetHeight || 76);
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [days.length, loading]);

  const citasFiltradas = useMemo(() => {
    const hoy = toDateKey(new Date());
    return (citas || []).filter((cita) => {
      if (!compactLayout && vistaTurnos === "hoy" && citaDateKey(cita) !== hoy) {
        return false;
      }
      if (estadosFiltro.length && !estadosFiltro.includes(cita.estado)) return false;
      return citaCoincideBusqueda(cita, busquedaTurno);
    });
  }, [citas, vistaTurnos, estadosFiltro, busquedaTurno, compactLayout]);

  const citasByDayTime = useMemo(() => {
    const map = new Map();
    for (const cita of citasFiltradas) {
      const dayKey = citaDateKey(cita);
      const time = citaTimeLabel(cita);
      if (!dayKey || !time) continue;
      const key = `${dayKey}|${time}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(cita);
    }
    return map;
  }, [citasFiltradas]);

  const pendientesFiltrados = useMemo(
    () =>
      (pendientes || []).filter((cita) => {
        if (estadosFiltro.length && !estadosFiltro.includes(cita.estado)) return false;
        return citaCoincideBusqueda(cita, busquedaTurno);
      }),
    [pendientes, estadosFiltro, busquedaTurno],
  );

  /** Pacientes que llegaron sin turno previo (sin horario en el grid). */
  const walkIns = useMemo(
    () =>
      (espera || [])
        .filter((c) => esWalkIn(c))
        .filter((cita) => {
          // En la vista compacta la lista de espera tiene su propia pestaña, sin estos filtros.
          if (compactLayout) return true;
          if (estadosFiltro.length && !estadosFiltro.includes(cita.estado)) return false;
          return citaCoincideBusqueda(cita, busquedaTurno);
        }),
    [espera, estadosFiltro, busquedaTurno, compactLayout],
  );

  /** Ya tienen horario y están en sala (también aparecen en el calendario). */
  const enSala = useMemo(
    () =>
      (espera || []).filter(
        (c) =>
          c.estado === "en_espera" &&
          (compactLayout || citaCoincideBusqueda(c, busquedaTurno)),
      ),
    [espera, busquedaTurno, compactLayout],
  );

  const atendidosHoy = useMemo(() => {
    const hoy = toDateKey(new Date());
    return (citas || []).filter(
      (c) => c.estado === "finalizada" && citaDateKey(c) === hoy,
    ).length;
  }, [citas]);

  async function reloadServicios() {
    if (!clinicaId) return;
    try {
      const s = await listarServiciosActivos(clinicaId);
      setServicios(s || []);
    } catch {
      /* el form también recarga por su cuenta */
    }
  }

  /** Catálogos estables: solo al montar / cambio de clínica (o invalidación). */
  async function reloadCatalogos() {
    if (!clinicaId) return;
    const [v, h, p, cl, s] = await Promise.all([
      listarVeterinarios(clinicaId),
      listarHorarios(clinicaId),
      listarPacientes(clinicaId),
      listarClientes(clinicaId),
      listarServiciosActivos(clinicaId),
    ]);
    setVets((v || []).filter((vet) => vet.activo !== false));
    setHorarios(h || []);
    setPacientes(p || []);
    setClientes(cl || []);
    setServicios(s || []);
  }

  /** Datos volátiles de la grilla: citas de la semana, espera y pendientes. */
  async function reloadAgenda(currentWeekStart = weekStart, currentVet = vetId, { silent = false } = {}) {
    if (!clinicaId) return;
    if (!silent) setLoading(true);
    setError("");
    try {
      const { desde, hasta } = rangoCargaAgenda(
        currentWeekStart,
        compactLayoutRef.current,
        selectedDayRef.current,
      );
      const [c, e, pend] = await Promise.all([
        listarCitasRango(
          clinicaId,
          startOfDayISO(desde),
          endOfDayISO(hasta),
          currentVet || undefined,
        ),
        listarEspera(clinicaId),
        listarCitasPendientes(clinicaId),
      ]);
      setCitas(c || []);
      setEspera(e || []);
      setPendientes(
        currentVet
          ? (pend || []).filter((x) => !x.veterinario_id || x.veterinario_id === currentVet)
          : pend || [],
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la agenda.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  /** Carga inicial: catálogos + agenda. */
  async function reload(currentWeekStart = weekStart, currentVet = vetId) {
    setLoading(true);
    setError("");
    try {
      await Promise.all([
        reloadCatalogos(),
        reloadAgenda(currentWeekStart, currentVet, { silent: true }),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la agenda.");
    } finally {
      setLoading(false);
    }
  }

  function applyCitaLocal(updated) {
    if (!updated?.id) return;
    const id = String(updated.id);
    const merge = (list) =>
      (list || []).map((row) => (String(row.id) === id ? { ...row, ...updated } : row));
    setCitas(merge);
    setPendientes(merge);
    setEspera(merge);
    setSelectedCita((prev) => (prev && String(prev.id) === id ? { ...prev, ...updated } : prev));
  }

  function removeCitaLocal(citaId) {
    if (!citaId) return;
    const id = String(citaId);
    const drop = (list) => (list || []).filter((row) => String(row.id) !== id);
    setCitas(drop);
    setPendientes(drop);
    setEspera(drop);
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  useEffect(() => {
    if (!clinicaId) return;
    void reloadAgenda(weekStart, vetId, { silent: true });
    // Recarga el rango (semana o mes) al pasar de escritorio a compacto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compactLayout]);

  const focoPedido = focusListaEspera ? "espera" : focusPendientes ? "turnos" : null;
  if (focoPedido !== focoAplicado) {
    setFocoAplicado(focoPedido);
    if (focoPedido) setTabCompacta(focoPedido);
    if (focoPedido === "espera") {
      setSelectedCita(null);
      setShowForm(false);
      setEditing(null);
      setResaltarEspera(true);
      if (!compactLayout) {
        setEstadosFiltro([]);
        setBusquedaTurno("");
      }
    }
  }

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
          await reloadAgenda(target, vetId);
        } else {
          await reloadAgenda(weekStart, vetId);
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

  useEffect(() => {
    if (!focusListaEspera) return;
    if (!loading) queueMicrotask(() => void reloadAgenda(weekStart, vetId, { silent: true }));
    onFocusListaEsperaConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusListaEspera]);

  useEffect(() => {
    if (!resaltarEspera || loading) return undefined;
    const frame = requestAnimationFrame(() => {
      listaEsperaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    const timer = window.setTimeout(() => setResaltarEspera(false), 2000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [resaltarEspera, loading]);

  function shiftWeek(deltaWeeks) {
    const next = addDaysISO(weekStart, deltaWeeks * 7);
    setWeekStart(next);
    void reloadAgenda(next, vetId);
  }

  function shiftAgendaCompacta(delta) {
    if (vistaTurnos === "mensual") {
      const next = new Date(selectedDay);
      next.setMonth(next.getMonth() + delta);
      next.setHours(12, 0, 0, 0);
      const monday = startOfWeekMonday(next);
      setSelectedDay(next);
      setWeekStart(monday);
      selectedDayRef.current = next;
      void reloadAgenda(monday, vetId);
      return;
    }
    const nextWeek = addDaysISO(weekStart, delta * 7);
    const nextDay = addDaysISO(selectedDay, delta * 7);
    nextDay.setHours(12, 0, 0, 0);
    setWeekStart(nextWeek);
    setSelectedDay(nextDay);
    selectedDayRef.current = nextDay;
    void reloadAgenda(nextWeek, vetId);
  }

  function selectAgendaDay(day, { goHoy = false } = {}) {
    const d = new Date(day);
    d.setHours(12, 0, 0, 0);
    const monday = startOfWeekMonday(d);
    const monthChanged =
      d.getMonth() !== selectedDay.getMonth() ||
      d.getFullYear() !== selectedDay.getFullYear();
    const weekChanged = toDateKey(monday) !== toDateKey(weekStart);
    setSelectedDay(d);
    setDefaultDay(d);
    selectedDayRef.current = d;
    if (weekChanged) setWeekStart(monday);
    if (goHoy) setVistaTurnos("hoy");
    if (weekChanged || (compactLayout && monthChanged)) {
      void reloadAgenda(monday, vetId);
    }
  }

  function onVistaCompacta(id) {
    setVistaTurnos(id);
    if (id === "hoy") {
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      selectAgendaDay(today);
    }
  }

  async function onEstado(id, estado, { veterinarioId } = {}) {
    try {
      const result = await cambiarEstadoCita(id, estado, { veterinarioId });
      const { consulta_creada: consultaCreada, ...citaUpdated } = result || {};
      applyCitaLocal(citaUpdated);
      setSelectedCita(null);
      setVetAsignarId("");
      setError("");
      const consultaId = consultaCreada?.id || null;
      if (estado === "finalizada" && consultaId) {
        setMessage("Turno realizado. Abriendo la historia clínica…");
        void reloadAgenda(weekStart, vetId, { silent: true });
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
      void reloadAgenda(weekStart, vetId, { silent: true });
    } catch (err) {
      setMessage("");
      setError(err instanceof Error ? err.message : "No se pudo cambiar el estado.");
    }
  }

  async function onRealizada(cita) {
    try {
      const cargas = await leerCargasPendientesCita(cita);
      if (cargas.length) {
        setCargasPendientes({ cita, cargas, finalizar: true });
        return;
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudieron revisar los datos pendientes.",
      );
      return;
    }
    await onEstado(cita.id, "finalizada");
  }

  const citaFinalizadaId =
    selectedCita?.estado === "finalizada" && selectedCita.paciente_id && !readOnly
      ? selectedCita.id
      : null;
  useEffect(() => {
    if (!citaFinalizadaId) return undefined;
    let cancelled = false;
    leerCargasPendientesCita(selectedCita)
      .then((cargas) => {
        if (!cancelled) setCargasCitaFinalizada({ citaId: citaFinalizadaId, cargas });
      })
      .catch(() => {
        if (!cancelled) setCargasCitaFinalizada(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citaFinalizadaId]);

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

  async function guardarVinculoConsultaCita(cita, consultaId) {
    const vinculada = await vincularConsultaACita({
      clinicaId,
      citaId: cita.id,
      consultaId: consultaId || null,
      pacienteId: cita.paciente_id,
    });
    setConsultaVinculada(vinculada);
    const asignables = await listarConsultasParaVincularCita(
      clinicaId,
      cita.paciente_id,
      cita.id,
    );
    setConsultasAsignables(asignables);
    setMessage(
      vinculada
        ? "Historia clínica vinculada al turno."
        : "Se quitó la historia clínica del turno.",
    );
  }

  async function onVincularConsultaCita({ consultaId, nueva }) {
    const cita = selectedCita;
    if (!cita?.id || !cita.paciente_id || readOnly) return false;
    if (!nueva && String(consultaId || "") === String(consultaVinculada?.id || "")) {
      return true;
    }
    const nombre = cita.clinica_pacientes?.nombre || "este turno";
    const label = nueva
      ? `la nueva historia clínica de “${nombre}”`
      : `la historia clínica de “${nombre}”`;
    if (!(await confirmGuardar(label))) return false;
    setGuardandoConsultaCita(true);
    setErrorConsultaCita("");
    setMessage("");
    try {
      let destinoId = consultaId;
      if (nueva) {
        const creada = await crearConsulta(clinicaId, {
          paciente_id: cita.paciente_id,
          cliente_id: cita.cliente_id || cita.clinica_clientes?.id || null,
          veterinario_id: cita.veterinario_id || vetAsignarId || null,
          fecha: cita.inicio || new Date().toISOString(),
          motivo: nueva.motivo,
          anamnesis: nueva.anamnesis || null,
          diagnostico: nueva.diagnostico || null,
        });
        destinoId = creada.id;
      }
      await guardarVinculoConsultaCita(cita, destinoId);
      return true;
    } finally {
      setGuardandoConsultaCita(false);
    }
  }

  async function onDesvincularConsultaCita() {
    const cita = selectedCita;
    if (!cita?.id || !cita.paciente_id || readOnly || !consultaVinculada) return;
    const nombre = cita.clinica_pacientes?.nombre || "este turno";
    if (!(await confirmGuardar(`el vínculo de historia clínica de “${nombre}”`))) return;
    setGuardandoConsultaCita(true);
    setErrorConsultaCita("");
    setMessage("");
    try {
      await guardarVinculoConsultaCita(cita, null);
    } catch (err) {
      setErrorConsultaCita(
        err instanceof Error
          ? err.message
          : "No se pudo quitar la historia clínica.",
      );
    } finally {
      setGuardandoConsultaCita(false);
    }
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
      removeCitaLocal(cita.id);
      setSelectedCita(null);
      setError("");
      setMessage("Horario liberado. Ya podés cargar un nuevo turno en ese horario.");
      void reloadAgenda(weekStart, vetId, { silent: true });
    } catch (err) {
      setMessage("");
      setError(err instanceof Error ? err.message : "No se pudo liberar el horario.");
    }
  }

  function selectCita(cita) {
    setSelectedCita(cita);
    setVetAsignarId(cita?.veterinario_id || "");
    setError("");
    setShowFiltros(false);
    setOrdenMedicaArchivos([]);
    if (cita?.inicio && !esWalkIn(cita)) {
      const inicio = new Date(cita.inicio);
      inicio.setHours(12, 0, 0, 0);
      setSelectedDay(inicio);
      selectedDayRef.current = inicio;
      const monday = startOfWeekMonday(inicio);
      if (toDateKey(monday) !== toDateKey(weekStart)) {
        setWeekStart(monday);
        void reloadAgenda(monday, vetId);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadOrden() {
      if (!selectedCita?.id) {
        setOrdenMedicaArchivos([]);
        return;
      }
      setLoadingOrdenMedica(true);
      try {
        let rows = await listarArchivosPorCitaId(selectedCita.id, { tipo: "orden_medica" });
        if (!rows.length && selectedCita.paciente_id) {
          const all = await listarOrdenesMedicasPaciente(selectedCita.paciente_id);
          // Sin cita_id: mostrar la más reciente del paciente (fallback migración).
          rows = all.slice(0, 1);
        }
        if (!cancelled) setOrdenMedicaArchivos(rows);
      } catch {
        if (!cancelled) setOrdenMedicaArchivos([]);
      } finally {
        if (!cancelled) setLoadingOrdenMedica(false);
      }
    }
    loadOrden();
    return () => {
      cancelled = true;
    };
  }, [selectedCita?.id, selectedCita?.paciente_id]);

  useEffect(() => {
    let cancelled = false;
    async function loadConsultaCita() {
      if (!selectedCita?.id || !selectedCita.paciente_id || !clinicaId) {
        setConsultaVinculada(null);
        setConsultasAsignables([]);
        setErrorConsultaCita("");
        return;
      }
      setErrorConsultaCita("");
      setLoadingConsultaCita(true);
      try {
        const [vinculada, asignables] = await Promise.all([
          obtenerConsultaPorCitaId(selectedCita.id),
          listarConsultasParaVincularCita(
            clinicaId,
            selectedCita.paciente_id,
            selectedCita.id,
          ),
        ]);
        if (cancelled) return;
        setConsultaVinculada(vinculada);
        setConsultasAsignables(asignables);
      } catch {
        if (!cancelled) {
          setConsultaVinculada(null);
          setConsultasAsignables([]);
        }
      } finally {
        if (!cancelled) setLoadingConsultaCita(false);
      }
    }
    void loadConsultaCita();
    return () => {
      cancelled = true;
    };
  }, [clinicaId, selectedCita?.id, selectedCita?.paciente_id]);

  // Al asignar vet a un turno pendiente: solo compatibles (servicio/especialidad + libres).
  useEffect(() => {
    let cancelled = false;
    async function loadVetsAsignables() {
      const necesitaAsignar =
        selectedCita &&
        selectedCita.estado === "pendiente" &&
        !selectedCita.veterinario_id;
      if (!necesitaAsignar) {
        setVetsAsignables([]);
        return;
      }
      setLoadingVetsAsignables(true);
      try {
        const base = (vets || []).filter((v) => v.activo !== false);
        const servicio =
          selectedCita.clinica_servicios ||
          (servicios || []).find((s) => s.id === selectedCita.servicio_id) ||
          (selectedCita.servicio_id ? { id: selectedCita.servicio_id } : null);
        let list = selectedCita.servicio_id
          ? await filtrarVeterinariosPorServicio(base, servicio)
          : base;
        if (selectedCita.inicio) {
          const { fechaISO, hora } = fechaHoraLocalDesdeValor(selectedCita.inicio);
          if (fechaISO && hora) {
            const data = await listarSlotsSegunDisponibilidad(clinicaId, fechaISO, {
              citaIdExcluir: selectedCita.id,
              servicioId: selectedCita.servicio_id || null,
            });
            if (data.algunoConAgenda) {
              const libres = new Set(data.porHora?.[hora] || []);
              list = list.filter((v) => libres.has(v.id));
            }
          }
        }
        if (!cancelled) {
          setVetsAsignables(list);
          if (vetAsignarId && !list.some((v) => String(v.id) === String(vetAsignarId))) {
            setVetAsignarId("");
          }
        }
      } catch {
        if (!cancelled) setVetsAsignables((vets || []).filter((v) => v.activo !== false));
      } finally {
        if (!cancelled) setLoadingVetsAsignables(false);
      }
    }
    loadVetsAsignables();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedCita?.id,
    selectedCita?.estado,
    selectedCita?.veterinario_id,
    selectedCita?.servicio_id,
    selectedCita?.inicio,
    vets,
    servicios,
    clinicaId,
  ]);

  async function irAlTurnoDesdeBusqueda() {
    const q = busquedaTurno.trim();
    if (!q) {
      setError("Escribí un nombre de mascota, tutor o veterinario y presioná Enter.");
      return;
    }
    setShowFiltros(false);
    setError("");
    setMessage("");

    const estadosAgendados = new Set([
      "pendiente",
      "confirmada",
      "en_espera",
      "en_atencion",
    ]);

    function pickUltimaSemanaConTurnos(matches) {
      const conInicio = (matches || []).filter((c) => c?.inicio);
      if (!conInicio.length) return null;
      const agendados = conInicio.filter((c) => estadosAgendados.has(c.estado));
      const pool = agendados.length ? agendados : conInicio;
      return [...pool].sort(
        (a, b) => new Date(b.inicio).getTime() - new Date(a.inicio).getTime(),
      )[0];
    }

    let match = pickUltimaSemanaConTurnos(
      [...(citas || []), ...(pendientes || [])].filter((c) => citaCoincideBusqueda(c, q)),
    );

    try {
      // Buscar en un rango amplio para ubicar la última semana con turnos.
      const desde = addDaysISO(new Date(), -365);
      const hasta = addDaysISO(new Date(), 365);
      const rows = await listarCitasRango(
        clinicaId,
        startOfDayISO(desde),
        endOfDayISO(hasta),
        vetId || undefined,
      );
      const remoto = pickUltimaSemanaConTurnos(
        (rows || []).filter((c) => citaCoincideBusqueda(c, q)),
      );
      if (remoto) {
        const remotoTs = new Date(remoto.inicio).getTime();
        const localTs = match?.inicio ? new Date(match.inicio).getTime() : 0;
        if (!match || remotoTs >= localTs) match = remoto;
      }
    } catch (err) {
      if (!match) {
        setError(err instanceof Error ? err.message : "No se pudo buscar el turno.");
        return;
      }
    }

    if (!match) {
      setError(`No se encontró un turno agendado para “${q}”.`);
      return;
    }

    // Ir a la semana de ese turno y abrirlo.
    selectCita(match);
  }

  function verPerfilMascota() {
    const pacienteId =
      selectedCita?.paciente_id || selectedCita?.clinica_pacientes?.id || null;
    if (!pacienteId || typeof onOpenPaciente !== "function") return;
    setSelectedCita(null);
    onOpenPaciente(pacienteId);
  }

  function findCitaById(id) {
    if (!id) return null;
    return (
      citas.find((c) => String(c.id) === String(id)) ||
      pendientes.find((c) => String(c.id) === String(id)) ||
      espera.find((c) => String(c.id) === String(id)) ||
      null
    );
  }

  function onCitaDragStart(event, cita) {
    if (readOnly || !citaEsArrastrable(cita?.estado) || reprogramandoDrop) {
      event.preventDefault();
      return;
    }
    dragMovedRef.current = false;
    dragPointerRef.current = { x: event.clientX, y: event.clientY };
    draggingCitaIdRef.current = cita.id;
    setDraggingCitaId(cita.id);
    event.dataTransfer.effectAllowed = "move";
    try {
      event.dataTransfer.setData(DND_CITA_MIME, String(cita.id));
    } catch {
      /* algunos navegadores restringen MIME custom */
    }
    event.dataTransfer.setData("text/plain", String(cita.id));
  }

  function onCitaDrag() {
    dragMovedRef.current = true;
  }

  function onCitaDragEnd() {
    if (dragAutoScrollRafRef.current) {
      cancelAnimationFrame(dragAutoScrollRafRef.current);
      dragAutoScrollRafRef.current = null;
    }
    // dragend puede correr antes que drop: demorar el clear un tick.
    window.setTimeout(() => {
      draggingCitaIdRef.current = null;
      setDraggingCitaId(null);
      setDropTargetKey(null);
    }, 0);
  }

  /** Mientras se arrastra, desplaza la página / contenedores cerca del borde. */
  useEffect(() => {
    if (!draggingCitaId) return;

    const EDGE = 80;
    const MAX_STEP = 28;

    function scrollablesNearAgenda() {
      const list = [];
      let node = agendaScrollRef.current;
      while (node && node !== document.body) {
        const style = window.getComputedStyle(node);
        const oy = style.overflowY;
        if (
          (oy === "auto" || oy === "scroll" || oy === "overlay") &&
          node.scrollHeight > node.clientHeight + 1
        ) {
          list.push(node);
        }
        node = node.parentElement;
      }
      return list;
    }

    function applyScroll(dy) {
      if (!dy) return;
      for (const el of scrollablesNearAgenda()) el.scrollTop += dy;
      window.scrollBy(0, dy);
    }

    function tick() {
      dragAutoScrollRafRef.current = null;
      const y = dragPointerRef.current.y;
      const vh = window.innerHeight;
      let dy = 0;
      if (y < EDGE) {
        dy = -MAX_STEP * Math.min(1, (EDGE - y) / EDGE);
      } else if (y > vh - EDGE) {
        dy = MAX_STEP * Math.min(1, (y - (vh - EDGE)) / EDGE);
      }
      if (dy) {
        applyScroll(dy);
        dragAutoScrollRafRef.current = requestAnimationFrame(tick);
      }
    }

    function onDocDragOver(event) {
      dragPointerRef.current = { x: event.clientX, y: event.clientY };
      dragMovedRef.current = true;
      if (!dragAutoScrollRafRef.current) {
        dragAutoScrollRafRef.current = requestAnimationFrame(tick);
      }
    }

    document.addEventListener("dragover", onDocDragOver);
    return () => {
      document.removeEventListener("dragover", onDocDragOver);
      if (dragAutoScrollRafRef.current) {
        cancelAnimationFrame(dragAutoScrollRafRef.current);
        dragAutoScrollRafRef.current = null;
      }
    };
  }, [draggingCitaId]);

  function slotEstaAbierto(day, timeLabel) {
    if (!day || !timeLabel) return false;
    return Boolean(slotsByDayKey.get(toDateKey(day))?.has(timeLabel));
  }

  function onSlotDragOver(event, cellKey, day, timeLabel) {
    const dragging = draggingCitaIdRef.current || draggingCitaId;
    if (!dragging || readOnly) return;
    if (!slotEstaAbierto(day, timeLabel)) {
      event.dataTransfer.dropEffect = "none";
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dropTargetKey !== cellKey) setDropTargetKey(cellKey);
  }

  function onSlotDragLeave(event, cellKey) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    if (dropTargetKey === cellKey) setDropTargetKey(null);
  }

  async function reprogramarPorDrop(cita, day, timeLabel) {
    if (!cita?.id || !day || !timeLabel || reprogramandoDrop) return;
    const [hh, mm] = timeLabel.split(":").map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;

    const start = new Date(day);
    start.setHours(hh, mm, 0, 0);
    const oldStart = cita.inicio ? new Date(cita.inicio) : null;
    if (oldStart && !esWalkIn(cita) && start.getTime() === oldStart.getTime()) return;

    const end = new Date(start.getTime() + citaDurationMs(cita));
    const nombre = cita.clinica_pacientes?.nombre || "el turno";
    const walkIn = esWalkIn(cita);
    const vetAsignado = cita.veterinario_id || vetId || "";

    // Walk-in sin veterinario: abrimos el formulario con el hueco ya elegido.
    if (walkIn && !vetAsignado) {
      setSelectedCita(cita);
      setEditing({
        ...cita,
        estado: "confirmada",
        inicio: start.toISOString(),
        fin: end.toISOString(),
        veterinario_id: "",
      });
      setDefaultDay(new Date(day));
      setShowForm(true);
      setDraggingCitaId(null);
      setDropTargetKey(null);
      return;
    }

    const nuevoEstado = estadoAlReprogramar(cita.estado);
    const confirmMsg = walkIn
      ? `asignar horario a “${nombre}” (lista de espera) a las ${formatDateTime(start.toISOString())}`
      : `la reprogramación de “${nombre}” a ${formatDateTime(start.toISOString())}`;
    if (!(await confirmGuardar(confirmMsg))) {
      return;
    }

    setReprogramandoDrop(true);
    setError("");
    setMessage("");
    try {
      const patch = {
        inicio: start.toISOString(),
        fin: end.toISOString(),
        estado: nuevoEstado,
      };
      if (walkIn && !cita.veterinario_id && vetId) {
        patch.veterinario_id = vetId;
      }
      const updated = await actualizarCita(cita.id, patch);
      applyCitaLocal(updated);
      setSelectedCita(null);
      setMessage(
        walkIn
          ? `“${nombre}” (lista de espera) asignado a ${formatDateTime(start.toISOString())}.`
          : `Turno de ${nombre} reprogramado a ${formatDateTime(start.toISOString())}.`,
      );
      void reloadAgenda(weekStart, vetId, { silent: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : walkIn
            ? "No se pudo asignar el horario en lista de espera."
            : "No se pudo reprogramar el turno.",
      );
    } finally {
      setReprogramandoDrop(false);
      setDraggingCitaId(null);
      setDropTargetKey(null);
    }
  }

  function openAsignarWalkIn(cita) {
    if (!cita?.id) return;
    const referencia = cita.inicio ? new Date(cita.inicio) : null;
    const start =
      referencia && referencia.getTime() > Date.now() ? referencia : new Date();
    start.setMinutes(Math.ceil(start.getMinutes() / SLOT_MINUTES) * SLOT_MINUTES, 0, 0);
    const end = new Date(start.getTime() + citaDurationMs(cita));
    setSelectedCita(cita);
    setEditing({
      ...cita,
      estado: "confirmada",
      inicio: start.toISOString(),
      fin: end.toISOString(),
      veterinario_id: cita.veterinario_id || vetId || "",
    });
    setDefaultDay(start);
    setShowForm(true);
  }

  function openNuevoWalkIn() {
    const ahora = new Date();
    ahora.setSeconds(0, 0);
    setSelectedCita(null);
    setEditing({ estado: "lista_espera", inicio: ahora.toISOString() });
    setDefaultDay(ahora);
    setShowForm(true);
  }

  async function onSlotDrop(event, day, timeLabel) {
    event.preventDefault();
    event.stopPropagation();
    if (readOnly) return;
    const raw =
      event.dataTransfer.getData(DND_CITA_MIME) ||
      event.dataTransfer.getData("text/plain") ||
      draggingCitaIdRef.current ||
      draggingCitaId;
    const cita = findCitaById(raw);
    setDropTargetKey(null);
    draggingCitaIdRef.current = null;
    setDraggingCitaId(null);
    if (!slotEstaAbierto(day, timeLabel)) return;
    if (!cita || !citaEsArrastrable(cita.estado)) return;
    dragMovedRef.current = true;
    await reprogramarPorDrop(cita, day, timeLabel);
  }

  function openReprogramar(cita) {
    if (!cita?.id) {
      setError("No se pudo abrir la reprogramación (turno sin id).");
      return;
    }
    if (esWalkIn(cita)) {
      openAsignarWalkIn(cita);
      return;
    }
    setSelectedCita(cita);
    // Reprogramar = misma cita. Pendiente / cancelada / no asistió → queda confirmado.
    setEditing({
      ...cita,
      estado: estadoAlReprogramar(cita.estado),
    });
    setDefaultDay(cita?.inicio ? new Date(cita.inicio) : new Date());
    setShowForm(true);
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
  }

  function closeCitaForm() {
    setShowForm(false);
    setEditing(null);
  }

  return (
    <div className="space-y-5">
      {compactLayout ? (
        <>
          <AgendaCompacta
            tabActiva={tabCompacta}
            onTabChange={setTabCompacta}
            vets={vets}
            vetId={vetId}
            onVetChange={(id) => {
              setVetId(id);
              void reloadAgenda(weekStart, id);
            }}
            vistaTurnos={vistaTurnos === "todos" ? "hoy" : vistaTurnos}
            onVistaChange={onVistaCompacta}
            weekDays={weekDays}
            days={days}
            selectedDay={selectedDay}
            onSelectDay={selectAgendaDay}
            onShift={shiftAgendaCompacta}
            monthAnchor={selectedDay}
            citasFiltradas={citasFiltradas}
            timeAxis={timeAxisDia}
            loading={loading}
            sinHorariosConfigurados={sinHorariosConfigurados}
            pendientesFiltrados={pendientesFiltrados}
            walkIns={walkIns}
            enSala={enSala}
            busquedaTurno={busquedaTurno}
            onBusquedaChange={setBusquedaTurno}
            onBuscarSubmit={() => void irAlTurnoDesdeBusqueda()}
            estadosFiltro={estadosFiltro}
            onToggleEstado={(id) => {
              setEstadosFiltro((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
              );
            }}
            onClearEstados={() => setEstadosFiltro([])}
            estadosDisponibles={ESTADOS_FILTRO_AGENDA}
            onSelectCita={selectCita}
            onNuevoTurno={() => {
              setShowFiltros(false);
              setEditing(null);
              setDefaultDay(selectedDay);
              setShowForm(true);
            }}
            onNuevoWalkIn={openNuevoWalkIn}
            onOpenSlot={openNewAt}
            readOnly={readOnly}
          />
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        </>
      ) : (
      <div className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 shrink-0 items-center gap-1.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Turnos</h2>
            <HelpHint text="Toca un turno o a alguien de la lista de espera para ver el detalle. Arrastrá turnos en el calendario para reprogramarlos, o de la lista de espera al calendario para asignar horario." />
          </div>

          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setVetId("");
                setVistaTurnos("todos");
                void reloadAgenda(weekStart, "");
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
                  void reloadAgenda(weekStart, v.id);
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
        </div>

        <div className="relative z-20 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-3">
          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto sm:gap-3">
            <div className="flex shrink-0 items-center gap-1">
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
                        void reloadAgenda(monday, vetId);
                        if (id === "hoy") setDefaultDay(new Date());
                      }
                      if (id === "todos") {
                        setVetId("");
                        void reloadAgenda(weekStart, "");
                      }
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition sm:px-3 ${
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

            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Semana anterior"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => shiftWeek(-1)}
              >
                ←
              </button>
              <p className="min-w-[4.5rem] text-center text-sm font-medium tabular-nums text-slate-700 sm:min-w-[9rem]">
                {weekLabel}
              </p>
              <button
                type="button"
                aria-label="Semana siguiente"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => shiftWeek(1)}
              >
                →
              </button>
            </div>

            <form
              className="relative w-36 shrink-0 sm:w-48"
              onSubmit={(e) => {
                e.preventDefault();
                void irAlTurnoDesdeBusqueda();
              }}
            >
              <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">
                <IconSearch className="h-4 w-4" />
              </span>
              <input
                type="search"
                value={busquedaTurno}
                onChange={(e) => setBusquedaTurno(e.target.value)}
                placeholder="Mascota, tutor, vet…"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#f37021]/50 focus:ring-4 focus:ring-[#f37021]/10"
                enterKeyHint="search"
              />
            </form>

            <button
              type="button"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border bg-white transition ${
                estadosFiltro.length || showFiltros
                  ? "border-[#f37021] text-[#f37021]"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
              aria-label="Filtros por estado"
              title="Filtros por estado"
              aria-expanded={showFiltros}
              onClick={() => setShowFiltros((v) => !v)}
            >
              <IconFilter className="h-4 w-4" />
            </button>

            {readOnly ? null : (
              <button
                type="button"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f37021] text-white shadow-sm transition hover:bg-[#d85a12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f37021]"
                aria-label="Nuevo turno"
                title="Nuevo turno"
                onClick={() => {
                  setShowFiltros(false);
                  setEditing(null);
                  setDefaultDay(new Date());
                  setShowForm(true);
                }}
              >
                <IconPlus className="h-5 w-5" />
              </button>
            )}
          </div>

          {showFiltros ? (
            <div className="absolute right-3 top-[calc(100%-0.35rem)] z-50 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Estado del turno
              </p>
              <ul className="mt-2 space-y-1.5">
                {ESTADOS_FILTRO_AGENDA.map((estado) => {
                  const checked = estadosFiltro.includes(estado.id);
                  return (
                    <li key={estado.id}>
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-slate-300 text-[#f37021] focus:ring-[#f37021]"
                          checked={checked}
                          onChange={() => {
                            setEstadosFiltro((prev) =>
                              checked
                                ? prev.filter((id) => id !== estado.id)
                                : [...prev, estado.id],
                            );
                          }}
                        />
                        {estado.label}
                      </label>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                className="mt-3 text-xs font-medium text-[#f37021] hover:underline"
                onClick={() => setEstadosFiltro([])}
              >
                Limpiar filtros
              </button>
            </div>
          ) : null}
        </div>
      </div>
      )}

      {!compactLayout && pendientesFiltrados.length > 0 ? (
        <div className="rounded-2xl border border-yellow-300 bg-yellow-50 px-4 py-3">
          <p className="text-sm font-semibold text-yellow-950">
            {pendientesFiltrados.length} turno
            {pendientesFiltrados.length === 1 ? "" : "s"} por confirmar
          </p>
          <ul className="mt-2 space-y-2">
            {pendientesFiltrados.slice(0, 5).map((cita) => (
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
                  {cita.veterinario_id ? (
                    <button
                      type="button"
                      className="rounded-lg bg-orange-500 px-3 py-1 text-xs font-medium text-white"
                      onClick={() => onConfirmarCita(cita)}
                    >
                      Confirmar
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700"
                    onClick={() => selectCita(cita)}
                  >
                    Ver
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PanelModal
        open={Boolean(selectedCita) && !showForm}
        size="lg"
        hideHeader
        onClose={() => setSelectedCita(null)}
      >
        {selectedCita ? (
          <div id="cita-seleccionada" className="space-y-5">
            {/* Cabecera */}
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-aguara-orange">
                {esWalkIn(selectedCita) ? "Lista de espera" : "Turno seleccionado"}
              </p>
              <EstadoBadge
                estado={selectedCita.estado}
                label={etiquetaEstado(selectedCita.estado)}
              />
            </div>

            {/* Paciente + horario */}
            <div className="flex flex-wrap items-center gap-3">
              <PanelAvatar
                name={selectedCita.clinica_pacientes?.nombre || "Paciente"}
                tone="orange"
                src={selectedCita.clinica_pacientes?.foto_url || null}
                className="h-12 w-12 text-base"
              />
              <div className="min-w-0">
                <p className="text-xl font-semibold tracking-tight text-aguara-ink">
                  {selectedCita.clinica_pacientes?.nombre || "Sin paciente"}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                  <IconCalendar className="h-3.5 w-3.5 text-stone-400" />
                  {citaHorarioLabel(selectedCita)}
                </span>
              </div>
            </div>

            {/* Datos en dos columnas */}
            <div className="grid gap-5 border-t border-stone-100 pt-5 sm:grid-cols-2 sm:gap-8">
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                  Datos de la consulta
                </p>
                <DetailRow
                  icon={IconUser}
                  label="Cliente"
                  value={selectedCita.clinica_clientes?.nombre_completo}
                />
                <DetailRow
                  icon={IconUser}
                  label="Vet"
                  value={selectedCita.clinica_veterinarios?.nombre || "Sin vet"}
                />
                {esWalkIn(selectedCita) && llegadaWalkInLabel(selectedCita) ? (
                  <DetailRow
                    icon={IconClock}
                    label="Llegada"
                    value={llegadaWalkInLabel(selectedCita)}
                  />
                ) : null}
              </div>
              <div className="space-y-3 sm:border-l sm:border-stone-100 sm:pl-8">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                  Detalles médicos
                </p>
                {selectedCita.clinica_servicios?.nombre ? (
                  <span className="inline-flex items-center rounded-full bg-[#fff4eb] px-2.5 py-1 text-xs font-medium text-aguara-orange">
                    {selectedCita.clinica_servicios.nombre}
                  </span>
                ) : (
                  <p className="text-sm text-stone-400">Sin servicio</p>
                )}
                <DetailRow
                  icon={IconFile}
                  label="Motivo"
                  value={selectedCita.motivo || "—"}
                />
              </div>
            </div>

            {loadingOrdenMedica ? (
              <p className="text-sm text-stone-500">Buscando orden médica…</p>
            ) : ordenMedicaArchivos.length > 0 ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                  Orden médica
                </p>
                <ul className="mt-2 space-y-1.5">
                  {ordenMedicaArchivos.map((archivo) => (
                    <li key={archivo.id}>
                      <a
                        href={archivo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-medium text-aguara-orange hover:underline"
                      >
                        {archivo.nombre || "Ver orden médica"}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {selectedCita.paciente_id ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3">
                {readOnly ? (
                  <>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                      Historia clínica
                    </p>
                    <p className="mt-2 text-sm text-stone-500">
                      {loadingConsultaCita
                        ? "Buscando historia clínica…"
                        : consultaVinculada
                          ? etiquetaConsultaParaTurno(consultaVinculada)
                          : "Este turno todavía no tiene historia clínica vinculada."}
                    </p>
                  </>
                ) : (
                  <HistoriaClinicaTurnoField
                    key={selectedCita.id}
                    id="cita-detalle-hc"
                    consultas={consultasAsignables}
                    loading={loadingConsultaCita}
                    disabled={guardandoConsultaCita}
                    consultaId={consultaVinculada?.id || ""}
                    consultaVinculada={consultaVinculada}
                    motivoSugerido={selectedCita.motivo || ""}
                    onVincular={onVincularConsultaCita}
                    onDesvincular={onDesvincularConsultaCita}
                  />
                )}
                {errorConsultaCita ? (
                  <p className="mt-2 text-xs text-red-700">{errorConsultaCita}</p>
                ) : null}
              </div>
            ) : null}

            {selectedCita.estado === "pendiente" && !selectedCita.veterinario_id ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3">
                <p className="text-sm font-medium text-amber-950">
                  Turno según disponibilidad: asigná el veterinario
                </p>
                <OptionCombobox
                  className="mt-2 h-10 w-full max-w-sm rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-800"
                  value={vetAsignarId}
                  onChange={(e) => setVetAsignarId(e.target.value)}
                  disabled={loadingVetsAsignables}
                >
                  <option value="">
                    {loadingVetsAsignables
                      ? "Buscando veterinarios…"
                      : "Elegir veterinario…"}
                  </option>
                  {vetsAsignables.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre}
                      {v.especialidad ? ` · ${v.especialidad}` : ""}
                    </option>
                  ))}
                </OptionCombobox>
                {!loadingVetsAsignables && vetsAsignables.length === 0 ? (
                  <p className="mt-2 text-xs text-amber-800">
                    No hay veterinarios compatibles con este servicio y horario. Revisá
                    especialidades o reprogramá el turno.
                  </p>
                ) : null}
                {!loadingVetsAsignables && vetsAsignables.length > 0 ? (
                  <p className="mt-2 text-xs text-amber-800/80">
                    Solo se listan profesionales que atienden este tipo de consulta y están
                    libres en ese horario.
                  </p>
                ) : null}
              </div>
            ) : null}

            {selectedCita.inicio &&
            esCitaPasada(selectedCita) &&
            !["finalizada", "no_asistio", "cancelada", "lista_espera"].includes(
              selectedCita.estado,
            ) ? (
              <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-950">
                <span className="mt-0.5 shrink-0 text-amber-600" aria-hidden>
                  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
                    <path
                      fillRule="evenodd"
                      d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.168 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 6a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 9a1 1 0 100-2 1 1 0 000 2z"
                      clipRule="evenodd"
                    />
                  </svg>
                </span>
                <p>
                  El horario ya pasó. Marcá <strong>Realizada</strong> o{" "}
                  <strong>No asistió</strong> (o Cancelada) para que el tutor lo vea bien
                  en su historial.
                </p>
              </div>
            ) : null}

            {citaFinalizadaId &&
            cargasCitaFinalizada?.citaId === citaFinalizadaId &&
            cargasCitaFinalizada.cargas.length ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-950">
                <p>
                  Falta cargar{" "}
                  {cargasCitaFinalizada.cargas
                    .map((c) => (c === "vacunacion" ? "la vacunación" : "la desparasitación"))
                    .join(" y ")}{" "}
                  de este turno.
                </p>
                <button
                  type="button"
                  className={btnPrimaryClass}
                  onClick={() =>
                    setCargasPendientes({
                      cita: selectedCita,
                      cargas: cargasCitaFinalizada.cargas,
                      finalizar: false,
                    })
                  }
                >
                  Completar datos
                </button>
              </div>
            ) : null}

            {/* Acciones agrupadas */}
            {(() => {
              const puedeConfirmar = selectedCita.estado === "pendiente";
              const esListaEspera = esWalkIn(selectedCita);
              const puedeGestionar = [
                "pendiente",
                "confirmada",
                "en_espera",
                "en_atencion",
              ].includes(selectedCita.estado);
              const puedeResolver =
                selectedCita.inicio &&
                esCitaPasada(selectedCita) &&
                !["finalizada", "no_asistio", "cancelada", "lista_espera"].includes(
                  selectedCita.estado,
                );
              const puedeReabrir = ["cancelada", "no_asistio"].includes(
                selectedCita.estado,
              );
              const tieneResolucion = puedeResolver || puedeConfirmar || esListaEspera;
              const tieneOpciones = puedeGestionar || puedeReabrir;

              if (!tieneResolucion && !tieneOpciones) return null;

              return (
                <div className="grid gap-5 border-t border-stone-100 pt-5 sm:grid-cols-2 sm:gap-8">
                  {tieneResolucion ? (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                        Resolución de turno
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {puedeConfirmar ? (
                          <button
                            type="button"
                            className={btnPrimaryClass}
                            onClick={() => onConfirmarCita(selectedCita)}
                          >
                            <IconCheck className="h-4 w-4" />
                            Confirmar
                          </button>
                        ) : null}
                        {esListaEspera ? (
                          <>
                            <button
                              type="button"
                              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-violet-600 px-3.5 text-sm font-medium text-white hover:bg-violet-700"
                              onClick={() => openAsignarWalkIn(selectedCita)}
                            >
                              <IconClock className="h-4 w-4" />
                              Asignar horario
                            </button>
                            <button
                              type="button"
                              className={btnSecondaryClass}
                              onClick={() => onEstado(selectedCita.id, "cancelada")}
                            >
                              Quitar
                            </button>
                          </>
                        ) : null}
                        {puedeResolver ? (
                          <>
                            <button
                              type="button"
                              className={btnPrimaryClass}
                              onClick={() => onRealizada(selectedCita)}
                            >
                              <IconCheck className="h-4 w-4" />
                              Realizada
                            </button>
                            <button
                              type="button"
                              className={btnSecondaryClass}
                              onClick={() => onEstado(selectedCita.id, "no_asistio")}
                            >
                              <IconX className="h-4 w-4" />
                              No asistió
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div />
                  )}

                  {tieneOpciones ? (
                    <div className="space-y-2.5 sm:border-l sm:border-stone-100 sm:pl-8">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                        Opciones
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {puedeGestionar ? (
                          <>
                            <button
                              type="button"
                              className={btnAccentOutlineClass}
                              onClick={() => openReprogramar(selectedCita)}
                            >
                              Reprogramar
                            </button>
                            <button
                              type="button"
                              className={btnSecondaryClass}
                              onClick={() => onEstado(selectedCita.id, "cancelada")}
                            >
                              Cancelar
                            </button>
                          </>
                        ) : null}
                        {puedeReabrir ? (
                          <>
                            <button
                              type="button"
                              className={btnAccentOutlineClass}
                              onClick={() => openReprogramar(selectedCita)}
                            >
                              Reprogramar
                            </button>
                            <button
                              type="button"
                              className={btnPrimaryClass}
                              onClick={() => onAceptarCancelacion(selectedCita)}
                            >
                              Liberar horario
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })()}

            {/* Pie */}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-100 pt-4">
              {typeof onOpenPaciente === "function" &&
              (selectedCita.paciente_id || selectedCita.clinica_pacientes?.id) ? (
                <button
                  type="button"
                  className={btnGhostLinkClass}
                  onClick={verPerfilMascota}
                >
                  <IconUser className="h-4 w-4" />
                  Ver perfil
                </button>
              ) : null}
              <button
                type="button"
                className={btnSecondaryClass}
                onClick={() => setSelectedCita(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : null}
      </PanelModal>

      {cargasPendientes ? (
        <CargasPendientesCitaModal
          key={cargasPendientes.cita.id}
          clinicaId={clinicaId}
          cita={cargasPendientes.cita}
          cargas={cargasPendientes.cargas}
          finalizar={cargasPendientes.finalizar}
          paciente={pacientes.find((p) => p.id === cargasPendientes.cita.paciente_id)}
          onClose={() => setCargasPendientes(null)}
          onFinalizar={async () => {
            const { id } = cargasPendientes.cita;
            setCargasPendientes(null);
            await onEstado(id, "finalizada");
          }}
          onGuardado={async (motivo) => {
            const { cita, finalizar } = cargasPendientes;
            setCargasPendientes(null);
            setCargasCitaFinalizada(null);
            applyCitaLocal({ id: cita.id, motivo: motivo || null });
            if (finalizar) {
              await onEstado(cita.id, "finalizada");
              return;
            }
            setMessage("Datos registrados en la ficha de la mascota.");
          }}
        />
      ) : null}

      <PanelModal
        open={showForm}
        size="xl"
        title={
          editing?.estado === "lista_espera" && !editing?.id
            ? "Agregar a lista de espera"
            : editing?.id && esWalkIn(selectedCita)
              ? "Asignar horario (lista de espera)"
              : editing?.id
                ? "Reprogramar turno"
                : "Nuevo turno"
        }
        onClose={closeCitaForm}
      >
        <CitaForm
          key={
            editing?.id
              ? `edit-${editing.id}`
              : `new-${editing?.estado || "cita"}-${editing?.inicio || "x"}`
          }
          clinicaId={clinicaId}
          pacientes={pacientes}
          clientes={clientes}
          vets={vets}
          servicios={servicios}
          citaId={editing?.id || null}
          omitirPendiente={!editing?.id}
          hideTitle
          simplificarHorario={Boolean(editing?.id)}
          asignarListaEspera={Boolean(editing?.id) && esWalkIn(selectedCita)}
          initial={
            editing?.id
              ? editing
              : { ...(editing || {}), estado: editing?.estado || "confirmada" }
          }
          defaultDay={defaultDay}
          onPacientesChange={setPacientes}
          onClientesChange={setClientes}
          onCancel={closeCitaForm}
          onSaved={async () => {
            const wasEdit = Boolean(editing?.id);
            const estadoAlGuardar = editing?.estado;
            const asignadoDesdeLista = wasEdit && esWalkIn(selectedCita);
            closeCitaForm();
            setSelectedCita(null);
            setMessage(
              wasEdit
                ? asignadoDesdeLista
                  ? "Horario asignado desde lista de espera."
                  : "Turno reprogramado."
                : estadoAlGuardar === "lista_espera"
                  ? "Agregado a lista de espera."
                  : "Turno creado.",
            );
            void reloadAgenda(weekStart, vetId, { silent: true });
          }}
        />
      </PanelModal>

      {!compactLayout && error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {!compactLayout && message ? (
        <p className="text-sm text-emerald-700">{message}</p>
      ) : null}

      {!compactLayout ? (
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
      <div
        ref={agendaScrollRef}
        className="min-w-0 flex-1 overflow-hidden rounded-2xl border border-stone-200 bg-white"
      >
        {loading ? (
          <div className="border-b border-stone-100 px-4 py-2 sm:px-5">
            <p className="text-sm text-stone-500">Cargando…</p>
          </div>
        ) : null}

        {sinHorariosConfigurados ? (
          <div className="px-4 py-8 text-center sm:px-5">
            <p className="text-sm text-stone-600">
              No hay horarios de atención cargados. Configuralos en Configuración → Perfil
              para ver el calendario.
            </p>
          </div>
        ) : days.length === 0 || timeAxis.length === 0 ? (
          <div className="px-4 py-8 text-center sm:px-5">
            <p className="text-sm text-stone-600">
              Esta semana no hay días de atención con el filtro actual.
            </p>
          </div>
        ) : (
        <div className="relative w-full overflow-auto" style={{ maxHeight: "min(70vh, 720px)" }}>
          <div
            className="agenda-week-grid relative w-full min-w-0"
            style={{
              display: "grid",
              ["--agenda-days"]: days.length,
              gridTemplateColumns: `56px repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            {/* Header días — estilo Google Calendar */}
            <div className="sticky top-0 z-20 border-b border-stone-200 bg-white" />
            {days.map((day, dayIdx) => {
              const key = toDateKey(day);
              const isToday = key === todayKey;
              const dayNum = day.getDate();
              return (
                <div
                  key={key}
                  ref={dayIdx === 0 ? agendaHeaderRef : undefined}
                  className={`sticky top-0 z-20 min-w-0 border-b border-l border-stone-200 bg-white px-1 pb-2 pt-3 text-center ${
                    isToday ? "bg-[#fffaf6]" : ""
                  }`}
                >
                  <p
                    className={`text-[11px] font-medium uppercase tracking-wide ${
                      isToday ? "text-[#f37021]" : "text-slate-500"
                    }`}
                  >
                    {DAY_SHORT[day.getDay()]}
                  </p>
                  <div className="mt-1 flex justify-center">
                    <span
                      className={`grid size-9 place-items-center text-xl font-normal leading-none tabular-nums ${
                        isToday
                          ? "rounded-full bg-[#f37021] font-medium text-white"
                          : "text-slate-800"
                      }`}
                    >
                      {dayNum}
                    </span>
                  </div>
                </div>
              );
            })}

            {timeAxis.map((time) => {
              const hourRow = isHourMark(time);
              const rowBorder = hourRow
                ? "border-b border-stone-200"
                : "border-b border-stone-100";
              const rowStyle = {
                height: ROW_PX,
                minHeight: ROW_PX,
                maxHeight: ROW_PX,
              };

              return (
                <div key={`row-${time}`} className="contents">
                  <div
                    className={`relative box-border overflow-visible ${rowBorder} bg-white pr-2 text-right`}
                    style={rowStyle}
                  >
                    {hourRow ? (
                      <span className="absolute right-1.5 top-0 z-[1] -translate-y-1/2 bg-white px-0.5 text-[11px] font-medium leading-none tabular-nums text-slate-400">
                        {time}
                      </span>
                    ) : null}
                  </div>
                  {days.map((day) => {
                    const dayKey = toDateKey(day);
                    const cellKey = `${dayKey}|${time}`;
                    const cellCitas = citasByDayTime.get(cellKey) || [];
                    const stacked = cellCitas.length > 1;
                    const abierto = slotEstaAbierto(day, time);
                    const isTodayCol = dayKey === todayKey;
                    const isDropTarget =
                      abierto && dropTargetKey === cellKey && Boolean(draggingCitaId);

                    return (
                      <div
                        key={cellKey}
                        className={`relative box-border overflow-visible border-l border-stone-200 ${rowBorder} ${
                          !abierto
                            ? "bg-stone-50/90"
                            : isDropTarget
                              ? "bg-[#fff4eb] ring-2 ring-inset ring-[#f37021]/45"
                              : isTodayCol
                                ? "bg-[#fffaf6]"
                                : "bg-white"
                        }`}
                        style={rowStyle}
                        onDragOver={(e) => onSlotDragOver(e, cellKey, day, time)}
                        onDragLeave={(e) => onSlotDragLeave(e, cellKey)}
                        onDrop={(e) => onSlotDrop(e, day, time)}
                      >
                        {!abierto && cellCitas.length === 0 ? (
                          <div
                            className="absolute inset-0"
                            title="Fuera del horario de atención"
                            aria-hidden
                          />
                        ) : cellCitas.length > 0 ? (
                          stacked ? (
                            <div className="absolute inset-0.5 z-[2] flex gap-0.5">
                              {cellCitas.map((cita) => {
                                const mascota =
                                  cita.clinica_pacientes?.nombre || "Turno";
                                const vet = formatVetLabel(
                                  cita.clinica_veterinarios?.nombre,
                                );
                                const rango = citaRangeLabel(cita);
                                const arrastrable =
                                  !readOnly && citaEsArrastrable(cita.estado);
                                return (
                                  <button
                                    key={cita.id}
                                    type="button"
                                    draggable={arrastrable && !reprogramandoDrop}
                                    onDragStart={(e) => onCitaDragStart(e, cita)}
                                    onDrag={onCitaDrag}
                                    onDragEnd={onCitaDragEnd}
                                    onClick={() => {
                                      if (dragMovedRef.current) {
                                        dragMovedRef.current = false;
                                        return;
                                      }
                                      selectCita(cita);
                                    }}
                                    className={`flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-hidden rounded px-1 py-0.5 text-left transition ${slotTone(
                                      cita.estado,
                                    )} ${
                                      selectedCita?.id === cita.id
                                        ? "ring-2 ring-[#f37021]"
                                        : ""
                                    } ${
                                      draggingCitaId === cita.id ? "opacity-40" : ""
                                    } ${
                                      arrastrable
                                        ? "cursor-grab active:cursor-grabbing"
                                        : ""
                                    } ${
                                      draggingCitaId &&
                                      String(draggingCitaId) !== String(cita.id)
                                        ? "pointer-events-none"
                                        : ""
                                    }`}
                                    title={`${mascota} · ${vet} · ${rango}${
                                      arrastrable ? " · Arrastrá para reprogramar" : ""
                                    }`}
                                  >
                                    <span className="block truncate text-[10px] font-semibold leading-none text-slate-800">
                                      {mascota}
                                    </span>
                                    <span className="mt-0.5 block truncate text-[9px] leading-none text-slate-600">
                                      {vet}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            cellCitas.map((cita) => {
                              const span = citaSlotSpan(cita);
                              const mascota =
                                cita.clinica_pacientes?.nombre || "Turno";
                              const vet = formatVetLabel(
                                cita.clinica_veterinarios?.nombre,
                              );
                              const rango = citaRangeLabel(cita);
                              const arrastrable =
                                !readOnly && citaEsArrastrable(cita.estado);
                              const isDragging =
                                String(draggingCitaId) === String(cita.id);
                              const blockH = isDragging
                                ? ROW_PX - 4
                                : Math.max(ROW_PX - 4, span * ROW_PX - 4);
                              return (
                                <button
                                  key={cita.id}
                                  type="button"
                                  draggable={arrastrable && !reprogramandoDrop}
                                  onDragStart={(e) => onCitaDragStart(e, cita)}
                                  onDrag={onCitaDrag}
                                  onDragEnd={onCitaDragEnd}
                                  onClick={() => {
                                    if (dragMovedRef.current) {
                                      dragMovedRef.current = false;
                                      return;
                                    }
                                    selectCita(cita);
                                  }}
                                  className={`absolute inset-x-0.5 top-0.5 z-[2] flex flex-col justify-center overflow-hidden rounded px-1.5 py-1 text-left shadow-sm transition ${slotTone(
                                    cita.estado,
                                  )} ${
                                    selectedCita?.id === cita.id
                                      ? "ring-2 ring-[#f37021]"
                                      : ""
                                  } ${isDragging ? "opacity-40" : ""} ${
                                    arrastrable
                                      ? "cursor-grab active:cursor-grabbing"
                                      : ""
                                  } ${
                                    draggingCitaId && !isDragging
                                      ? "pointer-events-none"
                                      : ""
                                  }`}
                                  style={{ height: blockH }}
                                  title={`${mascota} · ${vet} · ${rango}${
                                    arrastrable ? " · Arrastrá para reprogramar" : ""
                                  }`}
                                >
                                  <span className="block truncate text-[11px] font-semibold leading-none text-slate-800">
                                    {mascota}
                                  </span>
                                  <span className="mt-1 block truncate text-[10px] leading-none text-slate-600">
                                    {vet}
                                  </span>
                                  {blockH >= 64 ? (
                                    <span className="mt-1 block truncate text-[10px] leading-none text-slate-500">
                                      {rango}
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                draggingCitaId ||
                                reprogramandoDrop ||
                                readOnly ||
                                !abierto
                              ) {
                                return;
                              }
                              openNewAt(day, time);
                            }}
                            className={`absolute inset-0 bg-transparent hover:bg-slate-900/[0.03] ${
                              draggingCitaId ? "pointer-events-none" : ""
                            }`}
                            aria-label={`Nuevo turno ${DAY_NAMES[day.getDay()]} ${formatDate(day).slice(0, 5)} ${time}`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {showNowLine ? (
              <div
                className="pointer-events-none absolute left-[52px] right-0 z-[5] lg:left-[56px]"
                style={{ top: agendaHeaderH + nowLineTop }}
                aria-hidden
              >
                <div className="relative border-t-2 border-red-500">
                  <span className="absolute -left-1.5 -top-1.5 size-3 rounded-full bg-red-500" />
                </div>
              </div>
            ) : null}
          </div>
        </div>
        )}

        <div className="flex flex-wrap items-center gap-4 border-t border-stone-200 px-4 py-3 text-xs text-stone-600 sm:px-5">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-yellow-400" /> A confirmar
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-orange-400" /> Confirmado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-violet-500" /> Lista de espera / en sala
          </span>
        </div>
      </div>

      {/* Panel lista de espera al costado del calendario */}
      <aside
        ref={listaEsperaRef}
        className={`flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-b from-violet-50 to-white transition-shadow xl:w-80 xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)] ${
          resaltarEspera ? "ring-2 ring-violet-400" : ""
        }`}
      >
        <div className="border-b border-violet-100 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="text-sm font-semibold text-violet-950">Lista de espera</h3>
              <HelpHint text="En espera · el horario es de referencia y no ocupa la agenda. Arrastrá al calendario para asignar un turno." />
              {walkIns.length > 0 ? (
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-violet-600 text-[11px] font-semibold text-white">
                  {walkIns.length}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={openNuevoWalkIn}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-violet-700"
            >
              <IconPlus className="size-3.5" />
              Agregar
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          {walkIns.length === 0 ? (
            <p className="px-1 py-6 text-center text-sm text-violet-800/60">
              Nadie en lista de espera por ahora.
            </p>
          ) : (
            <ul className="space-y-2">
              {walkIns.map((cita) => {
                const mascota = cita.clinica_pacientes?.nombre || "Sin paciente";
                const tutor = cita.clinica_clientes?.nombre_completo || "";
                const llegada = llegadaWalkInLabel(cita);
                const dragging = String(draggingCitaId) === String(cita.id);
                const puedeArrastrar = !readOnly && !reprogramandoDrop;
                return (
                  <li key={cita.id}>
                    <div
                      draggable={puedeArrastrar}
                      onDragStart={(e) => onCitaDragStart(e, cita)}
                      onDrag={onCitaDrag}
                      onDragEnd={onCitaDragEnd}
                      className={`flex items-start gap-2 rounded-xl border border-violet-200 bg-white p-2.5 shadow-sm transition ${
                        puedeArrastrar
                          ? "cursor-grab active:cursor-grabbing"
                          : "cursor-default"
                      } ${
                        dragging
                          ? "opacity-50 ring-2 ring-violet-400"
                          : "hover:border-violet-400"
                      }`}
                      title={
                        puedeArrastrar
                          ? "Arrastrá a un horario del calendario"
                          : undefined
                      }
                    >
                      <span className="mt-0.5 shrink-0 text-violet-300" aria-hidden>
                        <IconGrip className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => selectCita(cita)}
                          className="w-full text-left"
                        >
                          <p className="truncate text-sm font-semibold text-violet-950">
                            {mascota}
                            {tutor ? (
                              <span className="font-normal text-violet-800/70">
                                {" "}
                                · {tutor}
                              </span>
                            ) : null}
                          </p>
                          {cita.inicio ? (
                            <p className="mt-0.5 text-[11px] font-medium leading-snug text-violet-900">
                              {citaHorarioLabel(cita)}
                            </p>
                          ) : null}
                          <p className="mt-0.5 text-[11px] leading-snug text-violet-700/70">
                            {llegada || cita.motivo || "Sin horario asignado"}
                          </p>
                          {cita.motivo ? (
                            <span className="mt-1.5 inline-block rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                              {cita.motivo}
                            </span>
                          ) : null}
                        </button>
                        <div className="mt-2 flex items-center gap-3">
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-violet-700 hover:underline"
                            onClick={() => openAsignarWalkIn(cita)}
                          >
                            Asignar
                          </button>
                          <button
                            type="button"
                            className="text-[11px] text-stone-500 hover:underline"
                            onClick={() => onEstado(cita.id, "cancelada")}
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {enSala.length > 0 ? (
            <div className="mt-4 border-t border-violet-100 pt-3">
              <p className="px-1 text-[11px] font-medium uppercase tracking-wide text-violet-700/70">
                En sala ({enSala.length})
              </p>
              <ul className="mt-2 space-y-1.5 px-1">
                {enSala.map((cita) => (
                  <li key={cita.id}>
                    <button
                      type="button"
                      onClick={() => selectCita(cita)}
                      className="text-left text-xs text-violet-900 underline-offset-2 hover:underline"
                    >
                      {cita.clinica_pacientes?.nombre || "Paciente"}
                      {cita.inicio ? (
                        <span className="text-violet-700/60">
                          {" "}
                          · {formatDateTime(cita.inicio).slice(-5)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="border-t border-violet-100 px-4 py-2.5 text-[11px] text-violet-800/80">
          {walkIns.length} en espera
          {enSala.length > 0 ? ` · ${enSala.length} en sala` : ""}
          {` · ${atendidosHoy} atendido${atendidosHoy === 1 ? "" : "s"} hoy`}
        </div>
      </aside>
      </div>
      ) : null}
    </div>
  );
}
