"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import MfaSettingsPanel from "@/components/auth/MfaSettingsPanel";
import { ClinicaLogoMark } from "@/components/clinica/ui";
import { ConsultaHcLecturaModal } from "@/components/hc/ConsultaHistorialUi";
import RegistroPendienteCard from "@/components/tutor/RegistroPendienteCard";
import { IconCalendarPlus, IconEdit, IconSettings } from "@/components/panel/icons";
import FichaTutorVista, {
  FichaColumna,
  fichaBtnPrimario,
  fichaBtnSecundario,
} from "@/components/shared/FichaTutorVista";
import { usePanelNav, usePanelNestedView } from "@/components/shared/PanelNavContext";
import PanelVistaPreferida from "@/components/shared/PanelVistaPreferida";
import ReadField from "@/components/shared/ReadField";
import {
  Field,
  fieldClass,
  isBlankValue,
  primaryBtnClass,
  secondaryBtnClass,
  withIncompleteFieldClass,
} from "@/components/tutor/ui";
import { useTutorAuth } from "@/context/TutorAuthContext";
import { confirmAccion, confirmGuardar } from "@/lib/confirmAction";
import {
  ANTICIPACION_OPTS,
  CANAL_OPTS,
  componerDireccion,
  emptyTutorPerfilForm,
  pedirPermisoNotificacionesMobile,
  tutorPerfilBasicoCompleto,
  tutorTieneDireccion,
} from "@/lib/chapitas/tutorPerfilPrefs";
import {
  aceptarAccesoMascotaTutor,
  aceptarCambioPerfilTutor,
  aceptarCompartirPerfilTutor,
  actualizarTutor,
  buildConsultaText,
  downloadTextFile,
  historialClinicoTutor,
  listarCitasTutor,
  listarClinicas,
  listarMascotasTutorCompletas,
  listarSolicitudesAccesoMascotaTutor,
  listarSolicitudesCompartirTutor,
  listarSolicitudesPerfilTutor,
  obtenerTutor,
  rechazarAccesoMascotaTutor,
  rechazarCambioPerfilTutor,
  rechazarCompartirPerfilTutor,
} from "@/lib/chapitas/tutorPortal";

const LABELS = {
  nombre_completo: "Nombre",
  telefono: "Teléfono",
  telefono_secundario: "Tel. secundario",
  dni: "DNI",
  direccion: "Dirección",
  calle: "Calle",
  numeracion: "Numeración",
  tipo_vivienda: "Tipo de vivienda",
  piso_depto: "Piso / depto",
  localidad: "Localidad",
  provincia: "Provincia",
  maps_url: "Ubicación Maps",
};

