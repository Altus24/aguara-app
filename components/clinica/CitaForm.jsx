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
import RegistrarClienteMascotaPanel from "@/components/clinica/RegistrarClienteMascotaPanel";
import HistoriaClinicaTurnoField from "@/components/clinica/HistoriaClinicaTurnoField";
import VacunacionTurnoField, {
  DatePickerDdMmYy,
  useVigenciaDesparasitacion,
} from "@/components/clinica/VacunacionTurnoField";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import MascotaRegistroFields, {
  emptyPetFormConCabecera,
  especieParaGuardar,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import {
  listarDisponibilidadVeterinarios,
  validarDisponibilidadVeterinario,
} from "@/lib/chapitas/agendaDisponibilidad";
import { fechaHoraLocalDesdeValor } from "@/lib/chapitas/agendaSlots";
import {
  CITA_ESTADOS,
  actualizarCita,
  crearCita,
  crearConsulta,
  crearPaciente,
  listarConsultasParaVincularCita,
  obtenerConsultaPorCitaId,
  vincularConsultaACita,
} from "@/lib/chapitas/clinicaOps";
import {
  esServicioVacunacion,
  filtrarServiciosParaTurno,
  filtrarVeterinariosPorServicio,
  listarServiciosActivos,
  validarVeterinarioOfreceServicio,
} from "@/lib/chapitas/clinicas";
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from "@/lib/chapitas/mascotasTutor";
import {
  VET_SEGUN_DISPONIBILIDAD,
  elegirVeterinarioSegunDisponibilidad,
} from "@/lib/chapitas/tutorPortal";
import {
  cargasPendientesDe,
  guardarCargasPendientesCita,
  hoyISO,
  motivoVacunacionTurno,
  registrarVacunacionTurno,
  validarDesparasitacionTurno,
  validarVacunacionTurno,
} from "@/lib/chapitas/vacunacionTurno";
import { vacunasParaEspecie } from "@/lib/chapitas/vacunas";
import { confirmGuardar } from "@/lib/confirmAction";

const SIN_CARGAS = { vacunacion: null, desparasitacion: null };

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
  /** Asignar horario desde lista de espera: reutiliza el servicio y veterinario ya elegidos. */
  asignarListaEspera = false,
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
  });
  const [pacientesLocal, setPacientesLocal] = useState(pacientes || []);
  const [clientesLocal, setClientesLocal] = useState(clientes || []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [consultasAsignables, setConsultasAsignables] = useState([]);
  const [loadingConsultas, setLoadingConsultas] = useState(false);
  const [hcNueva, setHcNueva] = useState(null);
  const [showNuevoCliente, setShowNuevoCliente] = useState(false);
  const [serviciosClinica, setServiciosClinica] = useState(() => servicios || []);
  const [loadingServiciosClinica, setLoadingServiciosClinica] = useState(Boolean(clinicaId));
  /** Resultado del filtro de vets para el día y servicio indicados en `key`. */
  const [filtroVets, setFiltroVets] = useState(null);
  const [editarDatosEspera, setEditarDatosEspera] = useState(false);
  const [showNuevaMascota, setShowNuevaMascota] = useState(false);
  const [petForm, setPetForm] = useState(() => emptyPetFormConCabecera(clinicaId));
  const [cargasElegidas, setCargas] = useState(SIN_CARGAS);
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
        setLoadingServiciosClinica(false);
        return;
      }
      setLoadingServiciosClinica(true);
      try {
        const rows = await listarServiciosActivos(clinicaId);
        if (!cancelled) setServiciosClinica(rows || []);
      } catch {
        if (!cancelled) setServiciosClinica(servicios || []);
      } finally {
        if (!cancelled) setLoadingServiciosClinica(false);
      }
    }
    loadServiciosClinica();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  const segunDisponibilidad = form.veterinario_id === VET_SEGUN_DISPONIBILIDAD;
  // El servicio se elige antes que el veterinario: toda la oferta activa de la clínica.
  const serviciosDisponibles = useMemo(
    () => filtrarServiciosParaTurno({ serviciosClinica }),
    [serviciosClinica],
  );
  // Una sola declaración: fecha/hora del inicio (usada por filtros de vet y slots).
  const { fechaISO: fechaSeleccionada, hora: horaSeleccionada } = fechaHoraLocalDesdeValor(
    form.inicio,
  );
  const servicioSeleccionado =
    serviciosDisponibles.find((s) => String(s.id) === String(form.servicio_id)) ||
    null;
  // Solo en altas: al editar se duplicarían los registros ya creados.
  const esVacunacion =
    !editingId &&
    Boolean(form.paciente_id) &&
    !["cancelada", "no_asistio"].includes(form.estado) &&
    esServicioVacunacion(servicioSeleccionado);
  const servicioRequerido =
    !editingId && (serviciosClinica || []).some((s) => s && s.activo !== false);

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
  const fechaAplicacion = fechaSeleccionada || hoyISO();
  const vigenciaDesparasitacion = useVigenciaDesparasitacion(
    form.paciente_id,
    pacienteSeleccionado?.mascota_chapita_id || null,
    esVacunacion,
  );

  // Si cambia la especie de la mascota, se vacían las vacunas del catálogo que ya no aplican.
  const cargas = useMemo(() => {
    const vacunacion = cargasElegidas.vacunacion;
    if (!vacunacion) return cargasElegidas;
    const catalogoAmplio = vacunasParaEspecie("");
    const incompatible = (v) =>
      !v.otra && catalogoAmplio.includes(v.nombre) && !opcionesVacuna.includes(v.nombre);
    if (!vacunacion.vacunas.some(incompatible)) return cargasElegidas;
    return {
      ...cargasElegidas,
      vacunacion: {
        ...vacunacion,
        vacunas: vacunacion.vacunas.map((v) => (incompatible(v) ? { ...v, nombre: "" } : v)),
      },
    };
  }, [cargasElegidas, opcionesVacuna]);

  // Lista de espera: respeta el horario de atención aunque el turno esté ocupado.
  const esListaEspera = form.estado === "lista_espera";
  const campoSlots = esListaEspera ? "slotsDia" : "slotsLibres";
  const faltaHorario = !fechaSeleccionada || !horaSeleccionada;
  const faltaServicio =
    !form.servicio_id && (servicioRequerido || (!editingId && loadingServiciosClinica));
  const vetsFiltroKey = [
    form.servicio_id || "",
    servicioSeleccionado?.nombre || "",
    clinicaId || "",
    editingId || "",
    fechaSeleccionada,
    (vets || []).map((v) => `${v.id}:${v.activo !== false}:${v.especialidad || ""}`).join(","),
  ].join("|");

  // Carga los vets del servicio y su agenda del día; la hora se filtra en memoria.
  useEffect(() => {
    let cancelled = false;
    async function loadFiltroVets() {
      const base = (vets || []).filter((v) => v.activo !== false);
      try {
        const compatibles = form.servicio_id
          ? await filtrarVeterinariosPorServicio(
              base,
              servicioSeleccionado || { id: form.servicio_id },
            )
          : base;
        const agenda = await listarDisponibilidadVeterinarios({
          clinicaId,
          veterinarioIds: compatibles.map((v) => v.id),
          fechaISO: fechaSeleccionada,
          citaIdExcluir: editingId || null,
        });
        if (!cancelled) setFiltroVets({ key: vetsFiltroKey, compatibles, agenda, error: "" });
      } catch (err) {
        if (!cancelled) {
          setFiltroVets({
            key: vetsFiltroKey,
            compatibles: [],
            agenda: new Map(),
            error: err instanceof Error ? err.message : "No se pudo verificar disponibilidad.",
          });
        }
      }
    }
    loadFiltroVets();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vetsFiltroKey]);

  const filtroListo = filtroVets?.key === vetsFiltroKey;
  const vetsCompatibles = useMemo(
    () => (filtroListo ? filtroVets.compatibles : []),
    [filtroListo, filtroVets],
  );
  const vetsDisponibles = useMemo(() => {
    if (!filtroListo || faltaHorario || faltaServicio) return [];
    return vetsCompatibles.filter((v) =>
      filtroVets.agenda.get(String(v.id))?.[campoSlots].includes(horaSeleccionada),
    );
  }, [
    filtroListo,
    filtroVets,
    vetsCompatibles,
    faltaHorario,
    faltaServicio,
    campoSlots,
    horaSeleccionada,
  ]);

  const vetElegidoDisponible = segunDisponibilidad
    ? !esListaEspera && vetsDisponibles.length > 0
    : vetsDisponibles.some((v) => String(v.id) === String(form.veterinario_id));

  const reusarDatosEspera = asignarListaEspera && !editarDatosEspera;
  const servicioFijo =
    reusarDatosEspera &&
    Boolean(initial?.servicio_id) &&
    String(form.servicio_id) === String(initial.servicio_id);
  const vetInicial = asignarListaEspera
    ? (vets || []).find(
        (v) => String(v.id) === String(initial?.veterinario_id) && v.activo !== false,
      ) || null
    : null;
  // El vet de la lista de espera se mantiene aunque el horario actual no esté libre.
  const vetFijo =
    reusarDatosEspera &&
    Boolean(vetInicial) &&
    String(form.veterinario_id) === String(vetInicial.id) &&
    (!filtroListo ||
      Boolean(filtroVets.error) ||
      vetsCompatibles.some((v) => String(v.id) === String(vetInicial.id)));

  // Si el vet elegido deja de cumplir horario o servicio, lo limpiamos.
  useEffect(() => {
    if (vetFijo) return;
    if (!form.veterinario_id || !filtroListo || faltaServicio || faltaHorario) return;
    if (filtroVets.error || vetElegidoDisponible) return;
    setForm((f) => ({ ...f, veterinario_id: "" }));
  }, [
    form.veterinario_id,
    filtroListo,
    filtroVets,
    faltaServicio,
    faltaHorario,
    vetElegidoDisponible,
    vetFijo,
  ]);

  // Si el servicio elegido ya no está activo en la clínica, limpiarlo.
  useEffect(() => {
    if (!form.servicio_id || loadingServiciosClinica) return;
    if (serviciosDisponibles.some((s) => String(s.id) === String(form.servicio_id))) {
      return;
    }
    setForm((f) => ({ ...f, servicio_id: "" }));
  }, [form.servicio_id, serviciosDisponibles, loadingServiciosClinica]);

  const vetConcreto =
    Boolean(form.veterinario_id) && !segunDisponibilidad && (vetElegidoDisponible || vetFijo);
  const slotsLibres = useMemo(() => {
    if (!filtroListo) return [];
    if (vetConcreto) {
      return filtroVets.agenda.get(String(form.veterinario_id))?.[campoSlots] || [];
    }
    const horas = new Set();
    for (const data of filtroVets.agenda.values()) {
      data[campoSlots].forEach((h) => horas.add(h));
    }
    return [...horas].sort();
  }, [filtroListo, filtroVets, campoSlots, vetConcreto, form.veterinario_id]);

  // Al abrir la lista de espera o asignarle horario, ajusta la hora al turno más cercano.
  const ajustarHoraInicialRef = useRef(
    (!editingId && initial?.estado === "lista_espera") || asignarListaEspera,
  );
  useEffect(() => {
    if (!ajustarHoraInicialRef.current || !filtroListo || !slotsLibres.length) return;
    if (asignarListaEspera && loadingServiciosClinica) return;
    ajustarHoraInicialRef.current = false;
    if (slotsLibres.includes(horaSeleccionada)) return;
    const hora = slotsLibres.find((h) => h >= horaSeleccionada) || slotsLibres.at(-1);
    const inicio = combineFechaHora(fechaSeleccionada, hora);
    setForm((f) => ({ ...f, inicio, fin: addMinutesToLocalInput(inicio, SLOT_MINUTES) }));
  }, [
    filtroListo,
    slotsLibres,
    horaSeleccionada,
    fechaSeleccionada,
    asignarListaEspera,
    loadingServiciosClinica,
  ]);

  const disponibilidadMsg = (() => {
    if (!filtroListo || !fechaSeleccionada) return "";
    if (filtroVets.error) return filtroVets.error;
    if (!vetsCompatibles.length) {
      return form.servicio_id
        ? "Ningún veterinario atiende ese tipo de consulta."
        : "Esta clínica no tiene veterinarios activos para turnos.";
    }
    if (vetFijo) {
      const agendaVet = filtroVets.agenda.get(String(vetInicial.id));
      if (!agendaVet?.horarios.length) {
        return `${vetInicial.nombre} no tiene horarios cargados.`;
      }
      if (!agendaVet.slotsDia.length) {
        return `${vetInicial.nombre} no atiende ese día. Elegí otra fecha.`;
      }
      if (!slotsLibres.length) {
        return `${vetInicial.nombre} no tiene turnos libres ese día. Elegí otra fecha.`;
      }
      if (horaSeleccionada && !slotsLibres.includes(horaSeleccionada)) {
        return `Esa hora no está libre para ${vetInicial.nombre}. Elegí uno de sus turnos disponibles.`;
      }
      return "";
    }
    const agendas = [...filtroVets.agenda.values()];
    if (!agendas.some((a) => a.horarios.length)) {
      return "Ningún veterinario tiene horarios cargados. Configurá su agenda antes de agendar.";
    }
    if (!agendas.some((a) => a.slotsDia.length)) {
      return "No hay atención ese día según la agenda de los veterinarios.";
    }
    if (!slotsLibres.length) return "No quedan turnos libres ese día.";
    if (horaSeleccionada && !slotsLibres.includes(horaSeleccionada)) {
      return esListaEspera
        ? "Esa hora está fuera del horario de atención. Elegí uno de los horarios disponibles."
        : "Esa hora no está libre. Elegí uno de los turnos disponibles.";
    }
    return "";
  })();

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
    if (clienteId !== form.cliente_id) setHcNueva(null);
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
  }

  function vincularHc({ consultaId, nueva }) {
    setHcNueva(nueva || null);
    setForm((f) => ({ ...f, consulta_id: nueva ? "" : consultaId }));
  }

  function desvincularHc() {
    setForm((f) => ({ ...f, consulta_id: "" }));
    setHcNueva(null);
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
    ajustarHoraInicialRef.current = false;
    setForm((f) => ({
      ...f,
      inicio: value,
      fin: value ? addMinutesToLocalInput(value, SLOT_MINUTES) : "",
    }));
  }

  function onSlotClick(hora) {
    if (!fechaSeleccionada) return;
    ajustarHoraInicialRef.current = false;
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
    if (!editingId && loadingServiciosClinica && !serviciosClinica?.length) {
      setError("Esperá a que carguen los servicios de la clínica.");
      return;
    }
    if (servicioRequerido && !form.servicio_id) {
      setError("Elegí el tipo de consulta / servicio.");
      return;
    }
    if (!form.veterinario_id) {
      setError("Elegí un veterinario para validar su disponibilidad.");
      return;
    }
    if (!vetElegidoDisponible) {
      setError(
        !filtroListo
          ? "Esperá a que se verifique la disponibilidad de los veterinarios."
          : disponibilidadMsg || "Elegí un veterinario disponible para ese horario y servicio.",
      );
      return;
    }
    if (esVacunacion) {
      if (!cargas.vacunacion && !cargas.desparasitacion) {
        setError("Marcá vacunación, desparasitación o ambas.");
        return;
      }
      const invalid =
        validarVacunacionTurno(cargas.vacunacion, fechaAplicacion) ||
        validarDesparasitacionTurno(cargas.desparasitacion, fechaAplicacion);
      if (invalid) {
        setError(invalid);
        return;
      }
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
      if (esListaEspera) {
        await validarDisponibilidadVeterinario({
          clinicaId,
          veterinarioId: vetAsignado,
          inicio: form.inicio,
          fin: form.fin || null,
          citaIdExcluir: editingId,
          requerirVeterinario: true,
          permitirOcupado: true,
        });
        await validarVeterinarioOfreceServicio(vetAsignado, form.servicio_id);
      } else {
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
      if (!finISO && form.inicio) {
        finISO = new Date(
          new Date(form.inicio).getTime() + SLOT_MINUTES * 60 * 1000,
        ).toISOString();
      }
      if (!form.inicio) finISO = null;
      const payload = {
        paciente_id: form.paciente_id || null,
        cliente_id: form.cliente_id || null,
        veterinario_id: vetAsignado,
        servicio_id: form.servicio_id || null,
        // En lista de espera es un horario de referencia: no ocupa lugar en la agenda.
        inicio: form.inicio ? new Date(form.inicio).toISOString() : null,
        fin: finISO,
        estado: form.estado,
        motivo: form.motivo || (esVacunacion ? motivoVacunacionTurno(cargas) : ""),
        notas: form.notas,
      };
      // Siempre UPDATE si hay id: reprogramar no debe crear otra cita.
      const saved = editingId
        ? await actualizarCita(editingId, payload)
        : await crearCita(clinicaId, payload);
      if (saved?.id && form.paciente_id) {
        try {
          if (hcNueva) {
            const creada = await crearConsulta(clinicaId, {
              paciente_id: form.paciente_id,
              cliente_id: form.cliente_id || null,
              veterinario_id: vetAsignado,
              fecha: payload.inicio || new Date().toISOString(),
              motivo: hcNueva.motivo,
              anamnesis: hcNueva.anamnesis || null,
              diagnostico: hcNueva.diagnostico || null,
            });
            await vincularConsultaACita({
              clinicaId,
              citaId: saved.id,
              consultaId: creada.id,
              pacienteId: form.paciente_id,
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

      if (esVacunacion && saved?.id) {
        try {
          await guardarCargasPendientesCita(saved, cargasPendientesDe(cargas));
          await registrarVacunacionTurno({
            clinicaId,
            pacienteId: form.paciente_id,
            clienteId: form.cliente_id,
            veterinarioId: vetAsignado,
            fecha: fechaAplicacion,
            notas: form.notas,
            vacunacion: cargas.vacunacion,
            desparasitacion: cargas.desparasitacion,
            vigenciaDias: vigenciaDesparasitacion,
          });
        } catch (cargaErr) {
          throw new Error(
            `El turno se guardó, pero no se pudo registrar la vacunación o desparasitación: ${
              cargaErr instanceof Error ? cargaErr.message : "error desconocido"
            }`,
          );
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
                placeholder="Seleccionar cliente…"
                emptyLabel={clientesOpts.length ? undefined : "No hay clientes cargados"}
                onChange={(e) => onClienteChange(e.target.value)}
              >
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
                placeholder={
                  !form.cliente_id
                    ? "Primero elegí el cliente…"
                    : mascotasDelCliente.length
                      ? "Seleccionar mascota…"
                      : "Este cliente no tiene mascotas cargadas"
                }
                emptyLabel={
                  mascotasDelCliente.length
                    ? undefined
                    : "Este cliente no tiene mascotas cargadas"
                }
                onChange={(e) => onPacienteChange(e.target.value)}
              >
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

        {servicioFijo || vetFijo ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/80 p-3 sm:col-span-2">
            <dl className="min-w-0 space-y-1 text-sm">
              {servicioFijo ? (
                <div>
                  <dt className="inline text-stone-500">Servicio: </dt>
                  <dd className="inline font-medium text-aguara-ink">
                    {servicioSeleccionado?.nombre ||
                      initial?.clinica_servicios?.nombre ||
                      "Servicio asignado"}
                  </dd>
                </div>
              ) : null}
              {vetFijo ? (
                <div>
                  <dt className="inline text-stone-500">Veterinario: </dt>
                  <dd className="inline font-medium text-aguara-ink">{vetInicial.nombre}</dd>
                </div>
              ) : null}
            </dl>
            <button
              type="button"
              className="shrink-0 text-sm font-medium text-aguara-orange hover:underline"
              onClick={() => setEditarDatosEspera(true)}
            >
              Cambiar
            </button>
          </div>
        ) : null}

        <Field
          label="Inicio"
          id="cita-ini"
          className={simplificarHorario ? "sm:col-span-2" : ""}
        >
          <DateTimeLocalDdMmYy
            id="cita-ini"
            value={form.inicio}
            onChange={onInicioChange}
            required
          />
        </Field>
        {simplificarHorario ? null : (
          <Field label="Fin" id="cita-fin">
            <DateTimeLocalDdMmYy
              id="cita-fin"
              value={form.fin}
              onChange={(value) => setForm((f) => ({ ...f, fin: value }))}
            />
          </Field>
        )}
        {fechaSeleccionada ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 sm:col-span-2">
            <p className="text-sm font-medium text-aguara-ink">
              {esListaEspera
                ? vetConcreto
                  ? "Horarios de atención del veterinario"
                  : "Horarios de atención"
                : vetConcreto
                  ? "Turnos libres del veterinario"
                  : "Turnos libres"}
              {` · ${formatDate(fechaSeleccionada)}`}
            </p>
            {!filtroListo ? (
              <p className="mt-2 text-xs text-stone-500">Verificando agenda…</p>
            ) : disponibilidadMsg ? (
              <p className="mt-2 text-sm text-amber-800">{disponibilidadMsg}</p>
            ) : null}
            {slotsLibres.length > 0 ? (
              <div className="mt-2 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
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
          </div>
        ) : null}
        {servicioFijo ? null : (
        <Field
          label={servicioRequerido ? "Tipo de consulta / servicio *" : "Tipo de consulta / servicio"}
          id="cita-srv"
          help="Oferta activa de la clínica (Configuración → Perfil)."
        >
          <OptionCombobox
            id="cita-srv"
            className={fieldClass}
            value={form.servicio_id}
            required={servicioRequerido}
            placeholder={
              editingId
                ? undefined
                : serviciosDisponibles.length
                  ? "Seleccionar…"
                  : loadingServiciosClinica
                    ? "Cargando…"
                    : "Sin servicios disponibles"
            }
            emptyLabel={
              serviciosDisponibles.length
                ? undefined
                : loadingServiciosClinica
                  ? "Cargando…"
                  : "Sin servicios disponibles"
            }
            onChange={(e) => setForm((f) => ({ ...f, servicio_id: e.target.value }))}
          >
            {editingId ? <option value="">Sin servicio</option> : null}
            {serviciosDisponibles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </OptionCombobox>
          {!serviciosClinica?.length && !loadingServiciosClinica ? (
            <p className="mt-1 text-xs text-amber-700">
              La clínica no tiene servicios activos. Activá los que ofrezcan en Configuración →
              Perfil.
            </p>
          ) : null}
        </Field>
        )}
        {vetFijo ? null : (
        <Field
          label="Veterinario *"
          id="cita-vet"
          help={
            segunDisponibilidad
              ? "Si hay un solo veterinario libre se asigna solo; si hay varios, elegí uno específico en la lista."
              : esListaEspera
                ? "Solo veterinarios que atienden el servicio y trabajan en el horario elegido."
                : "Solo veterinarios que atienden el servicio y están libres en el horario elegido."
          }
        >
          <OptionCombobox
            id="cita-vet"
            className={fieldClass}
            value={vetElegidoDisponible ? form.veterinario_id : ""}
            required
            disabled={faltaHorario || faltaServicio || !filtroListo}
            placeholder={
              faltaHorario
                ? "Primero elegí fecha y horario…"
                : faltaServicio
                  ? "Primero elegí el servicio…"
                  : !filtroListo
                    ? "Buscando veterinarios…"
                    : vetsDisponibles.length
                      ? "Seleccionar…"
                      : "Sin veterinarios disponibles"
            }
            emptyLabel={
              vetsDisponibles.length
                ? undefined
                : (vets || []).length
                  ? "Sin veterinarios disponibles"
                  : "No hay veterinarios cargados"
            }
            onChange={(e) =>
              setForm((f) => ({ ...f, veterinario_id: e.target.value }))
            }
          >
            {vetsDisponibles.length > 0 && !esListaEspera ? (
              <option value={VET_SEGUN_DISPONIBILIDAD}>Según disponibilidad</option>
            ) : null}
            {vetsDisponibles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
                {v.especialidad ? ` · ${v.especialidad}` : ""}
              </option>
            ))}
          </OptionCombobox>
          {faltaHorario || faltaServicio || !filtroListo ? null : filtroVets.error ? (
            <p className="mt-1 text-xs text-red-700">{filtroVets.error}</p>
          ) : form.servicio_id && vetsCompatibles.length === 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              Ningún veterinario tiene asignado este servicio. Asignalos en Configuración →
              Equipo (servicios del vet), o elegí otro tipo de consulta.
            </p>
          ) : vetsCompatibles.length > 0 && vetsDisponibles.length === 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              {form.servicio_id
                ? "Ningún veterinario que atiende este servicio"
                : "Ningún veterinario"}{" "}
              {esListaEspera ? "trabaja" : "está libre"}{" "}
              a las {horaSeleccionada}. Elegí otro horario.
            </p>
          ) : vetsDisponibles.length > 0 ? (
            <p className="mt-1 text-xs text-stone-500">
              {vetsDisponibles.length} veterinario
              {vetsDisponibles.length === 1 ? " disponible" : "s disponibles"} a las{" "}
              {horaSeleccionada}
              {form.servicio_id ? " para este servicio" : ""}.
            </p>
          ) : null}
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
            <HistoriaClinicaTurnoField
              key={form.paciente_id}
              consultas={consultasAsignables}
              loading={loadingConsultas}
              consultaId={form.consulta_id}
              hcNueva={hcNueva}
              motivoSugerido={form.motivo}
              onVincular={vincularHc}
              onDesvincular={desvincularHc}
            />
          </div>
        ) : null}
      </div>

      {esVacunacion ? (
        <VacunacionTurnoField
          value={cargas}
          onChange={setCargas}
          especie={especieParaVacunas}
          fecha={fechaAplicacion}
          vigenciaDias={vigenciaDesparasitacion}
          luegoPorDefecto={
            form.estado === "lista_espera" ||
            (form.estado !== "finalizada" && fechaAplicacion > hoyISO())
          }
        />
      ) : !editingId && !form.paciente_id && esServicioVacunacion(servicioSeleccionado) ? (
        <p className="text-sm text-stone-500">
          Elegí una mascota para cargar la vacunación o desparasitación.
        </p>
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
    </form>
  );
}
