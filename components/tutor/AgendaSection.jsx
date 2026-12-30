"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useMemo, useRef, useState } from "react";

import { ClinicaLogoMark } from "@/components/clinica/ui";
import {
  IconBuilding,
  IconCalendar,
  IconCheck,
  IconClock,
  IconEdit,
  IconEye,
  IconMapPin,
  IconPaw,
  IconPhone,
  IconPlus,
  IconX,
} from "@/components/panel/icons";
import { PanelModal, PanelPageHeader } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";
import ClinicasTurnoMapa from "@/components/tutor/ClinicasTurnoMapa";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import {
  Field,
  cardClass,
  fieldClass,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";
import { confirmAccion, confirmGuardar } from "@/lib/confirmAction";
import {
  esHorarioCitaPasado,
  etiquetaEstado,
  etiquetaEstadoCitaTutor,
} from "@/lib/chapitas/clinicaOps";
import {
  coordsDesdeMapsUrl,
  distanciaKm,
  formatDistanciaKm,
  scoreCercaniaTexto,
} from "@/lib/chapitas/clinicaCercania";
import {
  filtrarVeterinariosPorServicio,
  listarServiciosActivos,
  servicioRequiereOrdenMedica,
} from "@/lib/chapitas/clinicas";
import { parseAppDate } from "@/lib/dateFormat";
import {
  VET_SEGUN_DISPONIBILIDAD,
  cancelarCitaTutor,
  listarCitasTutor,
  listarClinicasParaTurnos,
  listarEspecialidadesPorClinica,
  listarEspecialidadesVetPorClinica,
  listarMascotasTutorCompletas,
  listarSlotsSegunDisponibilidad,
  listarVeterinariosParaTurnos,
  otorgarCompartirHcTutor,
  solicitarTurnoTutor,
  tutorTienePermisoHcConClinica,
} from "@/lib/chapitas/tutorPortal";

const ESTADOS_ACCIONABLES_TUTOR = new Set(["pendiente", "confirmada", "lista_espera"]);

const turnoCardClass =
  "rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatFechaLarga(iso) {
  const date = parseAppDate(iso);
  if (!date) return "A coordinar";
  const raw = date.toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "2-digit",
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function formatHoraAmPm(iso) {
  const date = parseAppDate(iso);
  if (!date) return "—";
  let hours = date.getHours();
  const minutes = pad2(date.getMinutes());
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

function normBusqueda(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function servicioEsDomicilio(nombre) {
  const n = normBusqueda(nombre);
  return n.includes("domicilio");
}

function servicioEsTipoDomicilio(servicio) {
  return (
    String(servicio?.codigo || "").toLowerCase() === "domicilio" ||
    servicioEsDomicilio(servicio?.nombre)
  );
}

function clinicaAtiendeDomicilio(clinica, servicios) {
  if (clinica?.sin_local_comercial) return true;
  if (Array.isArray(clinica?.zonas_cobertura) && clinica.zonas_cobertura.length) {
    return true;
  }
  return (servicios || []).some(servicioEsDomicilio);
}

function lugaresDeClinica(clinica) {
  const lugares = [];
  const seen = new Set();
  function add(raw) {
    const label = String(raw || "").trim();
    if (!label) return;
    const key = normBusqueda(label);
    if (!key || seen.has(key)) return;
    seen.add(key);
    lugares.push(label);
  }
  for (const zona of clinica?.zonas_cobertura || []) add(zona);
  const ciudad = String(clinica?.ciudad || "").trim();
  if (ciudad.includes(",")) {
    ciudad.split(",").forEach(add);
  } else {
    add(ciudad);
  }
  return lugares;
}

function clinicaEnCiudad(clinica, ciudad) {
  const wanted = normBusqueda(ciudad);
  if (!wanted) return true;
  return lugaresDeClinica(clinica).some((lugar) => {
    const n = normBusqueda(lugar);
    return n === wanted || n.includes(wanted) || wanted.includes(n);
  });
}

function valoresUnicosOrdenados(map) {
  const byNorm = new Map();
  for (const list of map.values()) {
    for (const item of list || []) {
      const label = String(item || "").trim();
      if (!label) continue;
      const key = normBusqueda(label);
      if (key && !byNorm.has(key)) byNorm.set(key, label);
    }
  }
  return [...byNorm.values()].sort((a, b) => a.localeCompare(b, "es"));
}

function clinicaTieneValor(lista, wanted) {
  const needle = normBusqueda(wanted);
  if (!needle) return true;
  return (lista || []).some((item) => normBusqueda(item) === needle);
}

const TIPOS_BUSQUEDA_CLINICA = [
  { value: "nombre", label: "Por nombre" },
  { value: "ciudad", label: "Por ciudad" },
  { value: "especialidad", label: "Por especialidad" },
  { value: "servicio", label: "Por servicio" },
];

function placeholderValorFiltroClinica(tipo) {
  if (tipo === "nombre") return "Elegí una veterinaria";
  if (tipo === "ciudad") return "Elegí una ciudad";
  if (tipo === "especialidad") return "Elegí una especialidad";
  if (tipo === "servicio") return "Elegí un servicio";
  return "Elegí una opción";
}

function etiquetaLugarClinica(clinica) {
  const lugares = lugaresDeClinica(clinica);
  if (lugares.length) return lugares.join(", ");
  return [clinica?.direccion, clinica?.ciudad, clinica?.provincia]
    .filter(Boolean)
    .join(" · ");
}

function petFromCita(cita, petsByPacienteId) {
  const clinico = cita.clinica_pacientes || {};
  const linked = cita.paciente_id ? petsByPacienteId.get(cita.paciente_id) : null;
  return {
    nombre: clinico.nombre || linked?.nombre || "Mascota",
    raza: clinico.raza || linked?.raza || clinico.especie || linked?.especie || "",
    foto_url: clinico.foto_url || linked?.foto_url || null,
  };
}

function mascotaDeCita(cita, mascotas) {
  if (!cita || !Array.isArray(mascotas) || mascotas.length === 0) return null;

  if (cita.paciente_id) {
    const byClinico = mascotas.find(
      (m) => m.paciente_clinico_id && String(m.paciente_clinico_id) === String(cita.paciente_id),
    );
    if (byClinico) return byClinico;
  }

  const chapitaId =
    cita.clinica_pacientes?.mascota_chapita_id ||
    cita.clinica_pacientes?.chapita_codigo ||
    null;
  if (chapitaId) {
    const byChapita = mascotas.find((m) => String(m.chapita_id) === String(chapitaId));
    if (byChapita) return byChapita;
  }

  const nombre = String(cita.clinica_pacientes?.nombre || "")
    .trim()
    .toLowerCase();
  if (nombre) {
    const byNombre = mascotas.filter(
      (m) => String(m.nombre || "").trim().toLowerCase() === nombre,
    );
    if (byNombre.length === 1) return byNombre[0];
  }

  return mascotas.length === 1 ? mascotas[0] : null;
}

function clinicaFromCita(cita, clinicasById) {
  const joined = cita.clinicas || {};
  const listed = cita.clinica_id ? clinicasById.get(cita.clinica_id) : null;
  return {
    id: joined.id || listed?.id || cita.clinica_id || null,
    nombre: joined.nombre || listed?.nombre || "Clínica",
    ciudad: joined.ciudad || listed?.ciudad || null,
    direccion: joined.direccion || listed?.direccion || null,
    telefono: joined.telefono || listed?.telefono || null,
    maps_url: joined.maps_url || listed?.maps_url || null,
    logo_url: joined.logo_url || listed?.logo_url || null,
  };
}

function DireccionClinicaLink({ clinica, className = "text-sm text-slate-600" }) {
  const label = [clinica?.direccion, clinica?.ciudad].filter(Boolean).join(" · ");
  if (!label) return null;
  const mapsUrl = clinica?.maps_url?.trim() || "";
  return (
    <p className={`flex items-start gap-2 ${className}`}>
      <IconMapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F26419]" />
      {mapsUrl ? (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[#F26419] hover:underline"
        >
          {label}
        </a>
      ) : (
        <span>{label}</span>
      )}
    </p>
  );
}

function EstadoTurnoBadge({ estado, label }) {
  const text = label || etiquetaEstado(estado) || estado;
  const porConfirmarAsistencia = text === "Por confirmar asistencia";
  const confirmed = estado === "confirmada" && !porConfirmarAsistencia;
  const pending =
    porConfirmarAsistencia || estado === "pendiente" || estado === "lista_espera";
  const tone = confirmed
    ? "bg-emerald-50 text-emerald-700 ring-emerald-600/15"
    : pending
      ? "bg-amber-50 text-amber-800 ring-amber-600/15"
      : estado === "cancelada" || estado === "no_asistio"
        ? "bg-red-50 text-red-700 ring-red-600/15"
        : "bg-slate-100 text-slate-700 ring-slate-500/15";

  return (
    <span
      className={`inline-flex w-fit max-w-full self-start items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tone}`}
    >
      {confirmed ? (
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white">
          <IconCheck className="h-2.5 w-2.5" />
        </span>
      ) : null}
      {text}
    </span>
  );
}

function citaAccionableTutor(cita) {
  return ESTADOS_ACCIONABLES_TUTOR.has(cita?.estado) && !esHorarioCitaPasado(cita);
}

function PetAvatar({ nombre, fotoUrl, size = "lg" }) {
  const box = size === "sm" ? "size-10 text-sm" : "size-14 text-lg";
  if (fotoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={fotoUrl}
        alt={nombre || ""}
        className={`${box} shrink-0 rounded-full object-cover ring-1 ring-slate-200`}
      />
    );
  }
  return (
    <span
      className={`inline-flex ${box} shrink-0 items-center justify-center rounded-full bg-[#FFF1E8] font-semibold text-[#F26419]`}
    >
      {(nombre?.trim()?.charAt(0) || "·").toUpperCase()}
    </span>
  );
}

function ClinicaNombreContacto({ clinica }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const nombre = clinica?.nombre || "Clínica";
  const direccion = [clinica?.direccion, clinica?.ciudad].filter(Boolean).join(" · ");
  const telefono = clinica?.telefono?.trim() || "";
  const tieneContacto = Boolean(direccion || telefono);

  useEffect(() => {
    if (!open) return;
    function onDoc(e) {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!tieneContacto) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-slate-600">
        <IconBuilding className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate">{nombre}</span>
      </p>
    );
  }

  return (
    <div className="relative min-w-0" ref={rootRef}>
      <button
        type="button"
        className="flex max-w-full items-center gap-1.5 text-left text-sm text-slate-600 transition hover:text-[#F26419]"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Ver dirección y teléfono"
        onClick={() => setOpen((v) => !v)}
      >
        <IconBuilding className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate font-medium underline decoration-slate-300 underline-offset-2">
          {nombre}
        </span>
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={`Contacto de ${nombre}`}
          className="absolute left-0 z-30 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-lg"
        >
          <p className="text-sm font-semibold text-slate-900">{nombre}</p>
          {direccion ? <div className="mt-2"><DireccionClinicaLink clinica={clinica} /></div> : null}
          {telefono ? (
            <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <IconPhone className="h-4 w-4 shrink-0 text-[#F26419]" />
              <a
                href={`tel:${telefono.replace(/\s+/g, "")}`}
                className="font-medium text-[#F26419] hover:underline"
              >
                {telefono}
              </a>
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-400">Sin teléfono cargado</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function TurnoProximoCard({
  cita,
  pet,
  clinica,
  accionable,
  busy,
  onDetalles,
  onModificar,
  onCancelar,
}) {
  return (
    <article className={turnoCardClass}>
      <div className="flex items-start gap-3">
        <PetAvatar nombre={pet.nombre} fotoUrl={pet.foto_url} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-slate-900">{pet.nombre}</p>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-slate-500">
                <span className="truncate">{pet.raza || "Sin raza"}</span>
                <IconPaw className="h-3.5 w-3.5 shrink-0 text-[#F26419]" />
              </p>
            </div>
            <EstadoTurnoBadge estado={cita.estado} label={etiquetaEstadoCitaTutor(cita)} />
          </div>

          <div className="mt-2 space-y-1">
            <p className="flex items-start gap-2 text-sm text-slate-700">
              <IconCalendar className="mt-0.5 h-4 w-4 shrink-0 text-[#F26419]" />
              <span>{cita.inicio ? formatFechaLarga(cita.inicio) : "A coordinar"}</span>
            </p>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="flex items-center gap-2 text-sm text-slate-700">
                  <IconClock className="h-4 w-4 shrink-0 text-[#F26419]" />
                  <span>{cita.inicio ? formatHoraAmPm(cita.inicio) : "—"}</span>
                </p>
                <ClinicaNombreContacto clinica={clinica} />
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  className={`${secondaryBtnClass} !px-0 size-9`}
                  title="Ver detalles"
                  aria-label="Ver detalles"
                  onClick={onDetalles}
                >
                  <IconEye className="h-4 w-4" />
                </button>
                {accionable ? (
                  <button
                    type="button"
                    className={`${primaryBtnClass} !px-0 size-9`}
                    title="Modificar"
                    aria-label="Modificar"
                    disabled={busy}
                    onClick={onModificar}
                  >
                    <IconEdit className="h-4 w-4" />
                  </button>
                ) : null}
                {accionable ? (
                  <button
                    type="button"
                    className={`${secondaryBtnClass} !px-0 size-9 text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700`}
                    title="Cancelar turno"
                    aria-label="Cancelar turno"
                    disabled={busy}
                    onClick={onCancelar}
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function AgendaSection({
  tutor,
  prefill = null,
  onPrefillConsumed,
  isActive = true,
  refreshTick = 0,
}) {
  const [proximas, setProximas] = useState([]);
  const [pasadas, setPasadas] = useState([]);
  const [histExpandido, setHistExpandido] = useState(false);
  const [mascotas, setMascotas] = useState([]);
  const [clinicas, setClinicas] = useState([]);
  const [loading, setLoading] = useState(true);
  const loadedOnceRef = useRef(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [prefMascotaId, setPrefMascotaId] = useState(null);
  const [prefClinicaId, setPrefClinicaId] = useState(null);
  const [prefServicioId, setPrefServicioId] = useState(null);
  const [prefFecha, setPrefFecha] = useState(null);
  const [prefHora, setPrefHora] = useState(null);
  const [accionId, setAccionId] = useState("");
  const [detalleCita, setDetalleCita] = useState(null);

  function cerrarFormulario() {
    setShowForm(false);
    setEditing(null);
    setPrefMascotaId(null);
    setPrefClinicaId(null);
    setPrefServicioId(null);
    setPrefFecha(null);
    setPrefHora(null);
  }

  usePanelNestedView(Boolean(showForm), () => {
    if (!showForm) return false;
    cerrarFormulario();
    return true;
  });

  const permiteSolicitar = clinicas.length > 0;

  const petsByPacienteId = useMemo(() => {
    const map = new Map();
    for (const m of mascotas) {
      if (m.paciente_clinico_id) map.set(m.paciente_clinico_id, m);
    }
    return map;
  }, [mascotas]);

  const clinicasById = useMemo(() => {
    const map = new Map();
    for (const c of clinicas) {
      if (c.id) map.set(c.id, c);
    }
    return map;
  }, [clinicas]);

  async function handleCancelar(cita) {
    const cuando = cita.inicio ? formatDateTime(cita.inicio) : "este turno";
    if (
      !(await confirmAccion(
        `¿Cancelar el turno del ${cuando}? La clínica verá el turno como cancelado.`,
      ))
    ) {
      return;
    }
    setAccionId(cita.id);
    setError("");
    try {
      await cancelarCitaTutor(tutor.id, tutor.email, cita.id);
      setDetalleCita(null);
      void reload({ silent: true, citasOnly: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cancelar el turno.");
    } finally {
      setAccionId("");
    }
  }

  function openModificar(cita) {
    setShowForm(false);
    setEditing(cita);
    setDetalleCita(null);
  }

  async function reload({ silent = false, citasOnly = false } = {}) {
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      if (citasOnly && loadedOnceRef.current) {
        const citas = await listarCitasTutor(tutor.id, tutor.email);
        setProximas(citas.proximas);
        setPasadas(citas.pasadas);
        setDetalleCita((prev) => {
          if (!prev) return prev;
          return (
            [...(citas.proximas || []), ...(citas.pasadas || [])].find(
              (c) => c.id === prev.id,
            ) || null
          );
        });
        return;
      }
      const [citas, pets, clinics] = await Promise.all([
        listarCitasTutor(tutor.id, tutor.email),
        listarMascotasTutorCompletas(tutor.id, tutor.email, {
          includeClinicos: false,
        }),
        listarClinicasParaTurnos(),
      ]);
      setProximas(citas.proximas);
      setPasadas(citas.pasadas);
      setMascotas(pets.mascotas);
      setClinicas(clinics);
      loadedOnceRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la agenda.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadedOnceRef.current = false;
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutor.id, tutor.email]);

  useEffect(() => {
    if (!isActive || !loadedOnceRef.current) return;
    void reload({ silent: true, citasOnly: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, refreshTick]);

  useEffect(() => {
    if (!prefill?.openForm && !prefill?.mascotaId && !prefill?.clinicaId) return;
    if (loading) return;
    if (!permiteSolicitar || mascotas.length === 0) {
      onPrefillConsumed?.();
      return;
    }
    setPrefMascotaId(prefill.mascotaId || null);
    setPrefClinicaId(prefill.clinicaId || null);
    setPrefServicioId(prefill.servicioId || null);
    setPrefFecha(prefill.fecha || null);
    setPrefHora(prefill.hora || null);
    setEditing(null);
    setShowForm(Boolean(prefill.openForm || prefill.clinicaId));
    onPrefillConsumed?.();
  }, [prefill, loading, permiteSolicitar, mascotas.length, onPrefillConsumed]);

  const detallePet = detalleCita ? petFromCita(detalleCita, petsByPacienteId) : null;
  const detalleClinica = detalleCita
    ? clinicaFromCita(detalleCita, clinicasById)
    : null;

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title="Turnos"
        subtitle="Próximas citas y solicitud de turnos en clínicas"
        action={
          permiteSolicitar && mascotas.length > 0 ? (
            <button
              type="button"
              className={primaryBtnClass}
              onClick={() => {
                setEditing(null);
                setShowForm(true);
              }}
            >
              <IconPlus className="h-4 w-4" />
              Sacar turno
            </button>
          ) : null
        }
      />

      {!permiteSolicitar && !loading ? (
        <p className="text-sm text-slate-500">
          Todavía no hay clínicas disponibles para turnos online.
        </p>
      ) : null}

      {permiteSolicitar && !loading && mascotas.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          Para sacar un turno primero vinculá o registrá una mascota en{" "}
          <span className="font-medium text-slate-900">Mis mascotas</span>. Si todavía no tenés
          identificador QR, activá uno desde el inicio.
        </p>
      ) : null}

      {showForm ? (
        <PanelModal
          open
          onClose={cerrarFormulario}
          title="Sacar turno"
          help="Primero elegí la clínica. Después indicá fecha y hora, el tipo de consulta y la disponibilidad. La clínica deberá confirmar el turno."
          size="xl"
        >
          <CitaForm
            tutor={tutor}
            mascotas={mascotas}
            clinicas={clinicas}
            initial={null}
            preferMascotaId={prefMascotaId}
            preferClinicaId={prefClinicaId}
            preferServicioId={prefServicioId}
            preferFecha={prefFecha}
            preferHora={prefHora}
            embedded
            onCancel={cerrarFormulario}
            onSaved={async () => {
              cerrarFormulario();
              void reload({ silent: true, citasOnly: true });
            }}
          />
        </PanelModal>
      ) : null}

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">Próximos turnos</h3>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando…</p>
        ) : proximas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center shadow-sm">
            <p className="text-sm font-medium text-slate-700">No tenés turnos próximos</p>
            <p className="mt-1 text-sm text-slate-500">
              Sacá un turno en una clínica para verlo acá.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {proximas.map((cita) => {
              const accionable = citaAccionableTutor(cita);
              const pet = petFromCita(cita, petsByPacienteId);
              const clinica = clinicaFromCita(cita, clinicasById);
              return (
                <li key={cita.id}>
                  <TurnoProximoCard
                    cita={cita}
                    pet={pet}
                    clinica={clinica}
                    accionable={accionable}
                    busy={Boolean(accionId)}
                    onDetalles={() => setDetalleCita(cita)}
                    onModificar={() => openModificar(cita)}
                    onCancelar={() => handleCancelar(cita)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!loading && pasadas.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Historial de turnos</h3>
            <p className="mt-1 text-sm text-slate-500">
              El resultado (Realizada / No asistió / Cancelada) lo define la clínica.
            </p>
          </div>
          <ul className="space-y-3">
            {(histExpandido ? pasadas : pasadas.slice(0, 3)).map((cita) => {
              const pet = petFromCita(cita, petsByPacienteId);
              const clinica = clinicaFromCita(cita, clinicasById);
              return (
                <li key={cita.id}>
                  <TurnoProximoCard
                    cita={cita}
                    pet={pet}
                    clinica={clinica}
                    accionable={false}
                    busy={false}
                    onDetalles={() => setDetalleCita(cita)}
                    onModificar={() => {}}
                    onCancelar={() => {}}
                  />
                </li>
              );
            })}
          </ul>
          {pasadas.length > 3 ? (
            <button
              type="button"
              className="text-sm font-medium text-[#F26419] hover:underline"
              onClick={() => setHistExpandido((v) => !v)}
            >
              {histExpandido
                ? "Ver menos"
                : `Ver más (${pasadas.length - 3} anterior${pasadas.length - 3 === 1 ? "" : "es"})`}
            </button>
          ) : null}
        </section>
      ) : null}

      {detalleCita && detallePet && detalleClinica ? (
        <PanelModal
          open
          onClose={() => setDetalleCita(null)}
          title="Detalle del turno"
          size="md"
          footer={
            <>
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() => setDetalleCita(null)}
              >
                Cerrar
              </button>
              {citaAccionableTutor(detalleCita) ? (
                <>
                  <button
                    type="button"
                    className={`${secondaryBtnClass} !px-0 size-10`}
                    title="Cancelar turno"
                    aria-label="Cancelar turno"
                    disabled={Boolean(accionId)}
                    onClick={() => handleCancelar(detalleCita)}
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className={`${primaryBtnClass} !px-0 size-10`}
                    title="Modificar"
                    aria-label="Modificar"
                    disabled={Boolean(accionId)}
                    onClick={() => openModificar(detalleCita)}
                  >
                    <IconEdit className="h-4 w-4" />
                  </button>
                </>
              ) : null}
            </>
          }
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <PetAvatar nombre={detallePet.nombre} fotoUrl={detallePet.foto_url} />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{detallePet.nombre}</p>
                  <p className="text-sm text-slate-500">{detallePet.raza || "Sin raza"}</p>
                </div>
              </div>
              <EstadoTurnoBadge
                estado={detalleCita.estado}
                label={etiquetaEstadoCitaTutor(detalleCita)}
              />
            </div>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Fecha</dt>
                <dd className="mt-0.5 text-sm text-slate-800">
                  {detalleCita.inicio ? formatFechaLarga(detalleCita.inicio) : "A coordinar"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Hora</dt>
                <dd className="mt-0.5 text-sm text-slate-800">
                  {detalleCita.inicio ? formatHoraAmPm(detalleCita.inicio) : "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Clínica
                </dt>
                <dd className="mt-0.5 space-y-1 text-sm text-slate-800">
                  <p className="font-medium">{detalleClinica.nombre || "—"}</p>
                  <DireccionClinicaLink clinica={detalleClinica} />
                  {detalleClinica.telefono ? (
                    <p className="flex items-center gap-2 text-slate-600">
                      <IconPhone className="h-4 w-4 shrink-0 text-[#F26419]" />
                      <a
                        href={`tel:${detalleClinica.telefono.replace(/\s+/g, "")}`}
                        className="font-medium text-[#F26419] hover:underline"
                      >
                        {detalleClinica.telefono}
                      </a>
                    </p>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  Veterinario
                </dt>
                <dd className="mt-0.5 text-sm text-slate-800">
                  {detalleCita.clinica_veterinarios?.nombre || "Según disponibilidad"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Motivo</dt>
                <dd className="mt-0.5 text-sm text-slate-800">{detalleCita.motivo || "—"}</dd>
              </div>
              {detalleCita.notas ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    Notas
                  </dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-sm text-slate-800">
                    {detalleCita.notas}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </PanelModal>
      ) : null}

      {editing?.id ? (
        <PanelModal
          open
          onClose={cerrarFormulario}
          title="Reprogramar turno"
          help="Podés elegir un veterinario o “Según disponibilidad”. La clínica deberá confirmar el turno."
          size="lg"
        >
          <CitaForm
            tutor={tutor}
            mascotas={mascotas}
            clinicas={clinicas}
            initial={editing}
            embedded
            onCancel={cerrarFormulario}
            onSaved={async () => {
              cerrarFormulario();
              void reload({ silent: true, citasOnly: true });
            }}
          />
        </PanelModal>
      ) : null}
    </div>
  );
}

function toDateInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeLabel(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function CitaForm({
  tutor,
  mascotas,
  clinicas,
  initial,
  preferMascotaId,
  preferClinicaId,
  preferServicioId,
  preferFecha,
  preferHora,
  onCancel,
  onSaved,
  embedded = false,
}) {
  const wizard = !initial?.id;
  const defaultClinica = wizard
    ? preferClinicaId || ""
    : preferClinicaId ||
      tutor.clinica_preferida_id ||
      clinicas[0]?.id ||
      "";
  const mascotaInicial = initial?.id ? mascotaDeCita(initial, mascotas) : null;
  const [form, setForm] = useState({
    clinica_id: initial?.clinica_id || defaultClinica,
    veterinario_id: initial?.id
      ? initial.veterinario_id || VET_SEGUN_DISPONIBILIDAD
      : "",
    servicio_id: initial?.servicio_id || preferServicioId || "",
    paciente_key: mascotaInicial?.key || "",
    fecha: toDateInput(initial?.inicio) || preferFecha || "",
    hora: toTimeLabel(initial?.inicio) || preferHora || "",
    motivo: initial?.motivo || "",
    notas: initial?.notas || "",
  });
  const [vets, setVets] = useState([]);
  const [loadingVets, setLoadingVets] = useState(false);
  const [servicios, setServicios] = useState([]);
  const [loadingServicios, setLoadingServicios] = useState(
    Boolean(initial?.clinica_id || defaultClinica),
  );
  const [slots, setSlots] = useState([]);
  const [porHora, setPorHora] = useState({});
  /** null = todavía sin filtrar por servicio; [...] = vets que atienden el tipo elegido. */
  const [vetsPorServicio, setVetsPorServicio] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [disponibilidadMsg, setDisponibilidadMsg] = useState("");
  const [compartirHc, setCompartirHc] = useState(true);
  const [yaTienePermisoHc, setYaTienePermisoHc] = useState(false);
  const [checkingPermisoHc, setCheckingPermisoHc] = useState(false);
  const [espPorClinica, setEspPorClinica] = useState(() => new Map());
  const [espVetPorClinica, setEspVetPorClinica] = useState(() => new Map());
  const [tipoFiltroClinica, setTipoFiltroClinica] = useState("");
  const [valorFiltroClinica, setValorFiltroClinica] = useState("");
  const [soloDomicilio, setSoloDomicilio] = useState(false);
  const [ordenarCercania, setOrdenarCercania] = useState(false);
  const [paso, setPaso] = useState(preferClinicaId ? 2 : 1);
  const [origenGeo, setOrigenGeo] = useState(null);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMsg, setGeoMsg] = useState("");
  const [ordenMedicaFile, setOrdenMedicaFile] = useState(null);
  const ordenMedicaInputRef = useRef(null);

  const clinicaSeleccionada = useMemo(
    () => clinicas.find((c) => c.id === form.clinica_id),
    [clinicas, form.clinica_id],
  );

  const mascotaSeleccionada = useMemo(
    () => mascotas.find((m) => m.key === form.paciente_key) || null,
    [mascotas, form.paciente_key],
  );

  const serviciosDisponiblesFiltro = useMemo(
    () => valoresUnicosOrdenados(espPorClinica),
    [espPorClinica],
  );

  const especialidadesDisponibles = useMemo(
    () => valoresUnicosOrdenados(espVetPorClinica),
    [espVetPorClinica],
  );

  const ciudadesDisponibles = useMemo(() => {
    const set = new Set();
    for (const clinica of clinicas) {
      for (const lugar of lugaresDeClinica(clinica)) set.add(lugar);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "es"));
  }, [clinicas]);

  const veterinariasDisponibles = useMemo(
    () =>
      [...clinicas].sort((a, b) =>
        String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"),
      ),
    [clinicas],
  );

  const opcionesValorFiltroClinica = useMemo(() => {
    if (tipoFiltroClinica === "nombre") {
      return veterinariasDisponibles.map((clinica) => {
        const lugar = String(clinica.ciudad || "").trim();
        return {
          value: String(clinica.id),
          label: lugar ? `${clinica.nombre} · ${lugar}` : clinica.nombre,
        };
      });
    }
    if (tipoFiltroClinica === "ciudad") {
      return ciudadesDisponibles.map((ciudad) => ({ value: ciudad, label: ciudad }));
    }
    if (tipoFiltroClinica === "especialidad") {
      return especialidadesDisponibles.map((esp) => ({ value: esp, label: esp }));
    }
    if (tipoFiltroClinica === "servicio") {
      return serviciosDisponiblesFiltro.map((servicio) => ({
        value: servicio,
        label: servicio,
      }));
    }
    return [];
  }, [
    tipoFiltroClinica,
    veterinariasDisponibles,
    ciudadesDisponibles,
    especialidadesDisponibles,
    serviciosDisponiblesFiltro,
  ]);

  const origenTexto = useMemo(
    () => ({
      localidad: tutor?.localidad || null,
      provincia: tutor?.provincia || null,
      ciudad: tutor?.localidad || null,
    }),
    [tutor?.localidad, tutor?.provincia],
  );

  const origenCoords = useMemo(() => {
    if (origenGeo) return origenGeo;
    return coordsDesdeMapsUrl(tutor?.maps_url) || null;
  }, [origenGeo, tutor?.maps_url]);

  const clinicasOpciones = useMemo(() => {
    const valor = String(valorFiltroClinica || "").trim();

    let rows = clinicas.map((c) => {
      const coords = coordsDesdeMapsUrl(c.maps_url);
      const km =
        origenCoords && coords ? distanciaKm(origenCoords, coords) : null;
      return {
        ...c,
        especialidades: espPorClinica.get(c.id) || [],
        especialidadesVet: espVetPorClinica.get(c.id) || [],
        _coords: coords,
        _km: km,
        _scoreTexto: scoreCercaniaTexto(
          { ...c, ciudad: lugaresDeClinica(c).join(" ") || c.ciudad },
          origenTexto,
        ),
      };
    });

    if (soloDomicilio) {
      rows = rows.filter((c) => clinicaAtiendeDomicilio(c, c.especialidades));
    }

    if (valor && tipoFiltroClinica === "nombre") {
      rows = rows.filter((c) => String(c.id) === valor);
    } else if (valor && tipoFiltroClinica === "ciudad") {
      rows = rows.filter((c) => clinicaEnCiudad(c, valor));
    } else if (valor && tipoFiltroClinica === "especialidad") {
      rows = rows.filter((c) => clinicaTieneValor(c.especialidadesVet, valor));
    } else if (valor && tipoFiltroClinica === "servicio") {
      rows = rows.filter((c) => clinicaTieneValor(c.especialidades, valor));
    }

    if (ordenarCercania) {
      rows.sort((a, b) => {
        const aKm = a._km;
        const bKm = b._km;
        if (aKm != null && bKm != null && aKm !== bKm) return aKm - bKm;
        if (aKm != null && bKm == null) return -1;
        if (aKm == null && bKm != null) return 1;
        if (b._scoreTexto !== a._scoreTexto) return b._scoreTexto - a._scoreTexto;
        return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
      });
    } else {
      rows.sort((a, b) =>
        String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"),
      );
    }

    // Asegurar clínica del link público aunque el filtro de búsqueda la oculte.
    if (
      preferClinicaId &&
      !rows.some((c) => String(c.id) === String(preferClinicaId))
    ) {
      const preferida = clinicas.find((c) => String(c.id) === String(preferClinicaId));
      if (preferida) {
        rows.unshift({
          ...preferida,
          especialidades: espPorClinica.get(preferida.id) || [],
          especialidadesVet: espVetPorClinica.get(preferida.id) || [],
          _coords: coordsDesdeMapsUrl(preferida.maps_url),
          _km: null,
          _scoreTexto: 0,
        });
      }
    }

    return rows;
  }, [
    clinicas,
    espPorClinica,
    espVetPorClinica,
    tipoFiltroClinica,
    valorFiltroClinica,
    soloDomicilio,
    ordenarCercania,
    origenCoords,
    origenTexto,
    preferClinicaId,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function loadEsp() {
      const ids = clinicas.map((c) => c.id);
      const [serviciosMap, especialidadesMap] = await Promise.all([
        listarEspecialidadesPorClinica(ids).catch(() => new Map()),
        listarEspecialidadesVetPorClinica(ids).catch(() => new Map()),
      ]);
      if (!cancelled) {
        setEspPorClinica(serviciosMap);
        setEspVetPorClinica(especialidadesMap);
      }
    }
    if (clinicas.length) loadEsp();
    else {
      setEspPorClinica(new Map());
      setEspVetPorClinica(new Map());
    }
    return () => {
      cancelled = true;
    };
  }, [clinicas]);

  useEffect(() => {
    if (!form.clinica_id) return;
    if (clinicasOpciones.some((c) => c.id === form.clinica_id)) return;
    if (initial?.id) return;
    if (wizard && paso === 2) return;
    // Prefill desde link público: no borrar aunque el filtro de lista la oculte.
    if (preferClinicaId && String(preferClinicaId) === String(form.clinica_id)) return;
    setForm((f) => ({
      ...f,
      clinica_id: "",
      veterinario_id: "",
      servicio_id: "",
      hora: "",
    }));
  }, [clinicasOpciones, form.clinica_id, initial?.id, preferClinicaId, wizard, paso]);

  async function activarCercania() {
    setGeoMsg("");
    if (ordenarCercania) {
      setOrdenarCercania(false);
      return;
    }
    setOrdenarCercania(true);
    if (origenGeo || coordsDesdeMapsUrl(tutor?.maps_url)) return;

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMsg(
        tutor?.localidad || tutor?.provincia
          ? "Sin GPS: ordenamos por tu localidad/provincia del perfil."
          : "No pudimos usar GPS. Completá localidad o Maps en tu perfil para acercar resultados.",
      );
      return;
    }

    setGeoBusy(true);
    try {
      const pos = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 60_000,
        });
      });
      setOrigenGeo({ lat: pos.coords.latitude, lon: pos.coords.longitude });
      setGeoMsg("Ordenadas por cercanía a tu ubicación.");
    } catch {
      setGeoMsg(
        tutor?.localidad || tutor?.provincia || tutor?.maps_url
          ? "No se pudo leer el GPS. Usamos tu ubicación del perfil."
          : "No se pudo leer el GPS. Podés cargar Maps en tu perfil.",
      );
    } finally {
      setGeoBusy(false);
    }
  }

  const mostrarCheckHc =
    !initial?.id && Boolean(form.clinica_id) && Boolean(mascotaSeleccionada?.chapita_id);

  useEffect(() => {
    if (initial?.id) {
      const m = mascotaDeCita(initial, mascotas);
      if (m) {
        setForm((f) => ({
          ...f,
          paciente_key: m.key,
          clinica_id: initial?.clinica_id || f.clinica_id || defaultClinica,
          servicio_id: f.servicio_id || initial?.servicio_id || "",
        }));
      }
    } else if (preferMascotaId) {
      const m = mascotas.find((x) => x.chapita_id === preferMascotaId);
      if (m) {
        setForm((f) => ({
          ...f,
          paciente_key: m.key,
          clinica_id:
            preferClinicaId || f.clinica_id || m.clinica_cabecera_id || defaultClinica,
        }));
      }
    } else if (mascotas.length === 1) {
      const m = mascotas[0];
      setForm((f) => ({
        ...f,
        paciente_key: m.key,
        clinica_id:
          preferClinicaId || f.clinica_id || m.clinica_cabecera_id || defaultClinica,
      }));
    } else if (preferClinicaId) {
      setForm((f) => ({
        ...f,
        clinica_id: preferClinicaId,
        servicio_id: f.servicio_id || preferServicioId || "",
        fecha: f.fecha || preferFecha || "",
        hora: f.hora || preferHora || "",
      }));
    }
  }, [
    initial,
    mascotas,
    defaultClinica,
    preferMascotaId,
    preferClinicaId,
    preferServicioId,
    preferFecha,
    preferHora,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function checkPermiso() {
      if (initial?.id || !form.clinica_id || !tutor?.id) {
        setYaTienePermisoHc(false);
        return;
      }
      setCheckingPermisoHc(true);
      try {
        const ok = await tutorTienePermisoHcConClinica(tutor.id, form.clinica_id);
        if (cancelled) return;
        setYaTienePermisoHc(ok);
        if (!ok) setCompartirHc(true);
      } catch {
        if (!cancelled) setYaTienePermisoHc(false);
      } finally {
        if (!cancelled) setCheckingPermisoHc(false);
      }
    }
    checkPermiso();
    return () => {
      cancelled = true;
    };
  }, [form.clinica_id, tutor?.id, initial?.id]);

  useEffect(() => {
    let cancelled = false;
    async function loadVets() {
      if (!form.clinica_id) {
        setVets([]);
        return;
      }
      setLoadingVets(true);
      try {
        const rows = await listarVeterinariosParaTurnos(form.clinica_id);
        if (cancelled) return;
        setVets(rows);
        setForm((f) => {
          if (!f.veterinario_id || f.veterinario_id === VET_SEGUN_DISPONIBILIDAD) {
            return f;
          }
          if (rows.some((v) => v.id === f.veterinario_id)) return f;
          return { ...f, veterinario_id: "" };
        });
      } catch (err) {
        if (!cancelled) {
          setVets([]);
          setError(err instanceof Error ? err.message : "No se pudieron cargar veterinarios.");
        }
      } finally {
        if (!cancelled) setLoadingVets(false);
      }
    }
    loadVets();
    return () => {
      cancelled = true;
    };
  }, [form.clinica_id]);

  const ocultarTipoDomicilio =
    soloDomicilio || Boolean(clinicaSeleccionada?.sin_local_comercial);

  const serviciosConsulta = useMemo(() => {
    const activos = (servicios || []).filter((s) => s && s.activo !== false);
    if (!ocultarTipoDomicilio) return activos;
    return activos.filter((s) => !servicioEsTipoDomicilio(s));
  }, [servicios, ocultarTipoDomicilio]);

  const servicioSeleccionado =
    serviciosConsulta.find((s) => String(s.id) === String(form.servicio_id)) || null;

  const vetsDisponibles = useMemo(() => {
    if (!form.hora) return [];
    const ids = new Set((porHora[form.hora] || []).map(String));
    const base = Array.isArray(vetsPorServicio) ? vetsPorServicio : vets || [];
    return base.filter((v) => ids.has(String(v.id)));
  }, [vets, vetsPorServicio, porHora, form.hora]);
  const requiereOrdenMedica =
    !initial?.id && servicioRequiereOrdenMedica(servicioSeleccionado);

  useEffect(() => {
    if (!requiereOrdenMedica) {
      setOrdenMedicaFile(null);
      if (ordenMedicaInputRef.current) ordenMedicaInputRef.current.value = "";
    }
  }, [requiereOrdenMedica, form.servicio_id]);

  useEffect(() => {
    let cancelled = false;
    async function loadServicios() {
      if (!form.clinica_id) {
        setServicios([]);
        setLoadingServicios(false);
        return;
      }
      setLoadingServicios(true);
      try {
        const rows = await listarServiciosActivos(form.clinica_id);
        if (!cancelled) {
          setServicios(rows);
          if (wizard && !preferServicioId) {
            const servicioFiltro =
              tipoFiltroClinica === "servicio" ? valorFiltroClinica : "";
            const porFiltro = servicioFiltro
              ? rows.find(
                  (s) => normBusqueda(s.nombre) === normBusqueda(servicioFiltro),
                )
              : null;
            const ocultarDomicilio =
              soloDomicilio ||
              Boolean(
                clinicas.find((c) => String(c.id) === String(form.clinica_id))
                  ?.sin_local_comercial,
              );
            const elegido =
              porFiltro && !(ocultarDomicilio && servicioEsTipoDomicilio(porFiltro))
                ? porFiltro
                : null;
            if (elegido) {
              setForm((f) =>
                f.servicio_id ? f : { ...f, servicio_id: elegido.id },
              );
            }
          }
        }
      } catch {
        if (!cancelled) setServicios([]);
      } finally {
        if (!cancelled) setLoadingServicios(false);
      }
    }
    loadServicios();
    return () => {
      cancelled = true;
    };
  }, [
    form.clinica_id,
    wizard,
    soloDomicilio,
    preferServicioId,
    tipoFiltroClinica,
    valorFiltroClinica,
    clinicas,
  ]);

  useEffect(() => {
    if (!form.servicio_id) return;
    if (loadingServicios || !servicios.length) return;
    if (serviciosConsulta.some((s) => String(s.id) === String(form.servicio_id))) {
      return;
    }
    setForm((f) => ({ ...f, servicio_id: "" }));
  }, [
    form.servicio_id,
    serviciosConsulta,
    servicios.length,
    loadingServicios,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function filtrarVets() {
      if (!form.servicio_id) {
        setVetsPorServicio(null);
        return;
      }
      const servicio =
        (servicios || []).find((s) => String(s.id) === String(form.servicio_id)) || {
          id: form.servicio_id,
        };
      try {
        const rows = await filtrarVeterinariosPorServicio(vets, servicio);
        if (!cancelled) setVetsPorServicio(rows);
      } catch {
        if (!cancelled) setVetsPorServicio([]);
      }
    }
    filtrarVets();
    return () => {
      cancelled = true;
    };
  }, [form.servicio_id, vets, servicios]);

  useEffect(() => {
    if (!form.fecha || !form.hora || loadingSlots) return;
    if (serviciosConsulta.length > 0 && !form.servicio_id) return;
    if (loadingServicios) return;
    if (!vetsDisponibles.length) {
      if (form.veterinario_id) {
        setForm((f) => ({ ...f, veterinario_id: "" }));
      }
      return;
    }
    if (
      form.veterinario_id === VET_SEGUN_DISPONIBILIDAD ||
      vetsDisponibles.some((v) => String(v.id) === String(form.veterinario_id))
    ) {
      return;
    }
    setForm((f) => ({
      ...f,
      veterinario_id: VET_SEGUN_DISPONIBILIDAD,
    }));
  }, [
    form.veterinario_id,
    form.fecha,
    form.hora,
    form.servicio_id,
    vetsDisponibles,
    serviciosConsulta.length,
    loadingSlots,
    loadingServicios,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function loadSlots() {
      if (!form.clinica_id || !form.fecha) {
        setSlots([]);
        setPorHora({});
        setDisponibilidadMsg("");
        return;
      }
      setLoadingSlots(true);
      setError("");
      setDisponibilidadMsg("");
      try {
        const data = await listarSlotsSegunDisponibilidad(
          form.clinica_id,
          form.fecha,
          {
            citaIdExcluir: initial?.id || null,
          },
        );
        const available = [...(data.slots || [])];
        let aviso = "";
        if (!data.vets?.length) {
          aviso = "Esta clínica no tiene veterinarios activos para turnos.";
        } else if (!data.algunoConAgenda) {
          aviso =
            "Ningún veterinario tiene horarios cargados. La clínica debe configurar su agenda.";
        } else if (!available.length) {
          aviso =
            "No hay horarios libres ese día según la agenda de los veterinarios. Probá otra fecha.";
        }

        if (cancelled) return;
        setSlots(available);
        setPorHora(data.porHora || {});
        setDisponibilidadMsg(aviso);
        if (form.hora && !available.includes(form.hora)) {
          setForm((f) => ({ ...f, hora: "" }));
        }
      } catch (err) {
        if (!cancelled) {
          setSlots([]);
          setPorHora({});
          const msg =
            err instanceof Error
              ? err.message
              : "No se pudieron cargar los horarios disponibles.";
          setError(msg);
          setDisponibilidadMsg(msg);
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }
    loadSlots();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.clinica_id, form.fecha, initial?.id]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (wizard && paso === 1) {
      if (!form.clinica_id) {
        setError("Elegí una clínica para continuar.");
        return;
      }
      setError("");
      setPaso(2);
      return;
    }
    if (!form.clinica_id) {
      setError("Elegí una clínica.");
      return;
    }
    if (!form.fecha) {
      setError("Elegí una fecha.");
      return;
    }
    if (!form.hora || !slots.length) {
      setError(
        disponibilidadMsg ||
          "No hay horarios disponibles para ese día. Probá otra fecha.",
      );
      return;
    }
    if (serviciosConsulta.length > 0 && !form.servicio_id) {
      setError("Elegí el tipo de consulta.");
      return;
    }
    if (disponibilidadMsg && !slots.includes(form.hora)) {
      setError(disponibilidadMsg);
      return;
    }
    if (vetsDisponibles.length === 0) {
      setError(
        "No hay veterinarios disponibles para esa fecha, hora y tipo de consulta.",
      );
      return;
    }
    if (
      form.veterinario_id &&
      form.veterinario_id !== VET_SEGUN_DISPONIBILIDAD &&
      !vetsDisponibles.some((v) => String(v.id) === String(form.veterinario_id))
    ) {
      setError("Ese veterinario no está disponible en el horario elegido.");
      return;
    }
    if (requiereOrdenMedica && !ordenMedicaFile) {
      setError("Para este tipo de consulta debés cargar la orden médica.");
      return;
    }
    if (!(await confirmGuardar(initial?.id ? "la reprogramación del turno" : "la solicitud de turno"))) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      const mascota = mascotas.find((m) => m.key === form.paciente_key);
      if (!mascota) throw new Error("Elegí una mascota.");
      const segunDisp =
        !form.veterinario_id ||
        form.veterinario_id === VET_SEGUN_DISPONIBILIDAD;

      if (
        !initial?.id &&
        compartirHc &&
        !yaTienePermisoHc &&
        mascota.chapita_id
      ) {
        await otorgarCompartirHcTutor({
          tutorId: tutor.id,
          clinicaId: form.clinica_id,
          mascotaId: mascota.chapita_id,
          mensaje: "Autorizado al sacar turno",
        });
      }

      await solicitarTurnoTutor({
        tutor,
        clinicaId: form.clinica_id,
        veterinarioId: segunDisp ? null : form.veterinario_id,
        segunDisponibilidad: segunDisp,
        servicioId: form.servicio_id || null,
        mascota,
        fecha: form.fecha,
        hora: form.hora,
        motivo: form.motivo,
        notas: form.notas,
        citaId: initial?.id || null,
        ordenMedicaFile: requiereOrdenMedica ? ordenMedicaFile : null,
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setSaving(false);
    }
  }

  function elegirClinica(clinicaId) {
    setForm((f) => ({
      ...f,
      clinica_id: clinicaId,
      veterinario_id: "",
      servicio_id: "",
      hora: "",
    }));
    setError("");
  }

  function elegirTipoFiltroClinica(next) {
    setTipoFiltroClinica(next);
    setValorFiltroClinica("");
  }

  function elegirValorFiltroClinica(next) {
    setValorFiltroClinica(next);
    if (tipoFiltroClinica === "nombre" && next) elegirClinica(next);
  }

  if (wizard && paso === 1) {
    const clinicaElegida = clinicasOpciones.find(
      (c) => String(c.id) === String(form.clinica_id),
    );
    return (
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-aguara-orange">
            Paso 1 de 2
          </p>
          <h3 className="text-base font-semibold text-aguara-ink">Elegí la clínica</h3>
        </div>

        <div>
          <label htmlFor="t-cita-tipo-filtro" className="sr-only">
            Buscar por
          </label>
          <OptionCombobox
            id="t-cita-tipo-filtro"
            className={fieldClass}
            value={tipoFiltroClinica}
            onChange={(e) => elegirTipoFiltroClinica(e.target.value)}
            placeholder="Buscar por nombre, ciudad, especialidad o servicio"
            allowClear
            clearLabel="Quitar filtro"
          >
            {TIPOS_BUSQUEDA_CLINICA.map((tipo) => (
              <option key={tipo.value} value={tipo.value}>
                {tipo.label}
              </option>
            ))}
          </OptionCombobox>
        </div>

        {tipoFiltroClinica ? (
          <div>
            <label htmlFor="t-cita-valor-filtro" className="sr-only">
              {placeholderValorFiltroClinica(tipoFiltroClinica)}
            </label>
            <OptionCombobox
              key={tipoFiltroClinica}
              id="t-cita-valor-filtro"
              className={fieldClass}
              value={valorFiltroClinica}
              onChange={(e) => elegirValorFiltroClinica(e.target.value)}
              placeholder={placeholderValorFiltroClinica(tipoFiltroClinica)}
              allowClear
              clearLabel="Quitar selección"
              autoFocus
              defaultOpen
              options={opcionesValorFiltroClinica}
              emptyLabel="No hay datos cargados para este filtro"
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`${ordenarCercania ? primaryBtnClass : secondaryBtnClass} whitespace-nowrap`}
            onClick={activarCercania}
            disabled={geoBusy}
            title="Ordenar clínicas por cercanía"
          >
            <IconMapPin className="h-4 w-4" />
            {geoBusy ? "Ubicando…" : ordenarCercania ? "Cerca mío" : "Cerca mío"}
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="accent-[#f37021]"
              checked={soloDomicilio}
              onChange={(e) => setSoloDomicilio(e.target.checked)}
            />
            A domicilio
          </label>
        </div>
        {geoMsg ? <p className="text-xs text-stone-500">{geoMsg}</p> : null}

        <ClinicasTurnoMapa
          clinicas={clinicasOpciones}
          selectedId={form.clinica_id}
          origen={origenCoords}
          onSelect={elegirClinica}
        />
        {clinicasOpciones.length > 0 &&
        clinicasOpciones.every((c) => !c._coords) ? (
          <p className="text-xs text-stone-500">
            Estas clínicas no tienen un punto en el mapa. Elegilas desde la lista.
          </p>
        ) : null}

        {clinicasOpciones.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-200 bg-stone-50 px-4 py-6 text-center text-sm text-stone-600">
            No hay clínicas con esos filtros.
          </p>
        ) : (
          <ul className="space-y-2">
            {clinicasOpciones.map((c) => {
              const selected = String(c.id) === String(form.clinica_id);
              const dist = formatDistanciaKm(c._km);
              const lugar = etiquetaLugarClinica(c);
              const serviciosClinica = c.especialidades || [];
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => elegirClinica(c.id)}
                    className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                      selected
                        ? "border-aguara-orange bg-aguara-cream/50"
                        : "border-stone-200 bg-white hover:border-stone-300"
                    }`}
                  >
                    <ClinicaLogoMark
                      logoUrl={c.logo_url}
                      nombre={c.nombre}
                      size={44}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="font-medium text-aguara-ink">{c.nombre}</span>
                        {dist ? (
                          <span className="shrink-0 text-xs font-medium text-stone-500">
                            {dist}
                          </span>
                        ) : null}
                      </span>
                      {lugar ? (
                        <span className="mt-0.5 block text-xs text-stone-500">{lugar}</span>
                      ) : null}
                      {clinicaAtiendeDomicilio(c, serviciosClinica) ? (
                        <span className="mt-1 inline-flex rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-800">
                          A domicilio
                        </span>
                      ) : null}
                      {serviciosClinica.length > 0 ? (
                        <span className="mt-1 block text-xs text-stone-500">
                          {serviciosClinica.slice(0, 3).join(" · ")}
                          {serviciosClinica.length > 3 ? "…" : ""}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {clinicaElegida ? (
          <p className="text-sm text-stone-600">
            Clínica elegida:{" "}
            <span className="font-medium text-aguara-ink">{clinicaElegida.nombre}</span>
          </p>
        ) : null}

        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="sticky bottom-0 -mx-5 -mb-4 flex gap-2 border-t border-slate-100 bg-white px-5 py-3">
          <button
            type="submit"
            className={primaryBtnClass}
            disabled={!form.clinica_id}
          >
            Continuar
          </button>
          <button type="button" className={secondaryBtnClass} onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={embedded ? "space-y-3" : `${cardClass} space-y-3`}
    >
      {wizard ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-aguara-orange">
            Paso 2 de 2
          </p>
          <h3 className="text-base font-semibold text-aguara-ink">Datos de la cita</h3>
        </div>
      ) : embedded ? null : (
        <div className="flex items-center gap-1.5">
          <h3 className="font-semibold text-aguara-ink">Sacar turno</h3>
          <HelpHint text="Podés elegir un veterinario o “Según disponibilidad”. La clínica deberá confirmar el turno." />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {wizard ? (
          <div className="sm:col-span-2">
            {clinicaSeleccionada ? (
              <div className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2 text-sm text-stone-700">
                <ClinicaLogoMark
                  logoUrl={clinicaSeleccionada.logo_url}
                  nombre={clinicaSeleccionada.nombre}
                  size={44}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-aguara-ink">{clinicaSeleccionada.nombre}</p>
                  {etiquetaLugarClinica(clinicaSeleccionada) ? (
                    <p className="mt-0.5 text-stone-600">
                      {etiquetaLugarClinica(clinicaSeleccionada)}
                    </p>
                  ) : null}
                  {clinicaSeleccionada.telefono ? (
                    <p className="text-stone-500">Tel. {clinicaSeleccionada.telefono}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className={`${secondaryBtnClass} h-9 px-3`}
                  onClick={() => {
                    setError("");
                    setPaso(1);
                  }}
                >
                  Cambiar
                </button>
              </div>
            ) : null}
          </div>
        ) : (
        <Field label="Clínica" id="t-cita-cli" className="sm:col-span-2">
          <div className="rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2 text-sm">
            <p className="font-medium text-aguara-ink">
              {clinicaSeleccionada?.nombre || "Clínica"}
            </p>
            {clinicaSeleccionada?.ciudad ? (
              <p className="mt-0.5 text-stone-600">{clinicaSeleccionada.ciudad}</p>
            ) : null}
          </div>
        </Field>
        )}
        <Field label="Mascota" id="t-cita-masc">
          <OptionCombobox
            id="t-cita-masc"
            required
            className={fieldClass}
            value={form.paciente_key}
            disabled={Boolean(initial?.id)}
            onChange={(e) => {
              const key = e.target.value;
              const m = mascotas.find((x) => x.key === key);
              setForm((f) => ({
                ...f,
                paciente_key: key,
                clinica_id: wizard
                  ? f.clinica_id
                  : m?.clinica_cabecera_id &&
                      clinicas.some((c) => c.id === m.clinica_cabecera_id)
                    ? m.clinica_cabecera_id
                    : f.clinica_id,
              }));
            }}
          >
            <option value="">Seleccionar…</option>
            {mascotas.map((m) => (
              <option key={m.key} value={m.key}>
                {m.nombre}
              </option>
            ))}
          </OptionCombobox>
        </Field>
        <Field label="Fecha" id="t-cita-fecha">
          <input
            id="t-cita-fecha"
            type="date"
            required
            min={new Date().toISOString().slice(0, 10)}
            className={fieldClass}
            value={form.fecha}
            onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value, hora: "" }))}
          />
        </Field>
        <Field
          label="Hora"
          id="t-cita-hora"
          className="sm:col-span-2"
        >
          {wizard ? (
            <div>
              <input type="hidden" id="t-cita-hora" value={form.hora} required readOnly />
              {!form.fecha || loadingSlots || !slots.length ? (
                <p className="text-sm text-stone-500">
                  {loadingSlots
                    ? "Cargando horarios…"
                    : !form.fecha
                      ? "Elegí una fecha"
                      : "Sin horarios libres ese día"}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slots.map((slot) => {
                    const selected = form.hora === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        className={
                          selected
                            ? "inline-flex h-9 items-center rounded-lg bg-aguara-orange px-3 text-sm font-medium text-white"
                            : "inline-flex h-9 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 hover:border-stone-400"
                        }
                        onClick={() => setForm((f) => ({ ...f, hora: slot }))}
                      >
                        {slot} hs
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
          <OptionCombobox
            id="t-cita-hora"
            required
            className={fieldClass}
            value={form.hora}
            onChange={(e) => setForm((f) => ({ ...f, hora: e.target.value }))}
            disabled={!form.fecha || loadingSlots}
          >
            <option value="">
              {loadingSlots
                ? "Cargando horarios…"
                : !form.fecha
                  ? "Elegí una fecha"
                  : slots.length
                    ? "Seleccionar…"
                    : "Sin horarios libres ese día"}
            </option>
            {slots.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </OptionCombobox>
          )}
          {disponibilidadMsg && !form.servicio_id ? (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {disponibilidadMsg}
            </p>
          ) : null}
        </Field>
        {form.clinica_id ? (
          <Field
            label="Tipo de consulta"
            id="t-cita-srv"
            className="sm:col-span-2"
          >
            <OptionCombobox
              id="t-cita-srv"
              className={fieldClass}
              value={
                serviciosConsulta.some((s) => String(s.id) === String(form.servicio_id))
                  ? form.servicio_id
                  : ""
              }
              onChange={(e) =>
                setForm((f) => ({ ...f, servicio_id: e.target.value }))
              }
              disabled={
                !form.clinica_id ||
                !form.fecha ||
                !form.hora ||
                loadingServicios ||
                serviciosConsulta.length === 0
              }
              placeholder={
                loadingServicios
                  ? "Cargando…"
                  : !form.fecha
                    ? "Elegí una fecha"
                    : !form.hora
                      ? "Elegí una hora"
                      : serviciosConsulta.length
                        ? "Seleccionar…"
                        : "Sin servicios disponibles"
              }
              required={serviciosConsulta.length > 0}
            >
              {serviciosConsulta.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre}
                </option>
              ))}
            </OptionCombobox>
            {loadingServicios ? (
              <p className="mt-1 text-xs text-stone-500">Cargando servicios…</p>
            ) : !servicios.length ? (
              <p className="mt-1 text-xs text-amber-700">
                Esta clínica no tiene servicios activos cargados.
              </p>
            ) : serviciosConsulta.length === 0 ? (
              <p className="mt-1 text-xs text-amber-700">
                No hay tipos de consulta disponibles para esta atención.
              </p>
            ) : null}
          </Field>
        ) : null}
        <Field
          label="Disponibilidad"
          id="t-cita-vet"
          className="sm:col-span-2"
          help={
            form.fecha && form.hora && (form.servicio_id || serviciosConsulta.length === 0)
              ? "Veterinarios libres en esa fecha y hora para el tipo de consulta elegido. Si hay varios, la clínica puede asignar al confirmar."
              : undefined
          }
        >
          <OptionCombobox
            id="t-cita-vet"
            required
            className={fieldClass}
            value={
              vetsDisponibles.length > 0 &&
              (form.veterinario_id === VET_SEGUN_DISPONIBILIDAD ||
                vetsDisponibles.some(
                  (v) => String(v.id) === String(form.veterinario_id),
                ))
                ? form.veterinario_id || VET_SEGUN_DISPONIBILIDAD
                : ""
            }
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                veterinario_id: e.target.value,
              }))
            }
            disabled={
              !form.clinica_id ||
              !form.fecha ||
              !form.hora ||
              loadingVets ||
              loadingSlots ||
              (serviciosConsulta.length > 0 && !form.servicio_id)
            }
          >
            <option value="">
              {loadingVets || loadingSlots
                ? "Cargando…"
                : !form.fecha
                  ? "Elegí una fecha"
                  : !form.hora
                    ? "Elegí una hora"
                    : serviciosConsulta.length > 0 && !form.servicio_id
                      ? "Elegí el tipo de consulta"
                      : vetsDisponibles.length
                        ? "Seleccionar…"
                        : "Sin disponibilidad"}
            </option>
            {vetsDisponibles.length > 0 ? (
              <option value={VET_SEGUN_DISPONIBILIDAD}>Según disponibilidad</option>
            ) : null}
            {vetsDisponibles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
                {v.especialidad ? ` · ${v.especialidad}` : ""}
              </option>
            ))}
          </OptionCombobox>
          {form.fecha &&
          form.hora &&
          (form.servicio_id || serviciosConsulta.length === 0) &&
          !loadingSlots &&
          !loadingVets &&
          vetsDisponibles.length === 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              No hay veterinarios disponibles para esa fecha, hora y tipo de consulta.
            </p>
          ) : null}
          {disponibilidadMsg && form.servicio_id ? (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {disponibilidadMsg}
            </p>
          ) : null}
        </Field>
        <Field label="Motivo" id="t-cita-mot" className="sm:col-span-2">
          <input
            id="t-cita-mot"
            className={fieldClass}
            value={form.motivo}
            onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))}
            placeholder="Control, vacunación, consulta…"
          />
        </Field>
      </div>
      <Field label="Notas" id="t-cita-notas">
        <textarea
          id="t-cita-notas"
          rows={2}
          className={fieldClass}
          value={form.notas}
          onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
        />
      </Field>

      {requiereOrdenMedica ? (
        <Field
          label="Orden médica"
          id="t-cita-orden"
          help={`Obligatoria para ${servicioSeleccionado?.nombre || "este tipo de consulta"} (PDF o imagen, máx. 20 MB). La clínica podrá verla al revisar el turno.`}
        >
          <input
            id="t-cita-orden"
            ref={ordenMedicaInputRef}
            type="file"
            required
            accept="image/*,.pdf,application/pdf"
            className={fieldClass}
            onChange={(e) => setOrdenMedicaFile(e.target.files?.[0] || null)}
          />
          {ordenMedicaFile ? (
            <p className="mt-1 text-xs text-emerald-700">
              Archivo: {ordenMedicaFile.name} · {(ordenMedicaFile.size / 1024).toFixed(0)} KB
            </p>
          ) : null}
        </Field>
      ) : null}

      {mostrarCheckHc && !yaTienePermisoHc ? (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-aguara-orange/30 bg-aguara-cream/40 p-3 text-sm text-aguara-ink">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={compartirHc}
            disabled={checkingPermisoHc || saving}
            onChange={(e) => setCompartirHc(e.target.checked)}
          />
          <span>
            <span className="flex items-center gap-1.5 font-medium">
              Compartir el historial clínico de{" "}
              {mascotaSeleccionada?.nombre || "la mascota"} con esta clínica para la
              consulta
              <HelpHint text="Así la clínica puede ver antecedentes de otras atenciones. Podés quitar el permiso después en la pestaña Permisos." />
            </span>
          </span>
        </label>
      ) : null}

      {mostrarCheckHc && yaTienePermisoHc ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          Esta clínica ya tiene permiso para ver el historial clínico de{" "}
          {mascotaSeleccionada?.nombre || "tu mascota"}.
        </p>
      ) : null}

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div
        className={
          wizard
            ? "sticky bottom-0 -mx-5 -mb-4 flex gap-2 border-t border-slate-100 bg-white px-5 py-3"
            : "flex gap-2"
        }
      >
        <button
          type="submit"
          disabled={saving || loadingSlots || loadingVets || (!!form.fecha && !!form.veterinario_id && !slots.length)}
          className={primaryBtnClass}
        >
          {saving
            ? "Enviando…"
            : initial?.id
              ? "Pedir reprogramación"
              : "Solicitar turno"}
        </button>
        {wizard ? (
          <button
            type="button"
            className={secondaryBtnClass}
            onClick={() => {
              setError("");
              setPaso(1);
            }}
          >
            Volver
          </button>
        ) : (
          <button type="button" className={secondaryBtnClass} onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
