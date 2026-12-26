"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  cardClass,
  Field,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { IconCalendar } from "@/components/panel/icons";
import RegistrarClienteMascotaPanel from "@/components/clinica/RegistrarClienteMascotaPanel";
import HelpHint from "@/components/shared/HelpHint";
import { PanelModal } from "@/components/panel/ui";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import MascotaRegistroFields, {
  emptyPetFormConCabecera,
  especieParaGuardar,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import {
  listarDisponibilidadVeterinario,
  validarDisponibilidadVeterinario,
} from "@/lib/chapitas/agendaDisponibilidad";
import { fechaHoraLocalDesdeValor } from "@/lib/chapitas/agendaSlots";
import {
  CITA_ESTADOS,
  actualizarCita,
  crearCita,
  crearConsulta,
  crearDesparasitacion,
  crearPaciente,
  crearRecordatorio,
  crearVacuna,
  etiquetaConsultaParaTurno,
  listarConsultasParaVincularCita,
  obtenerConsultaPorCitaId,
  vincularConsultaACita,
} from "@/lib/chapitas/clinicaOps";
import {
  esServicioVacunacion,
  filtrarServiciosParaTurno,
  filtrarVeterinariosPorServicio,
  listarServiciosActivos,
  listarServiciosDeVeterinario,
  validarVeterinarioOfreceServicio,
} from "@/lib/chapitas/clinicas";
import {
  DESPARASITACION_TIPOS,
  etiquetaTipoDesparasitacion,
  proximaFechaDesparasitacion,
} from "@/lib/chapitas/desparasitaciones";
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from "@/lib/chapitas/mascotasTutor";
import {
  VET_SEGUN_DISPONIBILIDAD,
  elegirVeterinarioSegunDisponibilidad,
  listarSlotsSegunDisponibilidad,
} from "@/lib/chapitas/tutorPortal";
import { vacunasParaEspecie } from "@/lib/chapitas/vacunas";
import { confirmGuardar } from "@/lib/confirmAction";

const VACUNA_OTRA = "__otra__";

function etiquetaMascota(p) {
  const especie = p?.especie ? ` · ${p.especie}` : "";
  const raza = p?.raza ? ` · ${p.raza}` : "";
  return `${p.nombre || "Mascota"}${especie}${raza}`;
}

const SLOT_MINUTES = 30;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toLocalInputFromDate(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function toLocalInputValue(iso) {
  if (!iso) return "";
  return toLocalInputFromDate(new Date(iso));
}

/** Suma minutos a un valor datetime-local sin cambiar de zona. */
function addMinutesToLocalInput(value, minutes) {
  if (!value) return "";
  const [datePart, timePart = "00:00"] = String(value).split("T");
  const [y, m, day] = datePart.split("-").map(Number);
  const [hh, mm] = timePart.split(":").map(Number);
  if (![y, m, day, hh, mm].every((n) => Number.isFinite(n))) return "";
  const d = new Date(y, m - 1, day, hh, mm || 0, 0, 0);
  d.setMinutes(d.getMinutes() + minutes);
  return toLocalInputFromDate(d);
}

function combineFechaHora(fechaISO, hora) {
  if (!fechaISO || !hora) return "";
  return `${fechaISO}T${hora}`;
}

/** Muestra DD/MM/YY; el value interno sigue siendo YYYY-MM-DD. */
function DatePickerDdMmYy({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  "aria-label": ariaLabel,
}) {
  const iso = value ? String(value).slice(0, 10) : "";
  const label = iso ? formatDate(iso) : "DD/MM/YY";

  return (
    <div
      className={`${fieldClass} relative flex items-center gap-2 ${
        disabled ? "bg-stone-50 text-stone-500" : "bg-white"
      }`}
    >
      <IconCalendar
        className="pointer-events-none h-4 w-4 shrink-0 text-stone-400"
        aria-hidden
      />
      <span
        className={`pointer-events-none min-w-0 flex-1 tabular-nums ${
          iso ? "text-aguara-ink" : "text-stone-400"
        }`}
      >
        {label}
      </span>
      <input
        id={id}
        type="date"
        disabled={disabled}
        required={required}
        value={iso}
        onChange={(e) => onChange(e.target.value || "")}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* ignore */
          }
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={ariaLabel || "Elegir fecha"}
      />
    </div>
  );
}

/** Fecha en DD/MM/YY + hora; el value interno sigue siendo YYYY-MM-DDTHH:mm. */
function DateTimeLocalDdMmYy({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
}) {
  const { fechaISO, hora } = fechaHoraLocalDesdeValor(value);

  function emit(nextFecha, nextHora) {
    if (!nextFecha) {
      onChange("");
      return;
    }
    onChange(`${nextFecha}T${nextHora || hora || "00:00"}`);
  }

  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)_8.5rem] gap-2">
      <DatePickerDdMmYy
        id={id}
        value={fechaISO}
        disabled={disabled}
        required={required}
        aria-label="Elegir fecha"
        onChange={(nextFecha) => emit(nextFecha, hora)}
      />
      <input
        id={`${id}-hora`}
        type="time"
        className="w-full rounded-md border border-stone-300 px-2 py-2 text-sm text-aguara-ink outline-none accent-[#f37021] focus:border-aguara-orange focus:ring-4 focus:ring-aguara-orange/15 disabled:bg-stone-50 disabled:text-stone-500"
        value={hora}
        disabled={disabled}
        required={required}
        onChange={(e) => emit(fechaISO, e.target.value)}
        aria-label="Hora"
      />
    </div>
  );
}

