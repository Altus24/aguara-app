"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import CitaForm from "@/components/clinica/CitaForm";
import {
  IconCalendar,
  IconFilter,
  IconList,
  IconPlus,
  IconSearch,
} from "@/components/panel/icons";
import { PanelModal } from "@/components/panel/ui";
import {
  EstadoBadge,
  formatDate,
  formatDateTime,
} from "@/components/clinica/ui";
import {
  addDaysISO,
  CITA_ESTADOS,
  cambiarEstadoCita,
  endOfDayISO,
  esCitaPasada,
  etiquetaEstado,
  actualizarCita,
  liberarHorarioCitaCancelada,
  listarArchivosPorCitaId,
  listarCitasPendientes,
  listarCitasRango,
  listarClientes,
  listarEspera,
  listarOrdenesMedicasPaciente,
  listarPacientes,
  listarVeterinarios,
  startOfDayISO,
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
import { confirmAccion, confirmGuardar } from "@/lib/confirmAction";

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
  if (estado === "pendiente") {
    return "border-yellow-300 bg-yellow-50 text-yellow-950 hover:bg-yellow-100";
  }
  if (estado === "confirmada") {
    return "border-orange-200 bg-[#fff4eb] text-stone-800 hover:bg-[#ffe8d6]";
  }
  if (estado === "lista_espera") {
    return "border-dashed border-violet-300 bg-violet-50/80 text-violet-950 hover:bg-violet-100";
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
  if (estado === "lista_espera") return "bg-violet-500";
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

/** Al reprogramar, reabre el turno como confirmado si venía pendiente/cancelado/no asistió. */
function estadoAlReprogramar(estado) {
  // Walk-in sin horario → al soltar en el calendario queda en sala con slot.
  if (estado === "lista_espera") return "en_espera";
  if (["pendiente", "cancelada", "no_asistio"].includes(estado)) return "confirmada";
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

const STACK_CARD_PX = 58;
const DND_CITA_MIME = "application/x-aguara-cita-id";

export default function AgendaSection({
  clinicaId,
  focusPendientes = false,
  onFocusPendientesConsumed,
  onConsultaCreada,
  onOpenPaciente,
  compactHeader = false,
  readOnly = false,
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
  const [ordenMedicaArchivos, setOrdenMedicaArchivos] = useState([]);
  const [loadingOrdenMedica, setLoadingOrdenMedica] = useState(false);
  const [defaultDay, setDefaultDay] = useState(() => new Date());
  const [vistaTurnos, setVistaTurnos] = useState("todos"); // todos | hoy | semana
  const [busquedaTurno, setBusquedaTurno] = useState("");
  const [estadosFiltro, setEstadosFiltro] = useState([]); // vacío = todos
  const [showFiltros, setShowFiltros] = useState(false);
  const [vetAsignarId, setVetAsignarId] = useState("");
  const [vetsAsignables, setVetsAsignables] = useState([]);
  const [loadingVetsAsignables, setLoadingVetsAsignables] = useState(false);
  const [draggingCitaId, setDraggingCitaId] = useState(null);
  const [dropTargetKey, setDropTargetKey] = useState(null);
  const [reprogramandoDrop, setReprogramandoDrop] = useState(false);
  const dragMovedRef = useRef(false);
  const agendaScrollRef = useRef(null);
  const dragAutoScrollRafRef = useRef(null);
  const dragPointerRef = useRef({ x: 0, y: 0 });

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

  const sinHorariosConfigurados = !(horarios || []).some((h) => h.activo !== false);

  const todayKey = toDateKey(new Date());

  const citasFiltradas = useMemo(() => {
    const hoy = toDateKey(new Date());
    return (citas || []).filter((cita) => {
      if (vistaTurnos === "hoy" && citaDateKey(cita) !== hoy) return false;
      if (estadosFiltro.length && !estadosFiltro.includes(cita.estado)) return false;
      return citaCoincideBusqueda(cita, busquedaTurno);
    });
  }, [citas, vistaTurnos, estadosFiltro, busquedaTurno]);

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
          if (estadosFiltro.length && !estadosFiltro.includes(cita.estado)) return false;
          return citaCoincideBusqueda(cita, busquedaTurno);
        }),
    [espera, estadosFiltro, busquedaTurno],
  );

  /** Ya tienen horario y están en sala (también aparecen en el calendario). */
  const enSala = useMemo(
    () =>
      (espera || []).filter(
        (c) => c.estado === "en_espera" && citaCoincideBusqueda(c, busquedaTurno),
      ),
    [espera, busquedaTurno],
  );

  const atendidosHoy = useMemo(() => {
    const hoy = toDateKey(new Date());
    return (citas || []).filter(
      (c) => c.estado === "finalizada" && citaDateKey(c) === hoy,
    ).length;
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
    setShowFiltros(false);
    setOrdenMedicaArchivos([]);
    if (cita?.inicio) {
      const monday = startOfWeekMonday(new Date(cita.inicio));
      if (toDateKey(monday) !== toDateKey(weekStart)) {
        setWeekStart(monday);
        reload(monday, vetId);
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
    if (!citaEsArrastrable(cita?.estado) || reprogramandoDrop) {
      event.preventDefault();
      return;
    }
    dragMovedRef.current = false;
    dragPointerRef.current = { x: event.clientX, y: event.clientY };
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
    setDraggingCitaId(null);
    setDropTargetKey(null);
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
    if (!draggingCitaId) return;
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
    if (oldStart && start.getTime() === oldStart.getTime()) return;

    const end = new Date(start.getTime() + citaDurationMs(cita));
    const nombre = cita.clinica_pacientes?.nombre || "el turno";
    const walkIn = esWalkIn(cita);
    const vetAsignado = cita.veterinario_id || vetId || "";

    // Walk-in sin veterinario: abrimos el formulario con el hueco ya elegido.
    if (walkIn && !vetAsignado) {
      setSelectedCita(cita);
      setEditing({
        ...cita,
        estado: "en_espera",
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
      await actualizarCita(cita.id, patch);
      setSelectedCita(null);
      setMessage(
        walkIn
          ? `“${nombre}” (lista de espera) asignado a ${formatDateTime(start.toISOString())}.`
          : `Turno de ${nombre} reprogramado a ${formatDateTime(start.toISOString())}.`,
      );
      await reload();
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
    const start = new Date();
    start.setMinutes(Math.ceil(start.getMinutes() / SLOT_MINUTES) * SLOT_MINUTES, 0, 0);
    const end = new Date(start.getTime() + SLOT_MINUTES * 60 * 1000);
    setSelectedCita(cita);
    setEditing({
      ...cita,
      estado: "en_espera",
      inicio: start.toISOString(),
      fin: end.toISOString(),
      veterinario_id: cita.veterinario_id || vetId || "",
    });
    setDefaultDay(start);
    setShowForm(true);
  }

  function openNuevoWalkIn() {
    setSelectedCita(null);
    setEditing({ estado: "lista_espera" });
    setShowForm(true);
  }

  async function onSlotDrop(event, day, timeLabel) {
    event.preventDefault();
    const raw =
      event.dataTransfer.getData(DND_CITA_MIME) || event.dataTransfer.getData("text/plain");
    const cita = findCitaById(raw) || findCitaById(draggingCitaId);
    setDropTargetKey(null);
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
      <div className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 shrink-0">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Turnos</h2>
          </div>

          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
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
                        reload(monday, vetId);
                        if (id === "hoy") setDefaultDay(new Date());
                      }
                      if (id === "todos") {
                        setVetId("");
                        reload(weekStart, "");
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

      {pendientesFiltrados.length > 0 ? (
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
        size="md"
        hideHeader
        onClose={() => setSelectedCita(null)}
      >
        {selectedCita ? (
          <div id="cita-seleccionada" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-aguara-orange">
                  {esWalkIn(selectedCita) ? "Lista de espera" : "Turno seleccionado"}
                </p>
                <p className="mt-1 text-lg font-semibold text-aguara-ink">
                  {selectedCita.clinica_pacientes?.nombre || "Sin paciente"} ·{" "}
                  {selectedCita.inicio
                    ? formatDateTime(selectedCita.inicio)
                    : esWalkIn(selectedCita)
                      ? "Sin horario asignado"
                      : "Sin horario"}
                </p>
                <p className="mt-1 text-sm text-stone-500">
                  Cliente: {selectedCita.clinica_clientes?.nombre_completo || "—"}
                  {" · "}
                  Vet: {selectedCita.clinica_veterinarios?.nombre || "Sin vet"}
                  {selectedCita.clinica_servicios?.nombre
                    ? ` · ${selectedCita.clinica_servicios.nombre}`
                    : ""}
                  {selectedCita.motivo ? ` · Motivo: ${selectedCita.motivo}` : ""}
                </p>
              </div>
              <EstadoBadge
                estado={selectedCita.estado}
                label={etiquetaEstado(selectedCita.estado)}
              />
            </div>

            {loadingOrdenMedica ? (
              <p className="text-sm text-stone-500">Buscando orden médica…</p>
            ) : ordenMedicaArchivos.length > 0 ? (
              <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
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

            {selectedCita.estado === "pendiente" && !selectedCita.veterinario_id ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-sm font-medium text-amber-950">
                  Turno según disponibilidad: asigná el veterinario
                </p>
                <select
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
                </select>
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
            !["finalizada", "no_asistio", "cancelada"].includes(selectedCita.estado) ? (
              <p className="text-sm text-amber-800">
                El horario ya pasó. Marcá <strong>Realizada</strong> o <strong>No asistió</strong>{" "}
                (o Cancelada) para que el tutor lo vea bien en su historial.
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {selectedCita.estado === "pendiente" ? (
                <button
                  type="button"
                  className="rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-medium text-white"
                  onClick={() => onConfirmarCita(selectedCita)}
                >
                  Confirmar
                </button>
              ) : null}
              {esWalkIn(selectedCita) ? (
                <>
                  <button
                    type="button"
                    className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white"
                    onClick={() => openAsignarWalkIn(selectedCita)}
                  >
                    Asignar horario
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700"
                    onClick={() => onEstado(selectedCita.id, "cancelada")}
                  >
                    Quitar
                  </button>
                </>
              ) : null}
              {["pendiente", "confirmada", "en_espera", "en_atencion"].includes(
                selectedCita.estado,
              ) ? (
                <>
                  <button
                    type="button"
                    className="rounded-lg border border-aguara-orange/40 bg-white px-3 py-1.5 text-sm font-medium text-aguara-orange"
                    onClick={() => openReprogramar(selectedCita)}
                  >
                    Reprogramar
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700"
                    onClick={() => onEstado(selectedCita.id, "cancelada")}
                  >
                    Cancelar
                  </button>
                </>
              ) : null}
              {selectedCita.inicio &&
              esCitaPasada(selectedCita) &&
              !["finalizada", "no_asistio", "cancelada"].includes(selectedCita.estado) ? (
                <>
                  <button
                    type="button"
                    className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-700"
                    onClick={() => onEstado(selectedCita.id, "finalizada")}
                  >
                    Realizada
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-700"
                    onClick={() => onEstado(selectedCita.id, "no_asistio")}
                  >
                    No asistió
                  </button>
                </>
              ) : null}
              {["cancelada", "no_asistio"].includes(selectedCita.estado) ? (
                <>
                  <button
                    type="button"
                    className="rounded-lg border border-aguara-orange/40 bg-white px-3 py-1.5 text-sm font-medium text-aguara-orange"
                    onClick={() => openReprogramar(selectedCita)}
                  >
                    Reprogramar
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-aguara-orange px-3 py-1.5 text-sm font-medium text-white"
                    onClick={() => onAceptarCancelacion(selectedCita)}
                  >
                    Liberar horario
                  </button>
                </>
              ) : null}
              {typeof onOpenPaciente === "function" &&
              (selectedCita.paciente_id || selectedCita.clinica_pacientes?.id) ? (
                <button
                  type="button"
                  className="rounded-lg border border-aguara-orange/40 bg-white px-3 py-1.5 text-sm font-medium text-aguara-orange"
                  onClick={verPerfilMascota}
                >
                  Ver perfil
                </button>
              ) : null}
              <button
                type="button"
                className="rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-600"
                onClick={() => setSelectedCita(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : null}
      </PanelModal>

      <PanelModal
        open={showForm}
        size="xl"
        title={
          editing?.estado === "lista_espera" && !editing?.id
            ? "Agregar a lista de espera"
            : editing?.id && (editing?.estado === "en_espera" || esWalkIn(editing))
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
            closeCitaForm();
            setSelectedCita(null);
            setMessage(
              wasEdit
                ? estadoAlGuardar === "en_espera"
                  ? "Horario asignado desde lista de espera."
                  : "Turno reprogramado."
                : estadoAlGuardar === "lista_espera"
                  ? "Agregado a lista de espera."
                  : "Turno creado.",
            );
            await reload();
          }}
        />
      </PanelModal>

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <p className="text-sm text-stone-600">
        Toca un turno o a alguien de la lista de espera para ver el detalle. Arrastrá de la
        lista al calendario para asignar horario.
      </p>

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
              No hay horarios de atención cargados. Configuralos en Configuración → Horarios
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
        <div className="w-full overflow-x-auto">
          <div
            className="agenda-week-grid w-full min-w-0"
            style={{
              display: "grid",
              ["--agenda-days"]: days.length,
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
                    const abierto = slotEstaAbierto(day, time);
                    const isDropTarget =
                      abierto && dropTargetKey === cellKey && Boolean(draggingCitaId);

                    return (
                      <div
                        key={cellKey}
                        className={`relative border-l border-stone-200 ${rowBorder} ${
                          !abierto
                            ? "bg-stone-100/80"
                            : isDropTarget
                              ? "bg-[#fff4eb] ring-2 ring-inset ring-aguara-orange/50"
                              : rowBg
                        }`}
                        style={{ height: rowHeight }}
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
                        ) : cellCitas.length > 0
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
                                    const arrastrable = citaEsArrastrable(cita.estado);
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
                                        className={`h-[54px] w-full shrink-0 overflow-hidden rounded-xl border px-2 py-1 text-left transition ${slotTone(
                                          cita.estado,
                                        )} ${
                                          selectedCita?.id === cita.id
                                            ? "ring-2 ring-aguara-orange"
                                            : ""
                                        } ${
                                          draggingCitaId === cita.id ? "opacity-40" : ""
                                        } ${arrastrable ? "cursor-grab active:cursor-grabbing" : ""}`}
                                        title={`${titulo} · ${vet} · ${rango}${
                                          arrastrable ? " · Arrastrá para reprogramar" : ""
                                        }`}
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
                                const arrastrable = citaEsArrastrable(cita.estado);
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
                                    className={`absolute inset-x-1 top-1 z-[2] overflow-hidden rounded-xl border px-2 py-1.5 text-left transition ${slotTone(
                                      cita.estado,
                                    )} ${
                                      selectedCita?.id === cita.id
                                        ? "ring-2 ring-aguara-orange"
                                        : ""
                                    } ${
                                      draggingCitaId === cita.id ? "opacity-40" : ""
                                    } ${arrastrable ? "cursor-grab active:cursor-grabbing" : ""}`}
                                    style={{
                                      height: Math.max(ROW_PX - 8, span * ROW_PX - 8),
                                    }}
                                    title={`${titulo} · ${vet} · ${rango}${
                                      arrastrable ? " · Arrastrá para reprogramar" : ""
                                    }`}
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
                                onClick={() => {
                                  if (draggingCitaId || reprogramandoDrop || !abierto) return;
                                  openNewAt(day, time);
                                }}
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
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-b from-violet-50 to-white xl:w-80 xl:sticky xl:top-4 xl:max-h-[calc(100vh-6rem)]">
        <div className="border-b border-violet-100 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="text-sm font-semibold text-violet-950">Lista de espera</h3>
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
          <p className="mt-1 text-xs text-violet-800/80">En clínica · sin horario fijo</p>
          <p className="mt-0.5 text-[11px] text-violet-700/70">
            Arrastrá al calendario para asignar horario.
          </p>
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
                return (
                  <li key={cita.id}>
                    <div
                      draggable={!reprogramandoDrop}
                      onDragStart={(e) => onCitaDragStart(e, cita)}
                      onDrag={onCitaDrag}
                      onDragEnd={onCitaDragEnd}
                      className={`flex cursor-grab items-start gap-2 rounded-xl border border-violet-200 bg-white p-2.5 shadow-sm transition active:cursor-grabbing ${
                        dragging
                          ? "opacity-50 ring-2 ring-violet-400"
                          : "hover:border-violet-400"
                      }`}
                      title="Arrastrá a un horario del calendario"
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
    </div>
  );
}