function toggleInList(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function tutorPerfilCompleto(tutor) {
  // Incluye dirección: el alta (clínica / landing) suele dejarla vacía.
  return tutorPerfilBasicoCompleto(tutor);
}

function labelsFromOpts(ids, opts) {
  const set = new Set(Array.isArray(ids) ? ids : []);
  const labels = opts.filter((o) => set.has(o.id)).map((o) => o.label);
  return labels.length ? labels.join(" · ") : "—";
}

export default function PerfilSection({
  tutor,
  onSolicitudesChange,
  isActive = true,
  registroPendiente = false,
  diasRestantes = 0,
  onRegistroCompletado,
}) {
  const { refreshTutor } = useTutorAuth();
  const irA = usePanelNav()?.selectTab;
  const topRef = useRef(null);
  /** Mascotas, historial y próximo turno de la ficha; null mientras carga. */
  const [resumen, setResumen] = useState(null);
  const [resumenError, setResumenError] = useState("");
  const [consultaAbierta, setConsultaAbierta] = useState(null);
  const [clinicas, setClinicas] = useState([]);
  const [tieneChapita, setTieneChapita] = useState(true);
  const [solicitudes, setSolicitudes] = useState([]);
  const [compartir, setCompartir] = useState([]);
  const [accesosMascota, setAccesosMascota] = useState([]);
  const [mascotas, setMascotas] = useState([]);
  const [mascotaElegida, setMascotaElegida] = useState({});
  const [form, setForm] = useState(() => emptyTutorPerfilForm(tutor));
  const [saving, setSaving] = useState(false);
  const [enablingNotif, setEnablingNotif] = useState(false);
  /** Mientras activa/desactiva, el checkbox refleja la intención (el tilde no “salta”). */
  const [notifPendingChecked, setNotifPendingChecked] = useState(null);
  const [notifFeedback, setNotifFeedback] = useState({ type: "", text: "" });
  const [resolvingId, setResolvingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(() => !tutorPerfilCompleto(tutor));
  /** Con el registro pendiente el editor no se abre solo: los faltantes se piden arriba. */
  const [edicionPedida, setEdicionPedida] = useState(false);
  /** Evita que un reload posterior al guardado vuelva a abrir el formulario. */
  const preferViewAfterSaveRef = useRef(false);
  /** Mientras edita, no pisar el form local con un reload (HMR / re-fetch). */
  const editingRef = useRef(editing);
  editingRef.current = editing;

  async function loadSolicitudes() {
    const [rows, shares, accesos] = await Promise.all([
      listarSolicitudesPerfilTutor(tutor.id, { soloPendientes: true }),
      listarSolicitudesCompartirTutor(tutor.id, { soloPendientes: true }),
      listarSolicitudesAccesoMascotaTutor(tutor.id, { soloPendientes: true }),
    ]);
    setSolicitudes(rows);
    setCompartir(shares);
    setAccesosMascota(accesos);
    onSolicitudesChange?.(rows.length + shares.length + accesos.length);
  }

  useEffect(() => {
    let cancelled = false;
    preferViewAfterSaveRef.current = false;
    async function load() {
      try {
        const [profile, clinics, pets, sols, shares, accesos] = await Promise.all([
          obtenerTutor(tutor.id),
          listarClinicas(),
          listarMascotasTutorCompletas(tutor.id, tutor.email, {
            includeClinicos: false,
          }),
          listarSolicitudesPerfilTutor(tutor.id, { soloPendientes: true }),
          listarSolicitudesCompartirTutor(tutor.id, { soloPendientes: true }),
          listarSolicitudesAccesoMascotaTutor(tutor.id, { soloPendientes: true }),
        ]);
        if (cancelled) return;
        setClinicas(clinics);
        setMascotas(pets.mascotas || []);
        setTieneChapita(pets.mascotas.some((m) => m.chapita_id));
        setSolicitudes(sols);
        setCompartir(shares);
        setAccesosMascota(accesos);
        onSolicitudesChange?.(sols.length + shares.length + accesos.length);
        setMascotaElegida((prev) => {
          const next = { ...prev };
          for (const sol of shares) {
            if (sol.mascota_id) {
              next[sol.id] = sol.mascota_id;
              continue;
            }
            if (!next[sol.id] && pets.mascotas?.[0]?.chapita_id) {
              next[sol.id] = pets.mascotas[0].chapita_id;
            } else if (!next[sol.id] && pets.mascotas?.[0]?.key) {
              next[sol.id] = pets.mascotas[0].chapita_id || pets.mascotas[0].id || "";
            }
          }
          return next;
        });
        // No pisar dirección/datos que el tutor está cargando en el formulario.
        if (!editingRef.current) {
          setForm(emptyTutorPerfilForm(profile));
          const completo = tutorPerfilCompleto(profile);
          if (preferViewAfterSaveRef.current || completo) {
            setEditing(false);
          } else {
            setEditing(true);
          }
        }
        refreshTutor({ ...tutor, ...profile });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el perfil.");
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutor.id]);

  // Se recarga al volver a la pestaña (keep-alive): mascotas y turnos cambian en otras.
  useEffect(() => {
    if (!isActive) return undefined;
    let cancelled = false;
    async function loadResumen() {
      try {
        const [pets, historial, citas] = await Promise.all([
          listarMascotasTutorCompletas(tutor.id, tutor.email, { includeClinicos: false }),
          historialClinicoTutor(tutor.id, tutor.email),
          listarCitasTutor(tutor.id, tutor.email),
        ]);
        if (cancelled) return;
        const proxima = (citas.proximas || []).find(
          (c) => !["cancelada", "lista_espera", "no_asistio"].includes(String(c.estado || "")),
        );
        setResumen({
          mascotas: pets.mascotas || [],
          consultas: historial.consultas || [],
          archivos: historial.archivos || [],
          proximoTurno: proxima?.inicio || null,
        });
        setResumenError("");
      } catch (err) {
        if (cancelled) return;
        setResumen((prev) => prev || { mascotas: [], consultas: [], archivos: [] });
        setResumenError(
          err instanceof Error ? err.message : "No se pudo cargar el resumen de tus mascotas.",
        );
      }
    }
    loadResumen();
    return () => {
      cancelled = true;
    };
  }, [isActive, tutor.id, tutor.email]);

  usePanelNestedView(isActive && Boolean(consultaAbierta), () => {
    if (!consultaAbierta) return false;
    setConsultaAbierta(null);
    return true;
  });

  function editar() {
    setError("");
    setMessage("");
    setEditing(true);
    setEdicionPedida(true);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function descargarConsulta(c) {
    const nombre = c.mascota_nombre || c.clinica_pacientes?.nombre || "mascota";
    const slug = nombre.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 40);
    downloadTextFile(
      `consulta-${slug}-${String(c.fecha || "").slice(0, 10)}.txt`,
      buildConsultaText(c),
    );
  }

  function cancelEdit() {
    setForm(emptyTutorPerfilForm(tutor));
    setError("");
    setMessage("");
    setEditing(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!(await confirmGuardar("el perfil del tutor"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const updated = await actualizarTutor(tutor.id, form);
      setForm(emptyTutorPerfilForm(updated));
      preferViewAfterSaveRef.current = true;
      refreshTutor({ ...tutor, ...updated, email: tutor.email });
      setMessage("Perfil actualizado.");
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleNotifMobile(checked) {
    setError("");
    setNotifFeedback({ type: "", text: "" });
    setNotifPendingChecked(checked);
    setEnablingNotif(true);
    try {
      if (!checked) {
        const { disablePushNotifications } = await import("@/lib/chapitas/pushClient");
        await disablePushNotifications();
        setForm((f) => ({ ...f, notif_push_mobile: false }));
        setNotifFeedback({
          type: "ok",
          text: "Notificaciones push desactivadas. Guardá el perfil para confirmar.",
        });
        return;
      }
      await pedirPermisoNotificacionesMobile(tutor.id);
      setForm((f) => ({ ...f, notif_push_mobile: true }));
      setNotifFeedback({
        type: "ok",
        text: "Notificaciones push activadas. Guardá el perfil para confirmar.",
      });
    } catch (err) {
      setForm((f) => ({ ...f, notif_push_mobile: false }));
      setNotifFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "No se pudieron activar las notificaciones.",
      });
    } finally {
      setNotifPendingChecked(null);
      setEnablingNotif(false);
    }
  }

  async function resolverSolicitud(id, aceptar) {
    setResolvingId(id);
    setError("");
    setMessage("");
    try {
      if (aceptar) {
        const updated = await aceptarCambioPerfilTutor(tutor.id, id);
        refreshTutor({ ...tutor, ...updated, email: tutor.email });
        setForm((f) => ({
          ...f,
          ...emptyTutorPerfilForm(updated),
        }));
        setMessage("Cambio aceptado. Tu perfil se actualizó.");
      } else {
        await rechazarCambioPerfilTutor(tutor.id, id);
        setMessage("Cambio rechazado. Tus datos quedan como estaban.");
      }
      await loadSolicitudes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo resolver la solicitud.");
    } finally {
      setResolvingId("");
    }
  }

  const direccionCompleta = componerDireccion(tutor) || tutor.direccion;
  const preferida = clinicas.find((c) => c.id === tutor.clinica_preferida_id);
  const mascotasFicha = (resumen?.mascotas || []).map((m) => ({
    ...m,
    id: m.key,
    sinFicha: !m.chapita_id,
  }));

  return (
    <div ref={topRef} className="scroll-mt-20">
      {registroPendiente ? (
        <RegistroPendienteCard
          tutorId={tutor.id}
          diasRestantes={diasRestantes}
          onCompletado={(updated) => {
            setForm(emptyTutorPerfilForm(updated));
            preferViewAfterSaveRef.current = true;
            refreshTutor({ ...tutor, ...updated, email: tutor.email });
            setEditing(false);
            setMessage("Registro completo. ¡Gracias!");
            onRegistroCompletado?.();
          }}
        />
      ) : null}

      <FichaTutorVista
        nombre={tutor.nombre_completo}
        cuentaAguara
        email={tutor.email}
        telefono={tutor.telefono}
        telefonoSecundario={tutor.telefono_secundario}
        dni={tutor.dni}
        direccion={direccionCompleta}
        editor={
          editing && (!registroPendiente || edicionPedida) ? (
            <form onSubmit={handleSubmit} className="config-v3 space-y-5 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-aguara-ink">Editar perfil</h3>
                  <p className="mt-1 text-sm text-stone-500">Modificá los datos y guardá los cambios.</p>
                </div>
                {tutorPerfilCompleto(tutor) ? (
                  <button
                    type="button"
                    className={secondaryBtnClass}
                    onClick={cancelEdit}
                    disabled={saving}
                  >
                    Cancelar
                  </button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Nombre y apellido"
                  id="tu-nombre"
                  incomplete={isBlankValue(form.nombre_completo)}
                >
                  <input
                    id="tu-nombre"
                    required
                    className={withIncompleteFieldClass(
                      fieldClass,
                      isBlankValue(form.nombre_completo),
                    )}
                    value={form.nombre_completo}
                    onChange={(e) => setForm((f) => ({ ...f, nombre_completo: e.target.value }))}
                  />
                </Field>
                <Field label="Email" id="tu-email">
                  <input
                    id="tu-email"
                    disabled
                    className={`${fieldClass} bg-stone-50 text-stone-500`}
                    value={tutor.email}
                  />
                </Field>
                <Field label="Teléfono" id="tu-tel" incomplete={isBlankValue(form.telefono)}>
                  <input
                    id="tu-tel"
                    required
                    className={withIncompleteFieldClass(fieldClass, isBlankValue(form.telefono))}
                    value={form.telefono}
                    onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
                  />
                </Field>
                <Field label="Teléfono secundario" id="tu-tel2">
                  <input
                    id="tu-tel2"
                    className={fieldClass}
                    value={form.telefono_secundario}
                    onChange={(e) => setForm((f) => ({ ...f, telefono_secundario: e.target.value }))}
                  />
                </Field>
                <Field label="DNI" id="tu-dni">
                  <input
                    id="tu-dni"
                    inputMode="numeric"
                    autoComplete="off"
                    className={fieldClass}
                    value={form.dni}
                    onChange={(e) => setForm((f) => ({ ...f, dni: e.target.value }))}
                  />
                </Field>
              </div>

              <div className="space-y-3 border-t border-stone-100 pt-4">
                <h3 className="text-sm font-semibold text-aguara-ink">Dirección</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Calle"
                    id="tu-calle"
                    incomplete={!componerDireccion(form) && isBlankValue(form.calle)}
                  >
                    <input
                      id="tu-calle"
                      className={withIncompleteFieldClass(
                        fieldClass,
                        !componerDireccion(form) && isBlankValue(form.calle),
                      )}
                      value={form.calle}
                      onChange={(e) => setForm((f) => ({ ...f, calle: e.target.value }))}
                      placeholder="Ej. Av. San Martín"
                    />
                  </Field>
                  <Field label="Numeración" id="tu-num">
                    <input
                      id="tu-num"
                      className={fieldClass}
                      value={form.numeracion}
                      onChange={(e) => setForm((f) => ({ ...f, numeracion: e.target.value }))}
                      placeholder="Ej. 1234"
                    />
                  </Field>
                  <Field label="Casa o edificio" id="tu-vivienda">
                    <select
                      id="tu-vivienda"
                      className={fieldClass}
                      value={form.tipo_vivienda}
                      onChange={(e) => setForm((f) => ({ ...f, tipo_vivienda: e.target.value }))}
                    >
                      <option value="">Seleccionar…</option>
                      <option value="casa">Casa</option>
                      <option value="edificio">Edificio</option>
                    </select>
                  </Field>
                  <Field label="Piso / departamento" id="tu-piso">
                    <input
                      id="tu-piso"
                      className={fieldClass}
                      value={form.piso_depto}
                      onChange={(e) => setForm((f) => ({ ...f, piso_depto: e.target.value }))}
                      placeholder={form.tipo_vivienda === "edificio" ? "Ej. 3° B" : "Opcional"}
                    />
                  </Field>
                  <Field
                    label="Localidad"
                    id="tu-localidad"
                    incomplete={!componerDireccion(form) && isBlankValue(form.localidad)}
                  >
                    <input
                      id="tu-localidad"
                      className={withIncompleteFieldClass(
                        fieldClass,
                        !componerDireccion(form) && isBlankValue(form.localidad),
                      )}
                      value={form.localidad}
                      onChange={(e) => setForm((f) => ({ ...f, localidad: e.target.value }))}
                      placeholder="Ej. Godoy Cruz"
                    />
                  </Field>
                  <Field
                    label="Provincia"
                    id="tu-provincia"
                    incomplete={!componerDireccion(form) && isBlankValue(form.provincia)}
                  >
                    <input
                      id="tu-provincia"
                      className={withIncompleteFieldClass(
                        fieldClass,
                        !componerDireccion(form) && isBlankValue(form.provincia),
                      )}
                      value={form.provincia}
                      onChange={(e) => setForm((f) => ({ ...f, provincia: e.target.value }))}
                      placeholder="Ej. Mendoza"
                    />
                  </Field>
                  <Field label="Link de ubicación (Google Maps)" id="tu-maps" className="sm:col-span-2">
                    <input
                      id="tu-maps"
                      type="url"
                      className={fieldClass}
                      value={form.maps_url}
                      onChange={(e) => setForm((f) => ({ ...f, maps_url: e.target.value }))}
                      placeholder="https://maps.google.com/… (pegar enlace de Maps)"
                    />
                  </Field>
                </div>
              </div>

              <div className="space-y-3 border-t border-stone-100 pt-4">
                <h3 className="text-sm font-semibold text-aguara-ink">Notificaciones</h3>
                <div className="space-y-2">
                  <label className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3 text-sm text-aguara-ink">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={
                        notifPendingChecked !== null
                          ? notifPendingChecked
                          : Boolean(form.notif_push_mobile)
                      }
                      disabled={enablingNotif}
                      onChange={(e) => handleToggleNotifMobile(e.target.checked)}
                    />
                    <span>
                      <span className="font-medium">Activar notificaciones push</span>
                      <span className="mt-0.5 block text-stone-500">
                        Avisos con sonido aunque la app esté cerrada (turnos, escaneos, recordatorios).
                        En iPhone hace falta instalar Aguará en Inicio.
                        {enablingNotif ? " Activando…" : ""}
                      </span>
                    </span>
                  </label>
                  {enablingNotif ? (
                    <p className="text-xs text-stone-500">
                      Si el navegador pide permiso, aceptalo. Si no aparece nada, recargá la página.
                    </p>
                  ) : null}
                  {notifFeedback.text ? (
                    <p
                      className={
                        notifFeedback.type === "error"
                          ? "text-sm text-red-700"
                          : "text-sm text-emerald-700"
                      }
                      role={notifFeedback.type === "error" ? "alert" : "status"}
                    >
                      {notifFeedback.text}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-3 border-t border-stone-100 pt-4">
                <h3 className="text-sm font-semibold text-aguara-ink">Recordatorios</h3>
                <p className="text-sm text-stone-500">
                  Elegí cuánto antes avisarte y por qué canales (podés marcar varios).
                </p>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-aguara-ink">Anticipación</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {ANTICIPACION_OPTS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm text-aguara-ink"
                      >
                        <input
                          type="checkbox"
                          checked={form.recordatorio_anticipacion.includes(opt.id)}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              recordatorio_anticipacion: toggleInList(
                                f.recordatorio_anticipacion,
                                opt.id,
                              ),
                            }))
                          }
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-aguara-ink">Canales</legend>
                  <div className="grid gap-2 sm:grid-cols-1">
                    {CANAL_OPTS.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm text-aguara-ink"
                      >
                        <input
                          type="checkbox"
                          checked={form.recordatorio_canales.includes(opt.id)}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              recordatorio_canales: toggleInList(f.recordatorio_canales, opt.id),
                            }))
                          }
                        />
                        {opt.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>

              <div className="border-t border-stone-100 pt-4">
                <Field label="Sucursal de preferencia" id="tu-suc">
                  <select
                    id="tu-suc"
                    className={fieldClass}
                    value={form.clinica_preferida_id}
                    onChange={(e) => setForm((f) => ({ ...f, clinica_preferida_id: e.target.value }))}
                  >
                    <option value="">Sin preferencia</option>
                    {clinicas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                        {c.ciudad ? ` · ${c.ciudad}` : ""}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const preferida = clinicas.find((c) => c.id === form.clinica_preferida_id);
                    if (!preferida) return null;
                    return (
                      <div className="mt-2 flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2">
                        <ClinicaLogoMark
                          logoUrl={preferida.logo_url}
                          nombre={preferida.nombre}
                          size={40}
                        />
                        <div className="min-w-0 text-sm">
                          <p className="font-medium text-aguara-ink">{preferida.nombre}</p>
                          {preferida.ciudad ? (
                            <p className="text-stone-500">{preferida.ciudad}</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })()}
                </Field>
              </div>

              {error ? <p className="text-sm text-red-700">{error}</p> : null}
              {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={saving} className={primaryBtnClass}>
                  {saving ? "Guardando…" : "Guardar perfil"}
                </button>
                {tutorPerfilCompleto(tutor) ? (
                  <button
                    type="button"
                    className={secondaryBtnClass}
                    onClick={cancelEdit}
                    disabled={saving}
                  >
                    Cancelar
                  </button>
                ) : null}
              </div>
            </form>
          ) : null
        }
        acciones={
          <>
            <button type="button" className={fichaBtnSecundario} onClick={editar}>
              <IconEdit className="h-3.5 w-3.5" />
              Editar perfil
            </button>
            {irA ? (
              <button
                type="button"
                className={fichaBtnPrimario}
                onClick={() => irA("agenda", { agendaPrefill: { openForm: true } })}
              >
                <IconCalendarPlus className="h-3.5 w-3.5" />
                Sacar turno
              </button>
            ) : null}
          </>
        }
        avisos={
          <>
            {!tutorTieneDireccion(tutor) && !registroPendiente ? (
              <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-950">
                <p className="font-semibold">Falta tu dirección</p>
                <p className="mt-1 text-orange-900/80">
                  Completá calle, localidad y, si podés, un link de Maps. Sirve para turnos a domicilio y
                  para ubicar a tu mascota si se pierde.
                </p>
              </div>
            ) : null}

            {!editing && error ? (
              <p className="text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            {!editing && message ? <p className="text-sm text-emerald-700">{message}</p> : null}
            {resumenError ? (
              <p className="text-sm text-red-700" role="alert">
                {resumenError}
              </p>
            ) : null}

            {accesosMascota.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-aguara-ink">
                  Pedidos de acceso a tus mascotas
                </h3>
                {accesosMascota.map((sol) => {
                  const solicitante =
                    sol.tutores?.nombre_completo || sol.tutores?.email || "Un tutor";
                  const pet = sol.mascotas?.nombre_mascota || "una mascota";
                  return (
                    <div
                      key={sol.id}
                      className="rounded-2xl border border-sky-200 bg-sky-50 p-4"
                    >
                      <p className="text-sm font-semibold text-sky-950">
                        {solicitante} pide acceso a {pet}
                      </p>
                      <p className="mt-1 text-sm text-sky-900/80">
                        Si aceptás, podrá verla en su cuenta de tutor (Red Aguará).
                      </p>
                      {sol.mensaje ? (
                        <p className="mt-2 text-sm text-sky-900">{sol.mensaje}</p>
                      ) : null}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={primaryBtnClass}
                          disabled={Boolean(resolvingId)}
                          onClick={async () => {
                            setResolvingId(sol.id);
                            setError("");
                            try {
                              await aceptarAccesoMascotaTutor(tutor.id, sol.id);
                              setMessage(`Autorizaste el acceso a ${pet}.`);
                              await loadSolicitudes();
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : "No se pudo aceptar.",
                              );
                            } finally {
                              setResolvingId("");
                            }
                          }}
                        >
                          {resolvingId === sol.id ? "…" : "Aceptar acceso"}
                        </button>
                        <button
                          type="button"
                          className={secondaryBtnClass}
                          disabled={Boolean(resolvingId)}
                          onClick={async () => {
                            if (
                              !(await confirmAccion(
                                `¿Rechazar el pedido de acceso a ${pet}?`,
                              ))
                            ) {
                              return;
                            }
                            setResolvingId(sol.id);
                            setError("");
                            try {
                              await rechazarAccesoMascotaTutor(tutor.id, sol.id);
                              setMessage("Pedido de acceso rechazado.");
                              await loadSolicitudes();
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : "No se pudo rechazar.",
                              );
                            } finally {
                              setResolvingId("");
                            }
                          }}
                        >
                          Rechazar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {compartir.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-aguara-ink">
                  Solicitudes para ver tu perfil
                </h3>
                {compartir.map((sol) => (
                  <div key={sol.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <div className="flex items-center gap-3">
                      <ClinicaLogoMark
                        logoUrl={sol.clinicas?.logo_url}
                        nombre={sol.clinicas?.nombre}
                        size={40}
                      />
                      <p className="text-sm font-semibold text-amber-950">
                        {sol.clinicas?.nombre || "Clínica"}
                        {sol.clinicas?.ciudad ? ` · ${sol.clinicas.ciudad}` : ""}
                      </p>
                    </div>
                    <p className="mt-1 text-sm text-amber-900/80">
                      {sol.mascota_id
                        ? "Pide acceso solo a una mascota concreta. Si aceptás, la clínica verá únicamente esa mascota."
                        : "Quiere ver tus datos de contacto y una mascota que elijas."}
                    </p>
                    {sol.mensaje ? <p className="mt-2 text-sm text-amber-900">{sol.mensaje}</p> : null}
                    <div className="mt-3">
                      <label className="mb-1 block text-sm font-medium text-amber-950" htmlFor={`share-pet-${sol.id}`}>
                        Mascota a compartir
                      </label>
                      <select
                        id={`share-pet-${sol.id}`}
                        className={fieldClass}
                        value={mascotaElegida[sol.id] || sol.mascota_id || ""}
                        disabled={Boolean(sol.mascota_id)}
                        onChange={(e) =>
                          setMascotaElegida((prev) => ({ ...prev, [sol.id]: e.target.value }))
                        }
                      >
                        <option value="">Seleccionar mascota…</option>
                        {mascotas
                          .filter((m) => m.chapita_id)
                          .filter((m) => !sol.mascota_id || String(m.chapita_id) === String(sol.mascota_id))
                          .map((m) => (
                            <option key={m.key} value={m.chapita_id}>
                              {m.nombre}
                              {m.especie ? ` · ${m.especie}` : ""}
                            </option>
                          ))}
                      </select>
                      {sol.mascota_id ? (
                        <p className="mt-1 text-xs text-amber-800">
                          La clínica pidió esta mascota por su identificador; no se puede cambiar.
                        </p>
                      ) : mascotas.filter((m) => m.chapita_id).length === 0 ? (
                        <p className="mt-1 text-xs text-amber-800">
                          Necesitás una mascota con identificador QR para compartir.
                        </p>
                      ) : null}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={primaryBtnClass}
                        disabled={Boolean(resolvingId)}
                        onClick={async () => {
                          setResolvingId(sol.id);
                          setError("");
                          try {
                            await aceptarCompartirPerfilTutor(
                              tutor.id,
                              sol.id,
                              mascotaElegida[sol.id] || sol.mascota_id,
                            );
                            setMessage(
                              "Compartiste esa mascota con la clínica. Solo verán esa ficha.",
                            );
                            await loadSolicitudes();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "No se pudo aceptar.");
                          } finally {
                            setResolvingId("");
                          }
                        }}
                      >
                        {resolvingId === sol.id ? "…" : "Aceptar y compartir"}
                      </button>
                      <button
                        type="button"
                        className={secondaryBtnClass}
                        disabled={Boolean(resolvingId)}
                        onClick={async () => {
                          const clinicaLabel = sol.clinicas?.nombre || "la clínica";
                          if (
                            !(await confirmAccion(
                              `¿Rechazar la solicitud de ${clinicaLabel}?`,
                            ))
                          ) {
                            return;
                          }
                          setResolvingId(sol.id);
                          setError("");
                          try {
                            await rechazarCompartirPerfilTutor(tutor.id, sol.id);
                            setMessage("Solicitud rechazada.");
                            await loadSolicitudes();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "No se pudo rechazar.");
                          } finally {
                            setResolvingId("");
                          }
                        }}
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {solicitudes.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-aguara-ink">
                  Cambios propuestos por clínicas
                </h3>
                {solicitudes.map((sol) => {
                  const prev = sol.datos_anteriores || {};
                  const next = sol.datos_propuestos || {};
                  const keys = Object.keys(LABELS).filter(
                    (k) => String(prev[k] || "") !== String(next[k] || ""),
                  );
                  return (
                    <div
                      key={sol.id}
                      className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <ClinicaLogoMark
                          logoUrl={sol.clinicas?.logo_url}
                          nombre={sol.clinicas?.nombre}
                          size={40}
                        />
                        <p className="text-sm font-semibold text-amber-950">
                          {sol.clinicas?.nombre || "Clínica"}
                          {sol.clinicas?.ciudad ? ` · ${sol.clinicas.ciudad}` : ""}
                        </p>
                      </div>
                      <p className="mt-1 text-sm text-amber-900/80">
                        Proponen actualizar tu información. Solo se aplica si aceptás.
                      </p>
                      <ul className="mt-3 space-y-1 text-sm text-amber-950">
                        {keys.length === 0 ? (
                          <li>Sin diferencias detectadas.</li>
                        ) : (
                          keys.map((k) => (
                            <li key={k}>
                              <strong>{LABELS[k]}:</strong> {prev[k] || "—"} → {next[k] || "—"}
                            </li>
                          ))
                        )}
                      </ul>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={primaryBtnClass}
                          disabled={Boolean(resolvingId)}
                          onClick={() => resolverSolicitud(sol.id, true)}
                        >
                          {resolvingId === sol.id ? "…" : "Aceptar cambio"}
                        </button>
                        <button
                          type="button"
                          className={secondaryBtnClass}
                          disabled={Boolean(resolvingId)}
                          onClick={() => resolverSolicitud(sol.id, false)}
                        >
                          Rechazar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {!tieneChapita ? (
              <div className="rounded-2xl border border-aguara-orange/30 bg-aguara-cream/50 p-5">
                <p className="text-sm font-semibold text-aguara-ink">Conseguí tu identificador QR Aguará</p>
                <p className="mt-1 text-sm text-stone-600">
                  Todavía no tenés un QR registrado. Con el identificador tu mascota queda identificada si se
                  pierde y vinculás su ficha a tu cuenta en segundos.
                </p>
                <Link href="/" className={`${primaryBtnClass} mt-4`}>
                  Activar / comprar identificador
                </Link>
              </div>
            ) : null}
          </>
        }
        cargando={!resumen}
        mascotas={mascotasFicha}
        mascotasActivas={mascotasFicha.filter((m) => !m.fallecido).length}
        onAgregarMascota={irA ? () => irA("mascotas") : undefined}
        onVerFicha={
          irA ? (m) => irA("mascotas", { mascotaFocusId: m.chapita_id }) : undefined
        }
        visitas={(resumen?.consultas || []).slice(0, 5)}
        archivos={resumen?.archivos || []}
        onDescargarVisita={descargarConsulta}
        onVerVisita={setConsultaAbierta}
        tituloProxima="Próximo turno"
        proximaFecha={resumen?.proximoTurno || null}
        terceraColumna={
          <FichaColumna
            tono="naranja"
            titulo="Mis preferencias"
            icon={IconSettings}
            accion={
              <button
                type="button"
                className="grid h-7 w-7 place-items-center rounded-md text-orange-700 transition hover:bg-white"
                aria-label="Editar perfil"
                title="Editar perfil"
                onClick={editar}
              >
                <IconEdit className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="space-y-3 rounded-xl border border-orange-100 bg-white/80 p-3">
              <ReadField label="Dirección" value={direccionCompleta} />
              <ReadField label="Google Maps">
                {tutor.maps_url ? (
                  <a
                    href={tutor.maps_url}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-sm text-aguara-orange underline-offset-2 hover:underline"
                  >
                    {tutor.maps_url}
                  </a>
                ) : (
                  <p className="text-sm text-aguara-ink">—</p>
                )}
              </ReadField>
              <ReadField
                label="Push en el celular"
                value={tutor.notif_push_mobile ? "Activadas" : "Desactivadas"}
              />
              <ReadField
                label="Anticipación"
                value={labelsFromOpts(tutor.recordatorio_anticipacion, ANTICIPACION_OPTS)}
              />
              <ReadField
                label="Canales"
                value={labelsFromOpts(tutor.recordatorio_canales, CANAL_OPTS)}
              />
              <ReadField label="Sucursal de preferencia">
                {preferida ? (
                  <div className="flex items-center gap-2">
                    <ClinicaLogoMark
                      logoUrl={preferida.logo_url}
                      nombre={preferida.nombre}
                      size={32}
                    />
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-aguara-ink">{preferida.nombre}</p>
                      {preferida.ciudad ? (
                        <p className="text-stone-500">{preferida.ciudad}</p>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-stone-500">Sin preferencia</p>
                )}
              </ReadField>
            </div>
          </FichaColumna>
        }
      >
        <div className="config-v3 space-y-4">
          <PanelVistaPreferida audience="tutor" audienceId={tutor.id} />
          <MfaSettingsPanel email={tutor.email} />
        </div>
      </FichaTutorVista>

      {consultaAbierta ? (
        <ConsultaHcLecturaModal
          consulta={consultaAbierta}
          perfilNombre={consultaAbierta.mascota_nombre || "Mascota"}
          archivos={(resumen?.archivos || []).filter((a) => a.consulta_id === consultaAbierta.id)}
          onClose={() => setConsultaAbierta(null)}
        />
      ) : null}
    </div>
  );
}