export default function CitaForm({
  clinicaId,
  pacientes,
  clientes,
  vets,
  servicios,
  initial,
  defaultDay,
  lockPaciente = false,
  /** Si true, no ofrece “A confirmar” (pensado para altas hechas por la clínica). */
  omitirPendiente = false,
  /** Id de cita existente: fuerza UPDATE y evita duplicar al reprogramar. */
  citaId = null,
  /** Oculta el título interno (p. ej. cuando el modal ya tiene title). */
  hideTitle = false,
  /** Reprogramar / asignar: oculta Estado y Fin (fin se calcula solo). */
  simplificarHorario = false,
  onCancel,
  onSaved,
  onPacientesChange,
  onClientesChange,
}) {
  const editingId = citaId || initial?.id || null;
  const defaultStart = new Date(defaultDay || new Date());
  if (!initial?.inicio) {
    defaultStart.setHours(10, 0, 0, 0);
  }
  const inicioInicial =
    toLocalInputValue(initial?.inicio) || toLocalInputFromDate(defaultStart);
  const finInicial =
    toLocalInputValue(initial?.fin) ||
    (initial?.inicio || !editingId
      ? addMinutesToLocalInput(inicioInicial, SLOT_MINUTES)
      : "");
  const pacienteInicial = (pacientes || []).find((p) => p.id === initial?.paciente_id);
  const [form, setForm] = useState({
    paciente_id: initial?.paciente_id || "",
    cliente_id: initial?.cliente_id || pacienteInicial?.cliente_id || "",
    veterinario_id: initial?.veterinario_id || "",
    servicio_id: initial?.servicio_id || "",
    inicio: inicioInicial,
    fin: finInicial,
    estado: initial?.estado || "confirmada",
    motivo: initial?.motivo || "",
    notas: initial?.notas || "",
    consulta_id: initial?.consulta_id || "",
    vacuna_nombre: "",
    vacuna_proxima_fecha: "",
    programar_recordatorio: true,
    vacuna_cargar_luego: false,
    incluir_desparasitacion: false,
    desparasitacion_tipo: "interna",
    desparasitacion_producto: "",
    desparasitacion_proxima_fecha: "",
    programar_recordatorio_desparasitacion: true,
  });
  const [pacientesLocal, setPacientesLocal] = useState(pacientes || []);
  const [clientesLocal, setClientesLocal] = useState(clientes || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [consultasAsignables, setConsultasAsignables] = useState([]);
  const [loadingConsultas, setLoadingConsultas] = useState(false);
  const [showHcModal, setShowHcModal] = useState(false);
  const [hcNueva, setHcNueva] = useState(null);
  const [hcModalError, setHcModalError] = useState("");
  const [hcModalDraft, setHcModalDraft] = useState({
    modo: "existente",
    consulta_id: "",
    motivo: "",
    anamnesis: "",
    diagnostico: "",
  });
  const [showNuevoCliente, setShowNuevoCliente] = useState(false);
  const [slotsLibres, setSlotsLibres] = useState([]);
  const [slotsDia, setSlotsDia] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [disponibilidadMsg, setDisponibilidadMsg] = useState("");
  const [serviciosClinica, setServiciosClinica] = useState(() => servicios || []);
  /** null = sin vet / cargando; [] = vet sin mapa; [...] = servicios del vet. */
  const [serviciosVet, setServiciosVet] = useState(null);
  const [vetsCompatibles, setVetsCompatibles] = useState(() =>
    (vets || []).filter((v) => v.activo !== false),
  );
  const [filtrandoVets, setFiltrandoVets] = useState(false);
  const [vetsLibresEnHorario, setVetsLibresEnHorario] = useState(null);
  const [showNuevaMascota, setShowNuevaMascota] = useState(false);
  const [petForm, setPetForm] = useState(() => emptyPetFormConCabecera(clinicaId));
  const [vacunaModoOtra, setVacunaModoOtra] = useState(false);
  const [savingPet, setSavingPet] = useState(false);
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const clinicasCabecera = useClinicaCabeceraOptions(clinicaId);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadConsultas() {
      if (!clinicaId || !form.paciente_id) {
        setConsultasAsignables([]);
        setLoadingConsultas(false);
        return;
      }
      setLoadingConsultas(true);
      try {
        const rows = await listarConsultasParaVincularCita(
          clinicaId,
          form.paciente_id,
          editingId,
        );
        if (cancelled) return;
        setConsultasAsignables(rows);
        if (editingId) {
          const vinculada = await obtenerConsultaPorCitaId(editingId);
          if (cancelled) return;
          if (
            vinculada?.id &&
            String(vinculada.paciente_id) === String(form.paciente_id)
          ) {
            setForm((f) =>
              f.consulta_id ? f : { ...f, consulta_id: vinculada.id },
            );
            setConsultasAsignables((prev) =>
              prev.some((c) => String(c.id) === String(vinculada.id))
                ? prev
                : [vinculada, ...prev],
            );
          }
        }
      } catch {
        if (!cancelled) setConsultasAsignables([]);
      } finally {
        if (!cancelled) setLoadingConsultas(false);
      }
    }
    void loadConsultas();
    return () => {
      cancelled = true;
    };
  }, [clinicaId, form.paciente_id, editingId]);

  function clearFoto() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setFoto(null);
    setPreview(null);
  }

  async function handlePhoto(event) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      clearFoto();
      return;
    }
    if (!MASCOTA_PHOTO_TYPES.has(file.type)) {
      setError("La foto tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    setError("");
    try {
      const prepared = await prepareMascotaPhotoFile(file);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(prepared);
      previewRef.current = url;
      setFoto(prepared);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
      event.target.value = "";
    }
  }

  useEffect(() => {
    setPetForm((f) =>
      f.clinica_cabecera_id === clinicaId ? f : { ...f, clinica_cabecera_id: clinicaId || "" },
    );
  }, [clinicaId]);

  useEffect(() => {
    setPacientesLocal(pacientes || []);
  }, [pacientes]);

  useEffect(() => {
    setClientesLocal(clientes || []);
  }, [clientes]);

  const clientesOpts = useMemo(() => {
    return [...(clientesLocal || [])].sort((a, b) =>
      String(a.nombre_completo || "").localeCompare(String(b.nombre_completo || ""), "es"),
    );
  }, [clientesLocal]);

  const mascotasDelCliente = useMemo(() => {
    if (!form.cliente_id) return [];
    return (pacientesLocal || []).filter(
      (p) => (p.cliente_id || p.clinica_clientes?.id) === form.cliente_id,
    );
  }, [pacientesLocal, form.cliente_id]);

  // Siempre releer oferta activa de Config → Perfil (la agenda puede tener cache vieja).
  useEffect(() => {
    let cancelled = false;
    async function loadServiciosClinica() {
      if (!clinicaId) {
        setServiciosClinica(servicios || []);
        return;
      }
      try {
        const rows = await listarServiciosActivos(clinicaId);
        if (!cancelled) setServiciosClinica(rows || []);
      } catch {
        if (!cancelled) setServiciosClinica(servicios || []);
      }
    }
    loadServiciosClinica();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  const segunDisponibilidad = form.veterinario_id === VET_SEGUN_DISPONIBILIDAD;
  const vetSeleccionado = useMemo(
    () =>
      (vets || []).find((v) => String(v.id) === String(form.veterinario_id)) || null,
    [vets, form.veterinario_id],
  );
  // Oferta clínica ∩ lo que atiende el vet (mapa o especialidad).
  const serviciosDisponibles = useMemo(
    () =>
      filtrarServiciosParaTurno({
        serviciosClinica: serviciosClinica,
        serviciosVeterinario:
          segunDisponibilidad || !form.veterinario_id ? null : serviciosVet,
        especialidad: vetSeleccionado?.especialidad,
        veterinarioId: form.veterinario_id,
        segunDisponibilidad,
      }),
    [
      serviciosClinica,
      serviciosVet,
      vetSeleccionado?.especialidad,
      form.veterinario_id,
      segunDisponibilidad,
    ],
  );
  // Una sola declaración: fecha/hora del inicio (usada por filtros de vet y slots).
  const { fechaISO: fechaSeleccionada, hora: horaSeleccionada } = fechaHoraLocalDesdeValor(
    form.inicio,
  );
  const servicioSeleccionado =
    serviciosDisponibles.find((s) => String(s.id) === String(form.servicio_id)) ||
    null;
  const esVacunacion = esServicioVacunacion(servicioSeleccionado);

  const pacienteSeleccionado = useMemo(
    () =>
      (pacientesLocal || []).find((p) => String(p.id) === String(form.paciente_id)) ||
      null,
    [pacientesLocal, form.paciente_id],
  );
  const especieParaVacunas = useMemo(() => {
    if (showNuevaMascota) return especieParaGuardar(petForm) || petForm?.especie || "";
    return pacienteSeleccionado?.especie || "";
  }, [showNuevaMascota, petForm, pacienteSeleccionado]);
  const opcionesVacuna = useMemo(
    () => vacunasParaEspecie(especieParaVacunas),
    [especieParaVacunas],
  );
  const vacunaEnCatalogo = opcionesVacuna.includes(form.vacuna_nombre);
  const vacunaSelectValue = vacunaModoOtra
    ? VACUNA_OTRA
    : vacunaEnCatalogo
      ? form.vacuna_nombre
      : form.vacuna_nombre
        ? VACUNA_OTRA
        : "";

  // Si cambia la especie de la mascota, limpiar vacunas del catálogo que ya no aplican.
  useEffect(() => {
    if (!esVacunacion) return;
    const nombre = String(form.vacuna_nombre || "").trim();
    if (!nombre) return;
    if (opcionesVacuna.includes(nombre)) {
      setVacunaModoOtra(false);
      return;
    }
    const catalogoAmplio = vacunasParaEspecie("");
    if (catalogoAmplio.includes(nombre)) {
      setVacunaModoOtra(false);
      setForm((f) => ({ ...f, vacuna_nombre: "" }));
      return;
    }
    setVacunaModoOtra(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar especie/catálogo
  }, [esVacunacion, especieParaVacunas, opcionesVacuna]);

  // El selector de vet filtra SOLO por servicio (no por horario precargado).
  // La disponibilidad del slot se valida al elegir hora / al guardar.
  const omitirDisponibilidadVets = form.estado === "lista_espera";
  const vetsFiltroKey = [
    form.servicio_id || "",
    servicioSeleccionado?.id || "",
    servicioSeleccionado?.nombre || "",
    clinicaId || "",
    (vets || []).map((v) => v.id).join(","),
  ].join("|");

  useEffect(() => {
    let cancelled = false;
    async function loadVetsCompatibles() {
      const base = (vets || []).filter((v) => v.activo !== false);
      const applyList = (list) => {
        if (cancelled) return;
        setVetsCompatibles((prev) => {
          const prevIds = prev.map((v) => String(v.id)).join(",");
          const nextIds = list.map((v) => String(v.id)).join(",");
          return prevIds === nextIds ? prev : list;
        });
      };

      if (!form.servicio_id) {
        applyList(base);
        setFiltrandoVets(false);
        return;
      }

      setFiltrandoVets(true);
      try {
        const servicio =
          servicioSeleccionado ||
          serviciosClinica.find((s) => String(s.id) === String(form.servicio_id)) || {
            id: form.servicio_id,
          };
        const list = await filtrarVeterinariosPorServicio(base, servicio);
        applyList(list);
      } catch {
        applyList(base);
      } finally {
        if (!cancelled) setFiltrandoVets(false);
      }
    }
    loadVetsCompatibles();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vetsFiltroKey]);

  // Aviso suave: quién está libre en el horario actual (no oculta opciones del select).
  useEffect(() => {
    let cancelled = false;
    async function checkLibres() {
      if (
        omitirDisponibilidadVets ||
        !fechaSeleccionada ||
        !horaSeleccionada ||
        !vetsCompatibles.length
      ) {
        setVetsLibresEnHorario(null);
        return;
      }
      try {
        const data = await listarSlotsSegunDisponibilidad(clinicaId, fechaSeleccionada, {
          citaIdExcluir: editingId || null,
          servicioId: form.servicio_id || null,
        });
        if (cancelled) return;
        if (!data.algunoConAgenda) {
          setVetsLibresEnHorario(null);
          return;
        }
        const libres = new Set((data.porHora?.[horaSeleccionada] || []).map(String));
        setVetsLibresEnHorario(
          vetsCompatibles.filter((v) => libres.has(String(v.id))).map((v) => v.id),
        );
      } catch {
        if (!cancelled) setVetsLibresEnHorario(null);
      }
    }
    checkLibres();
    return () => {
      cancelled = true;
    };
  }, [
    omitirDisponibilidadVets,
    fechaSeleccionada,
    horaSeleccionada,
    vetsCompatibles,
    clinicaId,
    editingId,
    form.servicio_id,
  ]);

  // Si el vet elegido deja de ser compatible, lo limpiamos (salvo “según disponibilidad”).
  useEffect(() => {
    if (!form.veterinario_id || form.veterinario_id === VET_SEGUN_DISPONIBILIDAD) return;
    if (filtrandoVets) return;
    if (vetsCompatibles.some((v) => String(v.id) === String(form.veterinario_id))) return;
    setForm((f) => ({ ...f, veterinario_id: "" }));
  }, [vetsCompatibles, filtrandoVets, form.veterinario_id]);

  useEffect(() => {
    let cancelled = false;
    async function loadServiciosVet() {
      if (!form.veterinario_id || form.veterinario_id === VET_SEGUN_DISPONIBILIDAD) {
        setServiciosVet(null);
        return;
      }
      setServiciosVet(null); // cargando: no filtrar ni limpiar servicio todavía
      try {
        const rows = await listarServiciosDeVeterinario(form.veterinario_id);
        if (cancelled) return;
        setServiciosVet(rows || []);
      } catch {
        if (!cancelled) setServiciosVet([]);
      }
    }
    loadServiciosVet();
    return () => {
      cancelled = true;
    };
  }, [form.veterinario_id]);

  // Si el servicio elegido ya no es válido para clínica/vet, limpiarlo.
  useEffect(() => {
    if (!form.servicio_id) return;
    // Esperar a que termine de cargar el mapa del vet.
    if (
      form.veterinario_id &&
      form.veterinario_id !== VET_SEGUN_DISPONIBILIDAD &&
      serviciosVet == null
    ) {
      return;
    }
    if (serviciosDisponibles.some((s) => String(s.id) === String(form.servicio_id))) {
      return;
    }
    setForm((f) => ({ ...f, servicio_id: "" }));
  }, [form.servicio_id, form.veterinario_id, serviciosDisponibles, serviciosVet]);

  useEffect(() => {
    let cancelled = false;
    async function loadSlots() {
      if (form.estado === "lista_espera" || !form.veterinario_id || !fechaSeleccionada) {
        setSlotsLibres([]);
        setSlotsDia([]);
        setDisponibilidadMsg("");
        return;
      }
      setLoadingSlots(true);
      setDisponibilidadMsg("");
      try {
        if (form.veterinario_id === VET_SEGUN_DISPONIBILIDAD) {
          const data = await listarSlotsSegunDisponibilidad(clinicaId, fechaSeleccionada, {
            citaIdExcluir: initial?.id,
            servicioId: form.servicio_id || null,
          });
          if (cancelled) return;
          setSlotsDia(data.slots);
          setSlotsLibres(data.slots);
          if (!data.vets?.length) {
            setDisponibilidadMsg(
              form.servicio_id
                ? "Ningún veterinario atiende ese tipo de consulta."
                : "Esta clínica no tiene veterinarios activos para turnos.",
            );
          } else if (!data.algunoConAgenda) {
            setDisponibilidadMsg(
              "Ningún veterinario tiene horarios cargados. Configurá su agenda antes de agendar.",
            );
          } else if (!data.slots.length) {
            setDisponibilidadMsg(
              form.servicio_id
                ? "No hay horarios libres ese día para veterinarios de ese tipo de consulta."
                : "No hay horarios libres ese día según la agenda de los veterinarios.",
            );
          } else if (horaSeleccionada && !data.slots.includes(horaSeleccionada)) {
            setDisponibilidadMsg("Esa hora no está libre. Elegí otro turno disponible.");
          } else {
            setDisponibilidadMsg("");
          }
          return;
        }

        const data = await listarDisponibilidadVeterinario({
          clinicaId,
          veterinarioId: form.veterinario_id,
          fechaISO: fechaSeleccionada,
          citaIdExcluir: initial?.id,
        });
        if (cancelled) return;
        setSlotsDia(data.slotsDia);
        setSlotsLibres(data.slotsLibres);
        if (!data.horarios.length) {
          setDisponibilidadMsg(
            "Este veterinario no tiene horarios cargados. Configurá su agenda antes de agendar turnos.",
          );
        } else if (!data.slotsDia.length) {
          setDisponibilidadMsg("El veterinario no atiende este día.");
        } else if (!data.slotsLibres.length) {
          setDisponibilidadMsg("No quedan turnos libres este día para el veterinario.");
        } else if (horaSeleccionada && !data.slotsDia.includes(horaSeleccionada)) {
          setDisponibilidadMsg(
            `La hora elegida está fuera de agenda. Turnos del día: ${data.slotsDia.join(", ")}.`,
          );
        } else if (horaSeleccionada && !data.slotsLibres.includes(horaSeleccionada)) {
          setDisponibilidadMsg("Esa hora ya está ocupada. Elegí otro turno libre.");
        } else {
          setDisponibilidadMsg("");
        }
      } catch (err) {
        if (!cancelled) {
          setSlotsLibres([]);
          setSlotsDia([]);
          setDisponibilidadMsg(
            err instanceof Error ? err.message : "No se pudo verificar disponibilidad.",
          );
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }
    loadSlots();
    return () => {
      cancelled = true;
    };
  }, [
    clinicaId,
    form.veterinario_id,
    form.servicio_id,
    form.estado,
    fechaSeleccionada,
    horaSeleccionada,
    initial?.id,
  ]);

  function onClienteChange(clienteId) {
    setShowNuevaMascota(false);
    setShowNuevoCliente(false);
    setForm((f) => {
      const sigueValido = (pacientesLocal || []).some(
        (p) =>
          p.id === f.paciente_id &&
          (p.cliente_id || p.clinica_clientes?.id) === clienteId,
      );
      return {
        ...f,
        cliente_id: clienteId,
        paciente_id: sigueValido ? f.paciente_id : "",
        consulta_id: sigueValido ? f.consulta_id : "",
      };
    });
    setHcNueva(null);
    setShowHcModal(false);
  }

  function handleClienteMascotaCreado({ cliente, paciente }) {
    const nextClientes = [cliente, ...clientesLocal.filter((c) => c.id !== cliente.id)];
    setClientesLocal(nextClientes);
    onClientesChange?.(nextClientes);
    const nextPacientes = [paciente, ...pacientesLocal.filter((p) => p.id !== paciente.id)];
    setPacientesLocal(nextPacientes);
    onPacientesChange?.(nextPacientes);
    setForm((f) => ({
      ...f,
      cliente_id: cliente.id,
      paciente_id: paciente.id,
      consulta_id: "",
    }));
    setHcNueva(null);
    setShowHcModal(false);
    setShowNuevoCliente(false);
    setShowNuevaMascota(false);
    setError("");
  }

  function onPacienteChange(pacienteId) {
    const paciente = pacientesLocal.find((p) => p.id === pacienteId);
    setForm((f) => ({
      ...f,
      paciente_id: pacienteId,
      cliente_id: paciente?.cliente_id || paciente?.clinica_clientes?.id || f.cliente_id,
      consulta_id: "",
    }));
    setHcNueva(null);
    setShowHcModal(false);
    setHcModalError("");
  }

  const hcVinculada = Boolean(form.consulta_id || hcNueva);
  const consultaVinculada =
    consultasAsignables.find((c) => String(c.id) === String(form.consulta_id)) || null;

  function abrirModalHc() {
    setHcModalError("");
    setHcModalDraft({
      modo: consultasAsignables.length ? "existente" : "nueva",
      consulta_id: form.consulta_id || consultasAsignables[0]?.id || "",
      motivo: hcNueva?.motivo || form.motivo || "",
      anamnesis: hcNueva?.anamnesis || "",
      diagnostico: hcNueva?.diagnostico || "",
    });
    setShowHcModal(true);
  }

  function cerrarModalHc() {
    setShowHcModal(false);
    setHcModalError("");
  }

  function confirmarVinculoHc() {
    if (hcModalDraft.modo === "nueva") {
      const motivo = hcModalDraft.motivo.trim();
      if (!motivo) {
        setHcModalError("Indicá el motivo de la historia clínica.");
        return;
      }
      setHcNueva({
        motivo,
        anamnesis: hcModalDraft.anamnesis.trim(),
        diagnostico: hcModalDraft.diagnostico.trim(),
      });
      setForm((f) => ({ ...f, consulta_id: "" }));
      cerrarModalHc();
      return;
    }
    if (!hcModalDraft.consulta_id) {
      setHcModalError("Elegí una historia clínica para vincular.");
      return;
    }
    setHcNueva(null);
    setForm((f) => ({ ...f, consulta_id: hcModalDraft.consulta_id }));
    cerrarModalHc();
  }

  async function handleCrearMascota(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!form.cliente_id) {
      setError("Elegí un cliente antes de crear la mascota.");
      return;
    }
    const invalid = validateMascotaRegistroForm(petForm);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!(await confirmGuardar(`la nueva mascota “${petForm.nombre_mascota.trim()}”`))) return;
    setSavingPet(true);
    setError("");
    try {
      const creado = await crearPaciente(clinicaId, {
        cliente_id: form.cliente_id,
        nombre: petForm.nombre_mascota,
        especie: especieParaGuardar(petForm),
        raza: petForm.raza,
        sexo: petForm.sexo,
        castrado: petForm.castrado,
        temperamento: petForm.temperamento,
        color: petForm.color,
        fecha_nacimiento: petForm.fecha_nacimiento,
        peso: petForm.peso,
        nro_chip: petForm.nro_chip,
        enfermedad: petForm.enfermedad,
        medicacion: petForm.medicacion,
        datos_adicionales: petForm.datos_adicionales,
        clinica_cabecera_id: petForm.clinica_cabecera_id || null,
        clinica_ref_nombre: petForm.clinica_ref_nombre,
        clinica_ref_direccion: petForm.clinica_ref_direccion,
        clinica_ref_telefono: petForm.clinica_ref_telefono,
        foto,
      });
      const nextList = [creado, ...pacientesLocal.filter((p) => p.id !== creado.id)];
      setPacientesLocal(nextList);
      onPacientesChange?.(nextList);
      setForm((f) => ({ ...f, paciente_id: creado.id, consulta_id: "" }));
      setHcNueva(null);
      setShowNuevaMascota(false);
      setPetForm(emptyPetFormConCabecera(clinicaId));
      clearFoto();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la mascota.");
    } finally {
      setSavingPet(false);
    }
  }

  function onInicioChange(value) {
    setForm((f) => ({
      ...f,
      inicio: value,
      fin: value ? addMinutesToLocalInput(value, SLOT_MINUTES) : "",
    }));
  }

  function onSlotClick(hora) {
    if (!fechaSeleccionada) return;
    const inicio = combineFechaHora(fechaSeleccionada, hora);
    setForm((f) => ({
      ...f,
      inicio,
      fin: addMinutesToLocalInput(inicio, SLOT_MINUTES),
    }));
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (showNuevoCliente) {
      setError("Guardá el cliente nuevo (o cancelá) antes de continuar con el turno.");
      return;
    }
    if (showNuevaMascota) {
      setError("Guardá la nueva mascota para continuar con el turno.");
      return;
    }
    if (!form.cliente_id) {
      setError("Elegí el cliente.");
      return;
    }
    if (!form.paciente_id && form.estado !== "lista_espera") {
      setError("Elegí una mascota del cliente (o creá una nueva).");
      return;
    }
    if (form.paciente_id && loadingConsultas) {
      setError("Esperá a que carguen las historias clínicas de esta mascota.");
      return;
    }
    if (form.estado !== "lista_espera" && !form.veterinario_id) {
      setError("Elegí un veterinario para validar su disponibilidad.");
      return;
    }
    if (
      form.estado !== "lista_espera" &&
      disponibilidadMsg &&
      (!horaSeleccionada || !slotsLibres.includes(horaSeleccionada))
    ) {
      setError(disponibilidadMsg);
      return;
    }
    if (esVacunacion && !form.vacuna_cargar_luego && !form.vacuna_nombre.trim()) {
      setError("Indicá el nombre de la vacuna o marcá “Cargar vacunación luego”.");
      return;
    }
    if (
      esVacunacion &&
      form.incluir_desparasitacion &&
      !form.desparasitacion_tipo
    ) {
      setError("Elegí si la desparasitación es interna, externa o ambas.");
      return;
    }
    const confirmLabel =
      form.estado === "lista_espera"
        ? editingId
          ? "los cambios de la lista de espera"
          : "el alta en lista de espera"
        : editingId
          ? "los cambios del turno"
          : "el nuevo turno";
    if (!(await confirmGuardar(confirmLabel))) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      let vetAsignado = form.veterinario_id || null;
      if (form.estado !== "lista_espera") {
        if (segunDisponibilidad) {
          if (!fechaSeleccionada || !horaSeleccionada) {
            throw new Error("Indicá fecha y hora para asignar un veterinario disponible.");
          }
          vetAsignado = await elegirVeterinarioSegunDisponibilidad({
            clinicaId,
            fecha: fechaSeleccionada,
            hora: horaSeleccionada,
            servicioId: form.servicio_id || null,
            citaIdExcluir: editingId || null,
          });
          if (!vetAsignado) {
            throw new Error(
              "Hay varios veterinarios libres en ese horario. Elegí uno específico en Veterinarios.",
            );
          }
        } else {
          await validarDisponibilidadVeterinario({
            clinicaId,
            veterinarioId: vetAsignado,
            inicio: form.inicio,
            citaIdExcluir: editingId,
            requerirVeterinario: true,
          });
          await validarVeterinarioOfreceServicio(vetAsignado, form.servicio_id);
        }
      }

      let finISO = form.fin ? new Date(form.fin).toISOString() : null;
      if (!finISO && form.estado !== "lista_espera" && form.inicio) {
        finISO = new Date(
          new Date(form.inicio).getTime() + SLOT_MINUTES * 60 * 1000,
        ).toISOString();
      }
      const payload = {
        paciente_id: form.paciente_id || null,
        cliente_id: form.cliente_id || null,
        veterinario_id: vetAsignado,
        servicio_id: form.servicio_id || null,
        inicio: form.estado === "lista_espera" ? null : new Date(form.inicio).toISOString(),
        fin: finISO,
        estado: form.estado,
        motivo:
          form.motivo ||
          (esVacunacion
            ? form.vacuna_cargar_luego
              ? form.incluir_desparasitacion
                ? "Vacunación (datos luego) + desparasitación"
                : "Vacunación (datos luego)"
              : form.vacuna_nombre.trim()
                ? `Vacunación: ${form.vacuna_nombre.trim()}`
                : "Vacunación"
            : ""),
        notas: form.notas,
      };
      // Siempre UPDATE si hay id: reprogramar no debe crear otra cita.
      const saved = editingId
        ? await actualizarCita(editingId, payload)
        : await crearCita(clinicaId, payload);
      if (saved?.id && form.paciente_id) {
        try {
          if (hcNueva) {
            await crearConsulta(clinicaId, {
              paciente_id: form.paciente_id,
              cliente_id: form.cliente_id || null,
              veterinario_id: vetAsignado,
              cita_id: saved.id,
              fecha: payload.inicio || new Date().toISOString(),
              motivo: hcNueva.motivo,
              anamnesis: hcNueva.anamnesis || null,
              diagnostico: hcNueva.diagnostico || null,
            });
          } else {
            await vincularConsultaACita({
              clinicaId,
              citaId: saved.id,
              consultaId: form.consulta_id || null,
              pacienteId: form.paciente_id,
            });
          }
        } catch (linkErr) {
          throw new Error(
            linkErr instanceof Error
              ? `El turno se guardó, pero no se pudo vincular la historia clínica: ${linkErr.message}`
              : "El turno se guardó, pero no se pudo vincular la historia clínica.",
          );
        }
      }

      if (esVacunacion && form.paciente_id) {
        const fechaAplicacion = form.inicio
          ? String(form.inicio).slice(0, 10)
          : new Date().toISOString().slice(0, 10);

        if (!form.vacuna_cargar_luego && form.vacuna_nombre.trim()) {
          await crearVacuna(clinicaId, {
            paciente_id: form.paciente_id,
            nombre: form.vacuna_nombre.trim(),
            fecha: fechaAplicacion,
            proxima_fecha: form.vacuna_proxima_fecha || null,
            veterinario_id: vetAsignado,
            notas: form.notas || null,
          });

          if (form.programar_recordatorio && form.vacuna_proxima_fecha) {
            await crearRecordatorio(clinicaId, {
              paciente_id: form.paciente_id,
              cliente_id: form.cliente_id || null,
              tipo: "vacuna",
              titulo: `Refuerzo: ${form.vacuna_nombre.trim()}`,
              detalle: "Recordatorio de vacunación",
              fecha_proxima: form.vacuna_proxima_fecha,
            });
          }
        }

        if (form.incluir_desparasitacion && form.desparasitacion_tipo) {
          const tipoLabel =
            etiquetaTipoDesparasitacion(form.desparasitacion_tipo) ||
            form.desparasitacion_tipo;
          const producto =
            form.desparasitacion_producto.trim() || tipoLabel;
          const proximaDesp =
            form.desparasitacion_proxima_fecha ||
            proximaFechaDesparasitacion(fechaAplicacion);
          await crearDesparasitacion(clinicaId, {
            paciente_id: form.paciente_id,
            tipo: form.desparasitacion_tipo || null,
            producto,
            fecha: fechaAplicacion,
            proxima_fecha: proximaDesp,
            notas: form.notas || null,
          });

          if (form.programar_recordatorio_desparasitacion && proximaDesp) {
            await crearRecordatorio(clinicaId, {
              paciente_id: form.paciente_id,
              cliente_id: form.cliente_id || null,
              tipo: "otro",
              titulo: `Desparasitación: ${tipoLabel}`,
              detalle: "Recordatorio de desparasitación",
              fecha_proxima: proximaDesp,
            });
          }
        }
      }

      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el turno.");
    } finally {
      setSaving(false);
    }
  }

  const pacienteFijo = lockPaciente
    ? pacientesLocal.find((p) => p.id === form.paciente_id)
    : null;
  const clienteFijo = lockPaciente
    ? clientesOpts.find((c) => c.id === form.cliente_id) ||
      pacienteFijo?.clinica_clientes ||
      null
    : null;

  return (
    <form
      onSubmit={handleSubmit}
      className={`${hideTitle ? "space-y-3" : `${cardClass} space-y-3`}`}
    >
      {hideTitle ? null : (
        <h3 className="font-semibold text-aguara-ink">
          {initial?.id
            ? "Reprogramar / editar turno"
            : initial?.inicio
              ? `Nuevo turno · ${formatDateTime(initial.inicio)}`
              : "Nuevo turno"}
        </h3>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Field label="Cliente" id="cita-cli">
            {lockPaciente ? (
              <input
                id="cita-cli"
                disabled
                className={`${fieldClass} bg-stone-50 text-stone-600`}
                value={clienteFijo?.nombre_completo || "Cliente"}
              />
            ) : (
              <OptionCombobox
                id="cita-cli"
                required={!showNuevoCliente}
                className={fieldClass}
                value={form.cliente_id}
                disabled={showNuevoCliente}
                onChange={(e) => onClienteChange(e.target.value)}
              >
                <option value="">Seleccionar cliente…</option>
                {clientesOpts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre_completo}
                    {c.telefono ? ` · ${c.telefono}` : ""}
                  </option>
                ))}
              </OptionCombobox>
            )}
          </Field>
          {!lockPaciente && !initial?.id ? (
            <button
              type="button"
              className="text-sm font-medium text-aguara-orange hover:underline"
              onClick={() => {
                setError("");
                setShowNuevaMascota(false);
                setShowNuevoCliente((v) => !v);
              }}
            >
              {showNuevoCliente ? "Cancelar registro" : "+ Registrar cliente"}
            </button>
          ) : null}
        </div>
        <div className="space-y-2">
          <Field label="Mascota" id="cita-pac">
            {lockPaciente ? (
              <input
                id="cita-pac"
                disabled
                className={`${fieldClass} bg-stone-50 text-stone-600`}
                value={pacienteFijo ? etiquetaMascota(pacienteFijo) : "Mascota"}
              />
            ) : (
              <OptionCombobox
                id="cita-pac"
                required={!showNuevaMascota && !showNuevoCliente && form.estado !== "lista_espera"}
                className={fieldClass}
                value={form.paciente_id}
                disabled={!form.cliente_id || showNuevaMascota || showNuevoCliente}
                onChange={(e) => onPacienteChange(e.target.value)}
              >
                <option value="">
                  {!form.cliente_id
                    ? "Primero elegí el cliente…"
                    : mascotasDelCliente.length
                      ? "Seleccionar mascota…"
                      : "Este cliente no tiene mascotas cargadas"}
                </option>
                {mascotasDelCliente.map((p) => (
                  <option key={p.id} value={p.id}>
                    {etiquetaMascota(p)}
                  </option>
                ))}
              </OptionCombobox>
            )}
          </Field>
          {!lockPaciente && !initial?.id ? (
            <button
              type="button"
              className="text-sm font-medium text-aguara-orange hover:underline disabled:opacity-50"
              disabled={!form.cliente_id || showNuevoCliente}
              onClick={() => {
                setError("");
                setShowNuevoCliente(false);
                setShowNuevaMascota((v) => !v);
              }}
            >
              {showNuevaMascota ? "Cancelar nueva mascota" : "+ Crear nueva mascota"}
            </button>
          ) : null}
        </div>

        {showNuevoCliente ? (
          <RegistrarClienteMascotaPanel
            clinicaId={clinicaId}
            fotoInputId="cita-nuevo-cliente"
            onCancel={() => setShowNuevoCliente(false)}
            onCreated={handleClienteMascotaCreado}
          />
        ) : null}

        {showNuevaMascota ? (
          <div className="sm:col-span-2 space-y-3 rounded-xl border border-aguara-orange/25 bg-aguara-cream/30 p-3">
            <p className="text-sm font-semibold text-aguara-ink">
              Nueva mascota del cliente seleccionado
            </p>
            <MascotaRegistroFields
              form={petForm}
              onChange={(name, value) => setPetForm((f) => ({ ...f, [name]: value }))}
              fieldClass={fieldClass}
              fotoInputId="cita-nueva-mascota"
              showTitle={false}
              clinicas={clinicasCabecera}
              preview={preview}
              onPhoto={handlePhoto}
            />
            <button
              type="button"
              disabled={savingPet || !form.cliente_id}
              className={secondaryBtnClass}
              onClick={handleCrearMascota}
            >
              {savingPet ? "Creando mascota…" : "Guardar mascota y continuar"}
            </button>
          </div>
        ) : null}

        <Field
          label="Tipo de consulta / servicio"
          id="cita-srv"
          help={
            !segunDisponibilidad &&
            form.veterinario_id &&
            Array.isArray(serviciosVet) &&
            serviciosVet.length > 0
              ? "Solo servicios que ofrece este veterinario y están activos en la clínica."
              : "Oferta activa de la clínica (Configuración → Perfil)."
          }
        >
          <OptionCombobox
            id="cita-srv"
            className={fieldClass}
            value={form.servicio_id}
            onChange={(e) => setForm((f) => ({ ...f, servicio_id: e.target.value }))}
          >
            <option value="">Sin servicio</option>
            {serviciosDisponibles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </OptionCombobox>
          {!serviciosClinica?.length ? (
            <p className="mt-1 text-xs text-amber-700">
              La clínica no tiene servicios activos. Activá los que ofrezcan en Configuración →
              Perfil.
            </p>
          ) : !segunDisponibilidad &&
            form.veterinario_id &&
            serviciosVet == null ? (
            <p className="mt-1 text-xs text-stone-500">Cargando servicios del veterinario…</p>
          ) : !segunDisponibilidad &&
            form.veterinario_id &&
            Array.isArray(serviciosVet) &&
            serviciosVet.length === 0 &&
            !String(vetSeleccionado?.especialidad || "").trim() ? (
            <p className="mt-1 text-xs text-amber-700">
              Este veterinario no tiene tipos de consulta asignados: se muestran los de la
              clínica. Asignalos en su perfil para filtrar bien.
            </p>
          ) : !segunDisponibilidad &&
            form.veterinario_id &&
            serviciosDisponibles.length === 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              Este veterinario no coincide con ningún servicio activo de la clínica. Revisá su
              perfil o la oferta de la clínica.
            </p>
          ) : null}
        </Field>
        <Field
          label="Veterinario *"
          id="cita-vet"
          help={
            segunDisponibilidad
              ? "Si hay un solo veterinario libre se asigna solo; si hay varios, elegí uno específico en la lista."
              : undefined
          }
        >
          <OptionCombobox
            id="cita-vet"
            className={fieldClass}
            value={form.veterinario_id}
            required={form.estado !== "lista_espera"}
            onChange={(e) =>
              setForm((f) => ({ ...f, veterinario_id: e.target.value }))
            }
          >
            <option value="">Seleccionar…</option>
            {vetsCompatibles.length > 0 || (vets || []).length > 0 ? (
              <option value={VET_SEGUN_DISPONIBILIDAD}>Según disponibilidad</option>
            ) : null}
            {vetsCompatibles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
                {v.especialidad ? ` · ${v.especialidad}` : ""}
              </option>
            ))}
          </OptionCombobox>
          {filtrandoVets ? (
            <p className="mt-1 text-xs text-stone-500">Filtrando veterinarios…</p>
          ) : null}
          {!filtrandoVets && form.servicio_id && vetsCompatibles.length === 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              Ningún veterinario tiene asignado este servicio. Asignalos en Configuración →
              Equipo (servicios del vet), o elegí otro tipo de consulta.
            </p>
          ) : null}
          {!filtrandoVets &&
          form.servicio_id &&
          vetsCompatibles.length > 0 &&
          vetsCompatibles.length < (vets || []).filter((v) => v.activo !== false).length ? (
            <p className="mt-1 text-xs text-stone-500">
              Mostrando {vetsCompatibles.length} veterinario
              {vetsCompatibles.length === 1 ? "" : "s"} que atienden este servicio.
            </p>
          ) : null}
          {!filtrandoVets &&
          Array.isArray(vetsLibresEnHorario) &&
          vetsCompatibles.length > 0 &&
          vetsLibresEnHorario.length === 0 &&
          fechaSeleccionada &&
          horaSeleccionada ? (
            <p className="mt-1 text-xs text-amber-700">
              Hay veterinarios para este servicio, pero ninguno está libre a las{" "}
              {horaSeleccionada}. Cambiá el horario de inicio o usá “Según disponibilidad”.
            </p>
          ) : null}
        </Field>
        <Field label="Inicio" id="cita-ini">
          <DateTimeLocalDdMmYy
            id="cita-ini"
            value={form.inicio}
            onChange={onInicioChange}
            disabled={form.estado === "lista_espera"}
            required={form.estado !== "lista_espera"}
          />
        </Field>
        {simplificarHorario ? null : (
          <Field label="Fin" id="cita-fin">
            <DateTimeLocalDdMmYy
              id="cita-fin"
              value={form.fin}
              onChange={(value) => setForm((f) => ({ ...f, fin: value }))}
              disabled={form.estado === "lista_espera"}
            />
          </Field>
        )}
        {simplificarHorario ? null : (
          <Field label="Estado" id="cita-est">
            <OptionCombobox
              id="cita-est"
              className={fieldClass}
              value={form.estado}
              onChange={(e) => setForm((f) => ({ ...f, estado: e.target.value }))}
            >
              {CITA_ESTADOS.filter((e) => {
                const allowed = [
                  "pendiente",
                  "confirmada",
                  "lista_espera",
                  "finalizada",
                  "no_asistio",
                  "cancelada",
                ];
                if (!allowed.includes(e.id)) return false;
                // Altas desde clínica: “A confirmar” es para turnos pedidos por el tutor.
                if (omitirPendiente && e.id === "pendiente" && !editingId) return false;
                return true;
              }).map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </OptionCombobox>
          </Field>
        )}
        <Field label="Motivo" id="cita-mot">
          <input
            id="cita-mot"
            className={fieldClass}
            value={form.motivo}
            onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))}
          />
        </Field>
        {form.paciente_id ? (
          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-start gap-2 text-sm text-aguara-ink">
              <input
                id="cita-hc"
                type="checkbox"
                className="mt-0.5"
                checked={hcVinculada || showHcModal}
                disabled={loadingConsultas}
                onChange={(e) => {
                  if (!e.target.checked) {
                    setForm((f) => ({ ...f, consulta_id: "" }));
                    setHcNueva(null);
                    cerrarModalHc();
                    return;
                  }
                  abrirModalHc();
                }}
              />
              <span>
                <span className="flex items-center gap-1.5 font-medium">
                  Historia clínica vinculada
                  <HelpHint text="Según la mascota tenga o no historia, marcá esta opción para vincular una existente o completar una nueva." />
                </span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  {loadingConsultas
                    ? "Buscando historias clínicas…"
                    : hcNueva
                      ? `Nueva historia: ${hcNueva.motivo}`
                      : consultaVinculada
                        ? etiquetaConsultaParaTurno(consultaVinculada)
                        : consultasAsignables.length
                          ? "Esta mascota ya tiene historia clínica. Marcá para vincularla al turno."
                          : "Esta mascota no tiene historia clínica. Marcá para completar los datos y vincularla."}
                </span>
              </span>
            </label>
            {hcVinculada ? (
              <button
                type="button"
                className="mt-1 text-xs font-medium text-aguara-orange hover:underline"
                onClick={abrirModalHc}
              >
                Cambiar historia clínica
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {form.estado !== "lista_espera" && form.veterinario_id ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3">
          <p className="text-sm font-medium text-aguara-ink">
            Turnos libres del veterinario
            {fechaSeleccionada ? ` · ${formatDate(fechaSeleccionada)}` : ""}
          </p>
          {loadingSlots ? (
            <p className="mt-2 text-xs text-stone-500">Verificando agenda…</p>
          ) : disponibilidadMsg ? (
            <p className="mt-2 text-sm text-amber-800">{disponibilidadMsg}</p>
          ) : null}
          {slotsLibres.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {slotsLibres.map((hora) => (
                <button
                  key={hora}
                  type="button"
                  onClick={() => onSlotClick(hora)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    horaSeleccionada === hora
                      ? "border-aguara-orange bg-aguara-orange text-white"
                      : "border-emerald-300 bg-emerald-100 text-emerald-950 hover:bg-emerald-200"
                  }`}
                >
                  {hora}
                </button>
              ))}
            </div>
          ) : null}
          {slotsDia.length > 0 && slotsLibres.length === 0 && !disponibilidadMsg ? (
            <p className="mt-2 text-xs text-stone-500">Sin turnos libres.</p>
          ) : null}
        </div>
      ) : null}

      {esVacunacion ? (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
            Vacunación y desparasitación
            <HelpHint text="Podés cargar la vacuna ahora o dejarla para después. La desparasitación es opcional." />
          </p>

          <label className="flex items-center gap-2 text-sm text-emerald-950">
            <input
              type="checkbox"
              checked={form.vacuna_cargar_luego}
              onChange={(e) =>
                setForm((f) => ({ ...f, vacuna_cargar_luego: e.target.checked }))
              }
            />
            Cargar vacunación luego
            {form.vacuna_cargar_luego ? (
              <HelpHint text="El turno se crea igual; la vacuna se podrá cargar después en la ficha del paciente." />
            ) : null}
          </label>

          {form.vacuna_cargar_luego ? null : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Vacuna *"
                id="cita-vac-nom"
                help={
                  especieParaVacunas
                    ? undefined
                    : "Sin mascota elegida se listan perro y gato."
                }
              >
                <OptionCombobox
                  id="cita-vac-nom"
                  className={fieldClass}
                  value={vacunaSelectValue}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === VACUNA_OTRA) {
                      setVacunaModoOtra(true);
                      setForm((f) => ({
                        ...f,
                        vacuna_nombre: opcionesVacuna.includes(f.vacuna_nombre)
                          ? ""
                          : f.vacuna_nombre,
                      }));
                      return;
                    }
                    setVacunaModoOtra(false);
                    setForm((f) => ({ ...f, vacuna_nombre: value }));
                  }}
                >
                  <option value="">
                    {especieParaVacunas
                      ? "Seleccionar vacuna…"
                      : "Elegí la mascota para ver vacunas…"}
                  </option>
                  {opcionesVacuna.map((nombre) => (
                    <option key={nombre} value={nombre}>
                      {nombre}
                    </option>
                  ))}
                  <option value={VACUNA_OTRA}>Otra…</option>
                </OptionCombobox>
                {especieParaVacunas ? (
                  <p className="mt-1 text-[11px] text-emerald-900/70">
                    Catálogo según especie: {especieParaVacunas}
                  </p>
                ) : null}
              </Field>
              <Field label="Próxima dosis / refuerzo" id="cita-vac-prox">
                <DatePickerDdMmYy
                  id="cita-vac-prox"
                  value={form.vacuna_proxima_fecha}
                  onChange={(value) =>
                    setForm((f) => ({ ...f, vacuna_proxima_fecha: value }))
                  }
                  aria-label="Próxima dosis o refuerzo"
                />
              </Field>
              {vacunaSelectValue === VACUNA_OTRA ? (
                <Field
                  label="Nombre de la vacuna *"
                  id="cita-vac-nom-otra"
                  className="sm:col-span-2"
                >
                  <input
                    id="cita-vac-nom-otra"
                    className={fieldClass}
                    placeholder="Escribí el nombre de la vacuna"
                    value={form.vacuna_nombre}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, vacuna_nombre: e.target.value }))
                    }
                    autoFocus
                  />
                </Field>
              ) : null}
              <label className="flex items-end gap-2 pb-2 text-sm text-emerald-950 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.programar_recordatorio}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, programar_recordatorio: e.target.checked }))
                  }
                  disabled={!form.vacuna_proxima_fecha}
                />
                Programar recordatorio al tutor (vacuna)
              </label>
            </div>
          )}

          <div className="border-t border-emerald-200/80 pt-3">
            <label className="flex items-center gap-2 text-sm font-medium text-emerald-950">
              <input
                type="checkbox"
                checked={form.incluir_desparasitacion}
                onChange={(e) =>
                  setForm((f) => ({ ...f, incluir_desparasitacion: e.target.checked }))
                }
              />
              Incluir desparasitación
            </label>

            {form.incluir_desparasitacion ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Tipo *" id="cita-desp-tipo">
                  <OptionCombobox
                    id="cita-desp-tipo"
                    className={fieldClass}
                    value={form.desparasitacion_tipo}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        desparasitacion_tipo: e.target.value,
                      }))
                    }
                  >
                    {DESPARASITACION_TIPOS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </OptionCombobox>
                </Field>
                <Field label="Marca / producto (opcional)" id="cita-desp-prod">
                  <input
                    id="cita-desp-prod"
                    className={fieldClass}
                    placeholder="Ej. Drontal, Advocate…"
                    value={form.desparasitacion_producto}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        desparasitacion_producto: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field
                  label="Próxima (vacío = +90 días)"
                  id="cita-desp-prox"
                >
                  <DatePickerDdMmYy
                    id="cita-desp-prox"
                    value={form.desparasitacion_proxima_fecha}
                    onChange={(value) =>
                      setForm((f) => ({
                        ...f,
                        desparasitacion_proxima_fecha: value,
                      }))
                    }
                    aria-label="Próxima desparasitación"
                  />
                </Field>
                <label className="flex items-end gap-2 pb-2 text-sm text-emerald-950 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={form.programar_recordatorio_desparasitacion}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        programar_recordatorio_desparasitacion: e.target.checked,
                      }))
                    }
                  />
                  Programar recordatorio al tutor (desparasitación)
                </label>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {showNuevoCliente ? (
        <p className="text-sm text-amber-800">
          Guardá el cliente y la mascota para poder continuar con el turno.
        </p>
      ) : null}
      {showNuevaMascota ? (
        <p className="text-sm text-amber-800">
          Guardá la nueva mascota para poder continuar con el turno.
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={
            saving ||
            showNuevaMascota ||
            showNuevoCliente ||
            (!lockPaciente && form.estado !== "lista_espera" && !form.paciente_id)
          }
          className={primaryBtnClass}
        >
          {saving ? "Guardando…" : editingId ? "Guardar cambios" : "Crear turno"}
        </button>
        <button type="button" className={secondaryBtnClass} onClick={onCancel}>
          Cancelar
        </button>
      </div>
      {initial?.creado_en ? (
        <p className="text-xs text-stone-400">
          Última edición: {formatDateTime(initial.creado_en)}
        </p>
      ) : null}

      <PanelModal
        open={showHcModal}
        title="Vincular historia clínica"
        help="Elegí una historia ya cargada o completá los datos para crear una nueva y vincularla a este turno."
        onClose={cerrarModalHc}
        size="md"
        footer={
          <>
            <button type="button" className={secondaryBtnClass} onClick={cerrarModalHc}>
              Cancelar
            </button>
            <button type="button" className={primaryBtnClass} onClick={confirmarVinculoHc}>
              Vincular
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {consultasAsignables.length ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={
                  hcModalDraft.modo === "existente" ? primaryBtnClass : secondaryBtnClass
                }
                onClick={() =>
                  setHcModalDraft((d) => ({
                    ...d,
                    modo: "existente",
                    consulta_id: d.consulta_id || consultasAsignables[0]?.id || "",
                  }))
                }
              >
                Historia existente
              </button>
              <button
                type="button"
                className={hcModalDraft.modo === "nueva" ? primaryBtnClass : secondaryBtnClass}
                onClick={() => setHcModalDraft((d) => ({ ...d, modo: "nueva" }))}
              >
                Crear historia nueva
              </button>
            </div>
          ) : (
            <p className="text-sm text-stone-600">
              Esta mascota todavía no tiene historia clínica. Completá los datos para crearla
              y vincularla al turno.
            </p>
          )}

          {hcModalDraft.modo === "existente" && consultasAsignables.length ? (
            <Field label="Historia clínica" id="cita-hc-existente">
              <OptionCombobox
                id="cita-hc-existente"
                className={fieldClass}
                value={hcModalDraft.consulta_id}
                onChange={(e) =>
                  setHcModalDraft((d) => ({ ...d, consulta_id: e.target.value }))
                }
              >
                <option value="">Seleccionar…</option>
                {consultasAsignables.map((consulta) => (
                  <option key={consulta.id} value={consulta.id}>
                    {etiquetaConsultaParaTurno(consulta)}
                  </option>
                ))}
              </OptionCombobox>
            </Field>
          ) : (
            <div className="space-y-3">
              <Field label="Motivo *" id="cita-hc-motivo">
                <input
                  id="cita-hc-motivo"
                  className={fieldClass}
                  value={hcModalDraft.motivo}
                  onChange={(e) =>
                    setHcModalDraft((d) => ({ ...d, motivo: e.target.value }))
                  }
                  placeholder="Control, vacunación, consulta…"
                />
              </Field>
              <Field label="Anamnesis" id="cita-hc-ana">
                <textarea
                  id="cita-hc-ana"
                  rows={2}
                  className={fieldClass}
                  value={hcModalDraft.anamnesis}
                  onChange={(e) =>
                    setHcModalDraft((d) => ({ ...d, anamnesis: e.target.value }))
                  }
                />
              </Field>
              <Field label="Diagnóstico" id="cita-hc-dx">
                <textarea
                  id="cita-hc-dx"
                  rows={2}
                  className={fieldClass}
                  value={hcModalDraft.diagnostico}
                  onChange={(e) =>
                    setHcModalDraft((d) => ({ ...d, diagnostico: e.target.value }))
                  }
                />
              </Field>
            </div>
          )}

          {hcModalError ? <p className="text-sm text-red-700">{hcModalError}</p> : null}
        </div>
      </PanelModal>
    </form>
  );
}
