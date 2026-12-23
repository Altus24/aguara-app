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
import { etiquetaEstado } from "@/lib/chapitas/clinicaOps";
import {
  coordsDesdeMapsUrl,
  distanciaKm,
  formatDistanciaKm,
  scoreCercaniaTexto,
} from "@/lib/chapitas/clinicaCercania";
import {
  filtrarServiciosParaTurno,
  listarServiciosActivos,
  listarServiciosDeVeterinario,
  servicioRequiereOrdenMedica,
} from "@/lib/chapitas/clinicas";
import { parseAppDate } from "@/lib/dateFormat";
import {
  VET_SEGUN_DISPONIBILIDAD,
  cancelarCitaTutor,
  listarCitasTutor,
  listarClinicasParaTurnos,
  listarEspecialidadesPorClinica,
  listarHorariosYOcupacion,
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
  const confirmed = estado === "confirmada";
  const pending = estado === "pendiente" || estado === "lista_espera";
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
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-5">
        <div className="flex min-w-0 items-center gap-3 lg:w-[13.5rem] lg:shrink-0">
          <PetAvatar nombre={pet.nombre} fotoUrl={pet.foto_url} />
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-slate-900">{pet.nombre}</p>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-slate-500">
              <span className="truncate">{pet.raza || "Sin raza"}</span>
              <IconPaw className="h-3.5 w-3.5 shrink-0 text-[#F26419]" />
            </p>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="flex items-start gap-2 text-sm text-slate-700">
            <IconCalendar className="mt-0.5 h-4 w-4 shrink-0 text-[#F26419]" />
            <span>{cita.inicio ? formatFechaLarga(cita.inicio) : "A coordinar"}</span>
          </p>
          <p className="flex items-center gap-2 text-sm text-slate-700">
            <IconClock className="h-4 w-4 shrink-0 text-[#F26419]" />
            <span>{cita.inicio ? formatHoraAmPm(cita.inicio) : "—"}</span>
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-2 sm:min-w-[11rem]">
          <EstadoTurnoBadge estado={cita.estado} label={etiquetaEstado(cita.estado)} />
          <ClinicaNombreContacto clinica={clinica} />
          {cita.estado === "pendiente" ? (
            <p className="text-xs text-amber-700">A confirmar por la clínica</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:ml-auto lg:justify-end">
          <button
            type="button"
            className={`${secondaryBtnClass} !px-0 size-10`}
            title="Ver detalles"
            aria-label="Ver detalles"
            onClick={onDetalles}
          >
            <IconEye className="h-4 w-4" />
          </button>
          {accionable ? (
            <button
              type="button"
              className={`${primaryBtnClass} !px-0 size-10`}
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
              className={`${secondaryBtnClass} !px-0 size-10 text-red-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700`}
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
    </article>
  );
}

export default function AgendaSection({ tutor, prefill = null, onPrefillConsumed }) {
  const [proximas, setProximas] = useState([]);
  const [mascotas, setMascotas] = useState([]);
  const [clinicas, setClinicas] = useState([]);
  const [loading, setLoading] = useState(true);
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
      void reload();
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

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const [citas, pets, clinics] = await Promise.all([
        listarCitasTutor(tutor.id, tutor.email),
        listarMascotasTutorCompletas(tutor.id, tutor.email, {
          includeClinicos: false,
        }),
        listarClinicasParaTurnos(),
      ]);
      setProximas(citas.proximas);
      setMascotas(pets.mascotas);
      setClinicas(clinics);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la agenda.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutor.id, tutor.email]);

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
          permiteSolicitar && mascotas.length > 0 && !showForm ? (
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
          onCancel={cerrarFormulario}
          onSaved={async () => {
            cerrarFormulario();
            void reload();
          }}
        />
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
              const accionable = ESTADOS_ACCIONABLES_TUTOR.has(cita.estado);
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
              {ESTADOS_ACCIONABLES_TUTOR.has(detalleCita.estado) ? (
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
            <div className="flex items-center gap-3">
              <PetAvatar nombre={detallePet.nombre} fotoUrl={detallePet.foto_url} />
              <div>
                <p className="font-semibold text-slate-900">{detallePet.nombre}</p>
                <p className="text-sm text-slate-500">{detallePet.raza || "Sin raza"}</p>
              </div>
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
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Estado</dt>
                <dd className="mt-1">
                  <EstadoTurnoBadge
                    estado={detalleCita.estado}
                    label={etiquetaEstado(detalleCita.estado)}
                  />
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
              void reload();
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
  const defaultClinica =
    preferClinicaId ||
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
  /** null = sin vet / cargando; [] = vet sin mapa; [...] = servicios del vet. */
  const [serviciosVet, setServiciosVet] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [disponibilidadMsg, setDisponibilidadMsg] = useState("");
  const [compartirHc, setCompartirHc] = useState(true);
  const [yaTienePermisoHc, setYaTienePermisoHc] = useState(false);
  const [checkingPermisoHc, setCheckingPermisoHc] = useState(false);
  const [espPorClinica, setEspPorClinica] = useState(() => new Map());
  const [filtroEspecialidad, setFiltroEspecialidad] = useState("");
  const [busquedaClinica, setBusquedaClinica] = useState("");
  const [ordenarCercania, setOrdenarCercania] = useState(false);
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

  const especialidadesDisponibles = useMemo(() => {
    const set = new Set();
    for (const list of espPorClinica.values()) {
      for (const esp of list) set.add(esp);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "es"));
  }, [espPorClinica]);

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
    const q = busquedaClinica.trim().toLowerCase();
    const esp = filtroEspecialidad.trim().toLowerCase();

    let rows = clinicas.map((c) => {
      const coords = coordsDesdeMapsUrl(c.maps_url);
      const km =
        ordenarCercania && origenCoords && coords
          ? distanciaKm(origenCoords, coords)
          : null;
      return {
        ...c,
        especialidades: espPorClinica.get(c.id) || [],
        _km: km,
        _scoreTexto: scoreCercaniaTexto(c, origenTexto),
      };
    });

    if (esp) {
      rows = rows.filter((c) =>
        (c.especialidades || []).some((e) => e.toLowerCase() === esp),
      );
    }

    if (q) {
      rows = rows.filter((c) => {
        const blob = [c.nombre, c.ciudad, c.provincia, c.direccion, ...(c.especialidades || [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return blob.includes(q);
      });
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
          _km: null,
          _scoreTexto: 0,
        });
      }
    }

    return rows;
  }, [
    clinicas,
    espPorClinica,
    busquedaClinica,
    filtroEspecialidad,
    ordenarCercania,
    origenCoords,
    origenTexto,
    preferClinicaId,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function loadEsp() {
      try {
        const map = await listarEspecialidadesPorClinica(clinicas.map((c) => c.id));
        if (!cancelled) setEspPorClinica(map);
      } catch {
        if (!cancelled) setEspPorClinica(new Map());
      }
    }
    if (clinicas.length) loadEsp();
    else setEspPorClinica(new Map());
    return () => {
      cancelled = true;
    };
  }, [clinicas]);

  useEffect(() => {
    if (!form.clinica_id) return;
    if (clinicasOpciones.some((c) => c.id === form.clinica_id)) return;
    if (initial?.id) return;
    // Prefill desde link público: no borrar aunque el filtro de lista la oculte.
    if (preferClinicaId && String(preferClinicaId) === String(form.clinica_id)) return;
    setForm((f) => ({
      ...f,
      clinica_id: "",
      veterinario_id: "",
      servicio_id: "",
      hora: "",
    }));
  }, [clinicasOpciones, form.clinica_id, initial?.id, preferClinicaId]);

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
          if (f.veterinario_id === VET_SEGUN_DISPONIBILIDAD) return f;
          if (f.veterinario_id && rows.some((v) => v.id === f.veterinario_id)) return f;
          // Por defecto: según disponibilidad (si hay vets)
          return {
            ...f,
            veterinario_id: rows.length ? VET_SEGUN_DISPONIBILIDAD : "",
            hora: "",
          };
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

  const segunDisponibilidad = form.veterinario_id === VET_SEGUN_DISPONIBILIDAD;
  const vetSeleccionado = useMemo(
    () =>
      (vets || []).find((v) => String(v.id) === String(form.veterinario_id)) || null,
    [vets, form.veterinario_id],
  );
  const serviciosDisponibles = useMemo(
    () =>
      filtrarServiciosParaTurno({
        serviciosClinica: servicios,
        serviciosVeterinario:
          segunDisponibilidad || !form.veterinario_id ? null : serviciosVet,
        especialidad: vetSeleccionado?.especialidad,
        veterinarioId: form.veterinario_id,
        segunDisponibilidad,
      }),
    [
      servicios,
      serviciosVet,
      vetSeleccionado?.especialidad,
      form.veterinario_id,
      segunDisponibilidad,
    ],
  );

  const servicioSeleccionado =
    serviciosDisponibles.find((s) => String(s.id) === String(form.servicio_id)) || null;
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
        if (!cancelled) setServicios(rows);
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
  }, [form.clinica_id]);

  useEffect(() => {
    if (!form.servicio_id) return;
    if (loadingServicios || !servicios.length) return;
    if (!form.veterinario_id || loadingVets) return;
    if (
      form.veterinario_id !== VET_SEGUN_DISPONIBILIDAD &&
      serviciosVet == null
    ) {
      return;
    }
    if (serviciosDisponibles.some((s) => String(s.id) === String(form.servicio_id))) {
      return;
    }
    setForm((f) => ({ ...f, servicio_id: "", hora: "" }));
  }, [
    form.servicio_id,
    form.veterinario_id,
    serviciosDisponibles,
    serviciosVet,
    servicios.length,
    loadingServicios,
    loadingVets,
  ]);

  useEffect(() => {
    let cancelled = false;
    async function loadServiciosVet() {
      if (!form.veterinario_id || form.veterinario_id === VET_SEGUN_DISPONIBILIDAD) {
        setServiciosVet(null);
        return;
      }
      setServiciosVet(null);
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

  useEffect(() => {
    let cancelled = false;
    async function loadSlots() {
      if (!form.clinica_id || !form.veterinario_id || !form.fecha) {
        setSlots([]);
        setDisponibilidadMsg("");
        return;
      }
      if (servicios.length > 0 && !form.servicio_id) {
        setSlots([]);
        setDisponibilidadMsg("Elegí el tipo de consulta para ver horarios.");
        return;
      }
      setLoadingSlots(true);
      setError("");
      setDisponibilidadMsg("");
      try {
        let available = [];
        let aviso = "";
        const opts = {
          citaIdExcluir: initial?.id || null,
          servicioId: form.servicio_id || null,
        };

        if (form.veterinario_id === VET_SEGUN_DISPONIBILIDAD) {
          const data = await listarSlotsSegunDisponibilidad(
            form.clinica_id,
            form.fecha,
            opts,
          );
          available = [...data.slots];
          if (!data.vets?.length) {
            aviso = form.servicio_id
              ? "Ningún veterinario de la clínica atiende ese tipo de consulta."
              : "Esta clínica no tiene veterinarios activos para turnos.";
          } else if (!data.algunoConAgenda) {
            aviso =
              "Ningún veterinario tiene horarios cargados. La clínica debe configurar su agenda.";
          } else if (!available.length) {
            aviso = form.servicio_id
              ? "No hay horarios libres ese día para veterinarios de ese tipo de consulta."
              : "No hay horarios libres ese día según la agenda de los veterinarios. Probá otra fecha.";
          }
        } else {
          const data = await listarHorariosYOcupacion(
            form.clinica_id,
            form.fecha,
            form.veterinario_id,
            opts,
          );
          available = [...data.slots];
          if (data.sinHorarios) {
            aviso =
              "Este veterinario no tiene horarios cargados. No se puede sacar/reprogramar turno hasta que la clínica configure su agenda.";
          } else if (data.sinAtencionEseDia) {
            aviso =
              "El veterinario no atiende ese día (o está fuera del horario de apertura de la clínica). Elegí otra fecha.";
          } else if (data.sinLibres) {
            aviso =
              "No quedan turnos libres ese día para este veterinario. Elegí otra fecha u otro profesional.";
          }
        }

        if (cancelled) return;
        setSlots(available);
        setDisponibilidadMsg(aviso);
        if (form.hora && !available.includes(form.hora)) {
          setForm((f) => ({ ...f, hora: "" }));
        }
      } catch (err) {
        if (!cancelled) {
          setSlots([]);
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
  }, [form.clinica_id, form.veterinario_id, form.servicio_id, form.fecha, initial?.id, servicios.length]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (serviciosDisponibles.length > 0 && !form.servicio_id) {
      setError("Elegí el tipo de consulta.");
      return;
    }
    if (!form.hora || !slots.length) {
      setError(
        disponibilidadMsg ||
          "No hay horarios disponibles para ese día. Revisá la agenda del veterinario o elegí otra fecha.",
      );
      return;
    }
    if (disponibilidadMsg && !slots.includes(form.hora)) {
      setError(disponibilidadMsg);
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
      const segunDisp = form.veterinario_id === VET_SEGUN_DISPONIBILIDAD;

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

  return (
    <form
      onSubmit={handleSubmit}
      className={embedded ? "space-y-3" : `${cardClass} space-y-3`}
    >
      {embedded ? null : (
        <h3 className="font-semibold text-aguara-ink">Sacar turno</h3>
      )}
      <p className="text-sm text-stone-500">
        Podés elegir un veterinario o “Según disponibilidad”. La clínica deberá confirmar el turno.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Clínica" id="t-cita-cli" className="sm:col-span-2">
          {!initial?.id ? (
            <div className="mb-3 space-y-2">
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <input
                  type="search"
                  className={fieldClass}
                  placeholder="Buscar por nombre, ciudad o dirección…"
                  value={busquedaClinica}
                  onChange={(e) => setBusquedaClinica(e.target.value)}
                  aria-label="Buscar clínica"
                />
                <button
                  type="button"
                  className={`${ordenarCercania ? primaryBtnClass : secondaryBtnClass} whitespace-nowrap`}
                  onClick={activarCercania}
                  disabled={geoBusy}
                  title="Ordenar clínicas por cercanía"
                >
                  <IconMapPin className="h-4 w-4" />
                  {geoBusy ? "Ubicando…" : ordenarCercania ? "Cercanía on" : "Por cercanía"}
                </button>
              </div>
              <div>
                <label htmlFor="t-cita-esp" className="sr-only">
                  Servicio
                </label>
                <OptionCombobox
                  id="t-cita-esp"
                  className={fieldClass}
                  value={filtroEspecialidad}
                  onChange={(e) => setFiltroEspecialidad(e.target.value)}
                >
                  <option value="">Todos los servicios</option>
                  {especialidadesDisponibles.map((esp) => (
                    <option key={esp} value={esp}>
                      {esp}
                    </option>
                  ))}
                </OptionCombobox>
              </div>
              {geoMsg ? <p className="text-xs text-stone-500">{geoMsg}</p> : null}
            </div>
          ) : null}
          <OptionCombobox
            id="t-cita-cli"
            required
            className={fieldClass}
            value={form.clinica_id}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                clinica_id: e.target.value,
                veterinario_id: "",
                servicio_id: "",
                hora: "",
              }))
            }
            disabled={Boolean(initial?.id)}
          >
            <option value="">
              {clinicasOpciones.length ? "Seleccionar…" : "Sin clínicas con esos filtros"}
            </option>
            {clinicasOpciones.map((c) => {
              const dist = formatDistanciaKm(c._km);
              const lugar = c.direccion || c.ciudad || "";
              return (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {lugar ? ` · ${lugar}` : ""}
                  {dist ? ` · ${dist}` : ""}
                </option>
              );
            })}
          </OptionCombobox>
          {clinicaSeleccionada ? (
            <div className="mt-2 flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2 text-sm text-stone-700">
              <ClinicaLogoMark
                logoUrl={clinicaSeleccionada.logo_url}
                nombre={clinicaSeleccionada.nombre}
                size={44}
              />
              <div className="min-w-0">
                <p className="font-medium text-aguara-ink">{clinicaSeleccionada.nombre}</p>
                {clinicaSeleccionada.direccion ? (
                  <p className="mt-0.5 text-stone-600">{clinicaSeleccionada.direccion}</p>
                ) : null}
                {clinicaSeleccionada.ciudad || clinicaSeleccionada.provincia ? (
                  <p className="text-stone-500">
                    {[clinicaSeleccionada.ciudad, clinicaSeleccionada.provincia]
                      .filter(Boolean)
                      .join(" · ")}
                    {clinicaSeleccionada.telefono
                      ? ` · Tel. ${clinicaSeleccionada.telefono}`
                      : ""}
                  </p>
                ) : clinicaSeleccionada.telefono ? (
                  <p className="text-stone-500">Tel. {clinicaSeleccionada.telefono}</p>
                ) : null}
                {(espPorClinica.get(clinicaSeleccionada.id) || []).length > 0 ? (
                  <p className="mt-1 text-xs text-stone-500">
                    Servicios: {(espPorClinica.get(clinicaSeleccionada.id) || []).join(" · ")}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </Field>
        <Field label="Veterinario" id="t-cita-vet">
          <OptionCombobox
            id="t-cita-vet"
            required
            className={fieldClass}
            value={
              form.veterinario_id === VET_SEGUN_DISPONIBILIDAD ||
              vets.some((v) => String(v.id) === String(form.veterinario_id))
                ? form.veterinario_id
                : ""
            }
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                veterinario_id: e.target.value,
                hora: "",
              }))
            }
            disabled={!form.clinica_id || loadingVets}
          >
            <option value="">
              {loadingVets
                ? "Cargando…"
                : !form.clinica_id
                  ? "Elegí una clínica"
                  : vets.length
                    ? "Seleccionar…"
                    : "Sin veterinarios"}
            </option>
            {vets.length > 0 ? (
              <option value={VET_SEGUN_DISPONIBILIDAD}>Según disponibilidad</option>
            ) : null}
            {vets.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
                {v.especialidad ? ` · ${v.especialidad}` : ""}
              </option>
            ))}
          </OptionCombobox>
        </Field>
        {form.clinica_id ? (
          <Field label="Tipo de consulta" id="t-cita-srv">
            <OptionCombobox
              id="t-cita-srv"
              className={fieldClass}
              value={
                serviciosDisponibles.some((s) => String(s.id) === String(form.servicio_id))
                  ? form.servicio_id
                  : ""
              }
              onChange={(e) =>
                setForm((f) => ({ ...f, servicio_id: e.target.value, hora: "" }))
              }
              disabled={
                !form.clinica_id ||
                loadingServicios ||
                serviciosDisponibles.length === 0
              }
              required={serviciosDisponibles.length > 0}
              placeholder={
                loadingServicios
                  ? "Cargando…"
                  : serviciosDisponibles.length
                    ? "Seleccionar…"
                    : "Sin servicios disponibles"
              }
            >
              {serviciosDisponibles.map((s) => (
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
            ) : !segunDisponibilidad &&
              form.veterinario_id &&
              serviciosDisponibles.length === 0 ? (
              <p className="mt-1 text-xs text-amber-700">
                Ese veterinario no atiende ninguno de los servicios activos de la clínica.
              </p>
            ) : !segunDisponibilidad &&
              form.veterinario_id &&
              Array.isArray(serviciosVet) &&
              serviciosVet.length > 0 ? (
              <p className="mt-1 text-xs text-stone-500">
                Solo servicios que ofrece este veterinario y están activos en la clínica.
              </p>
            ) : null}
          </Field>
        ) : null}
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
                clinica_id:
                  m?.clinica_cabecera_id &&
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
        <Field label="Horario disponible" id="t-cita-hora" className="sm:col-span-2">
          <OptionCombobox
            id="t-cita-hora"
            required
            className={fieldClass}
            value={form.hora}
            onChange={(e) => setForm((f) => ({ ...f, hora: e.target.value }))}
            disabled={!form.veterinario_id || !form.fecha || loadingSlots}
          >
            <option value="">
              {loadingSlots
                ? "Cargando horarios…"
                : !form.veterinario_id
                  ? "Elegí un veterinario"
                  : !form.fecha
                    ? "Elegí una fecha"
                    : servicios.length > 0 && !form.servicio_id
                      ? "Elegí el tipo de consulta"
                      : slots.length
                      ? "Seleccionar…"
                      : segunDisponibilidad
                        ? "Sin horarios libres ese día"
                        : "Sin horarios ese día para este veterinario"}
            </option>
            {slots.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </OptionCombobox>
          {disponibilidadMsg ? (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {disponibilidadMsg}
            </p>
          ) : null}
          {segunDisponibilidad && form.fecha && form.servicio_id && !disponibilidadMsg ? (
            <p className="mt-1 text-xs text-stone-500">
              Se muestran horarios libres de veterinarios que atienden ese tipo de consulta. Si hay
              un solo profesional libre, se asigna solo; si hay varios, la clínica elige al
              confirmar.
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
      {clinicaSeleccionada?.direccion ? (
        <p className="text-xs text-stone-500">
          {clinicaSeleccionada.direccion}
          {clinicaSeleccionada.telefono ? ` · ${clinicaSeleccionada.telefono}` : ""}
        </p>
      ) : null}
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
        <Field label="Orden médica" id="t-cita-orden">
          <input
            id="t-cita-orden"
            ref={ordenMedicaInputRef}
            type="file"
            required
            accept="image/*,.pdf,application/pdf"
            className={fieldClass}
            onChange={(e) => setOrdenMedicaFile(e.target.files?.[0] || null)}
          />
          <p className="mt-1 text-xs text-stone-500">
            Obligatoria para {servicioSeleccionado?.nombre || "este tipo de consulta"} (PDF o
            imagen, máx. 20 MB). La clínica podrá verla al revisar el turno.
          </p>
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
            <span className="font-medium">
              Compartir el historial clínico de{" "}
              {mascotaSeleccionada?.nombre || "la mascota"} con esta clínica para la
              consulta
            </span>
            <span className="mt-0.5 block text-xs text-stone-600">
              Así la clínica puede ver antecedentes de otras atenciones. Podés quitar el
              permiso después en la pestaña Permisos.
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
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving || loadingSlots || loadingVets || (!!form.fecha && !!form.veterinario_id && !slots.length)}
          className={primaryBtnClass}
        >
          {saving ? "Enviando…" : initial?.id ? "Pedir reprogramación" : "Enviar solicitud"}
        </button>
        <button type="button" className={secondaryBtnClass} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
