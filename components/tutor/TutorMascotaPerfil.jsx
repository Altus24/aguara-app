"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useTutorAuth } from "@/context/TutorAuthContext";
import { etiquetaEstado } from "@/lib/chapitas/clinicaOps";
import { isDigitalMascotaId } from "@/lib/chapitas/chapitaId";
import {
  actualizarClinicaReferenciaMascota,
  actualizarDatosBasicosMascota,
  actualizarFotoMascota,
  cargarPerfilClinicoMascota,
  marcarMascotaPerdida,
} from "@/lib/chapitas/mascotaPerfil";
import {
  chapitaDisponibleParaActivar,
  vincularChapitaAMascotaDigital,
} from "@/lib/chapitas/mascotasTutor";
import EscaneosMascotaSection from "@/components/tutor/EscaneosMascotaSection";
import {
  actualizarDesparasitacionTutor,
  actualizarVacunaTutor,
  crearDesparasitacionTutor,
  crearTratamientoTutor,
  crearVacunaTutor,
  eliminarTratamientoTutor,
  listarClinicas,
} from "@/lib/chapitas/tutorPortal";
import { confirmAccion, confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  CLINICA_AGREGAR_VALUE,
  ESPECIES_MASCOTA,
  SEXOS_MASCOTA,
  TEMPERAMENTOS_MASCOTA,
} from "@/components/mascotas/MascotaRegistroFields";
import MedicacionExtrasFields, {
  formatHorariosLabel,
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import DesparasitacionesCatalogoList from "@/components/mascotas/DesparasitacionesCatalogoList";
import VacunasCatalogoList from "@/components/mascotas/VacunasCatalogoList";
import {
  diasHastaFecha,
  enVentanaRecordatorio,
  etiquetaDiasVencimiento,
} from "@/lib/chapitas/recordatoriosVentana";
import { razasParaEspecie } from "@/lib/chapitas/razas";
import {
  ConsultaHcLecturaModal,
  ConsultaHistorialList,
} from "@/components/hc/ConsultaHistorialUi";
import {
  Field,
  cardClass,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";

export default function TutorMascotaPerfil() {
  const params = useParams();
  const router = useRouter();
  const chapitaId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { tutor, isAuthenticated, authLoading } = useTutorAuth();

  const [perfil, setPerfil] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [nombre, setNombre] = useState("");
  const [especie, setEspecie] = useState("Perro");
  const [raza, setRaza] = useState("");
  const [sexo, setSexo] = useState("");
  const [nroChip, setNroChip] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [peso, setPeso] = useState("");
  const [castrado, setCastrado] = useState("");
  const [fallecido, setFallecido] = useState(false);
  const [temperamento, setTemperamento] = useState("");
  const [enfermedad, setEnfermedad] = useState("");
  const [medicacion, setMedicacion] = useState("");
  const [datosAdicionales, setDatosAdicionales] = useState("");
  const [clinicaCabeceraId, setClinicaCabeceraId] = useState("");
  const [clinicaRefNombre, setClinicaRefNombre] = useState("");
  const [clinicaRefDireccion, setClinicaRefDireccion] = useState("");
  const [clinicaRefTelefono, setClinicaRefTelefono] = useState("");
  const [clinicaRefMsg, setClinicaRefMsg] = useState("");
  const [savingClinicaRef, setSavingClinicaRef] = useState(false);
  const [showClinicaRefModal, setShowClinicaRefModal] = useState(false);
  const [draftRef, setDraftRef] = useState({
    nombre: "",
    direccion: "",
    telefono: "",
  });
  const [clinicas, setClinicas] = useState([]);
  const [saving, setSaving] = useState(false);
  const [codigoChapita, setCodigoChapita] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkMsg, setLinkMsg] = useState("");
  const [showVincularModal, setShowVincularModal] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [fotoMsg, setFotoMsg] = useState("");
  const [busyPerdida, setBusyPerdida] = useState(false);
  const [perdidaMsg, setPerdidaMsg] = useState("");
  /** Pestaña de ficha clínica: vacunas | consultas | tratamientos */
  const [fichaTab, setFichaTab] = useState("vacunas");
  const [consultaAbierta, setConsultaAbierta] = useState(null);
  const fotoInputRef = useRef(null);
  const sinChapita = isDigitalMascotaId(chapitaId);
  const sacarTurnoHref = `/tutor?tab=agenda&sacar=1&mascota=${encodeURIComponent(chapitaId)}`;
  const FICHA_TABS = [
    { id: "vacunas", label: "Vacunas" },
    { id: "consultas", label: "Consultas" },
    { id: "tratamientos", label: "Tratamientos" },
  ];

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(`/tutor/login?from=/tutor/mascota/${chapitaId}`);
    }
  }, [authLoading, isAuthenticated, router, chapitaId]);

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const data = await cargarPerfilClinicoMascota(chapitaId);
      if (!data) {
        setPerfil(null);
        setError("No encontramos esa mascota.");
        return;
      }
      if (tutor?.id && data.tutor_id && data.tutor_id !== tutor.id) {
        setPerfil(null);
        setError("Esta mascota no pertenece a tu cuenta.");
        return;
      }
      setPerfil(data);
      setNombre(data.nombre || "");
      setEspecie(data.especie || "Perro");
      setRaza(data.raza || "");
      setSexo(data.sexo || "");
      setNroChip(data.nro_chip || "");
      setFechaNacimiento(data.fecha_nacimiento || "");
      setPeso(data.peso != null ? String(data.peso) : "");
      setCastrado(data.castrado === true ? "si" : data.castrado === false ? "no" : "ns");
      setFallecido(Boolean(data.fallecido));
      setTemperamento(data.temperamento || "");
      setEnfermedad(data.enfermedad || "");
      setMedicacion(data.medicacion || "");
      setDatosAdicionales(data.datos_adicionales || "");
      setClinicaCabeceraId(data.clinica_cabecera_id || "");
      setClinicaRefNombre(data.clinica_ref_nombre || "");
      setClinicaRefDireccion(data.clinica_ref_direccion || "");
      setClinicaRefTelefono(data.clinica_ref_telefono || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el perfil.");
      setPerfil(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!chapitaId || authLoading || !isAuthenticated || !tutor?.id) return;
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapitaId, authLoading, isAuthenticated, tutor?.id]);

  useEffect(() => {
    let cancelled = false;
    listarClinicas()
      .then((rows) => {
        if (cancelled) return;
        const list = (rows || []).filter((c) => c?.id && String(c.nombre || "").trim());
        setClinicas(list);
      })
      .catch(() => {
        if (!cancelled) setClinicas([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Si la cabecera guardada apunta a una clínica borrada, no la dejamos seleccionada.
  useEffect(() => {
    if (!clinicas.length || !clinicaCabeceraId) return;
    if (clinicas.some((c) => String(c.id) === String(clinicaCabeceraId))) return;
    setClinicaCabeceraId("");
  }, [clinicas, clinicaCabeceraId]);

  async function handleSaveBasics(event) {
    event.preventDefault();
    if (!(await confirmGuardar("los datos de la mascota"))) return;
    setSaving(true);
    setError("");
    setClinicaRefMsg("");
    try {
      await actualizarDatosBasicosMascota(chapitaId, {
        nombre_mascota: nombre,
        especie,
        raza,
        sexo,
        nro_chip: nroChip,
        fecha_nacimiento: fechaNacimiento,
        peso,
        castrado,
        temperamento,
        enfermedad,
        medicacion,
        datos_adicionales: datosAdicionales,
        clinica_cabecera_id: clinicaCabeceraId || null,
        clinica_ref_nombre: clinicaRefNombre,
        clinica_ref_direccion: clinicaRefDireccion,
        clinica_ref_telefono: clinicaRefTelefono,
        fallecido,
      });
      setEditing(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los datos.");
    } finally {
      setSaving(false);
    }
  }

  function openClinicaRefModal() {
    setDraftRef({
      nombre: clinicaRefNombre,
      direccion: clinicaRefDireccion,
      telefono: clinicaRefTelefono,
    });
    setClinicaRefMsg("");
    setShowClinicaRefModal(true);
  }

  function handleClinicaSelectChange(value) {
    if (value === CLINICA_AGREGAR_VALUE) {
      setClinicaCabeceraId("");
      openClinicaRefModal();
      return;
    }
    setShowClinicaRefModal(false);
    setClinicaCabeceraId(value);
    if (value) {
      setClinicaRefNombre("");
      setClinicaRefDireccion("");
      setClinicaRefTelefono("");
      setClinicaRefMsg("");
    }
  }

  async function handleGuardarClinicaRef() {
    const nombreClinica = draftRef.nombre.trim();
    if (!nombreClinica) {
      setClinicaRefMsg("Indicá al menos el nombre de la clínica.");
      return;
    }
    if (!(await confirmGuardar(`la clínica de referencia “${nombreClinica}”`))) return;
    setSavingClinicaRef(true);
    setError("");
    setClinicaRefMsg("");
    try {
      await actualizarClinicaReferenciaMascota(chapitaId, {
        clinica_cabecera_id: null,
        clinica_ref_nombre: nombreClinica,
        clinica_ref_direccion: draftRef.direccion.trim(),
        clinica_ref_telefono: draftRef.telefono.trim(),
      });
      setClinicaCabeceraId("");
      setClinicaRefNombre(nombreClinica);
      setClinicaRefDireccion(draftRef.direccion.trim());
      setClinicaRefTelefono(draftRef.telefono.trim());
      setClinicaRefMsg("Clínica de referencia guardada.");
      setShowClinicaRefModal(false);
      setEditing(false);
      await reload();
    } catch (err) {
      setClinicaRefMsg(
        err instanceof Error ? err.message : "No se pudo guardar la clínica.",
      );
    } finally {
      setSavingClinicaRef(false);
    }
  }

  async function handleFotoChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    if (!(await confirmGuardar("la nueva foto de perfil"))) return;
    setUploadingFoto(true);
    setError("");
    setFotoMsg("");
    try {
      await actualizarFotoMascota(chapitaId, file);
      setFotoMsg("Foto actualizada.");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la foto.");
    } finally {
      setUploadingFoto(false);
    }
  }

  async function handleVincularChapita(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!(await confirmGuardar("el vínculo del identificador a esta mascota"))) return;
    setLinking(true);
    setError("");
    setLinkMsg("");
    try {
      const check = await chapitaDisponibleParaActivar(codigoChapita);
      if (!check.ok) throw new Error(check.message);
      const result = await vincularChapitaAMascotaDigital({
        tutorId: tutor.id,
        mascotaDigitalId: chapitaId,
        chapitaCodigo: check.id,
      });
      const nuevoId = result.chapita_id || check.id;
      setLinkMsg(`Identificador ${nuevoId} vinculado.`);
      router.replace(`/tutor/mascota/${encodeURIComponent(nuevoId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo vincular el identificador.");
    } finally {
      setLinking(false);
    }
  }

  const hoy = new Date().toISOString().slice(0, 10);
  const recordatoriosPerfil = useMemo(() => {
    if (!perfil) return [];
    const rows = [];
    for (const v of perfil.vacunas || []) {
      if (!enVentanaRecordatorio(v.proxima_fecha)) continue;
      rows.push({
        id: `vac-${v.origen || "c"}-${v.id}`,
        tipo: "Vacuna",
        title: v.nombre,
        date: v.proxima_fecha,
        diasLabel: etiquetaDiasVencimiento(diasHastaFecha(v.proxima_fecha)),
        sort: v.proxima_fecha,
      });
    }
    for (const d of perfil.desparasitaciones || []) {
      if (!enVentanaRecordatorio(d.proxima_fecha)) continue;
      rows.push({
        id: `desp-prox-${d.id}`,
        tipo: "Desparasitación",
        title: d.producto,
        date: d.proxima_fecha,
        diasLabel: etiquetaDiasVencimiento(diasHastaFecha(d.proxima_fecha)),
        detail: "Fecha de caducidad / próxima dosis",
        sort: d.proxima_fecha,
      });
    }
    for (const r of perfil.recordatorios || []) {
      if (r.activo === false) continue;
      const esMedicacion = r.tipo === "medicacion";
      const tipoLabel =
        r.tipo === "medicacion"
          ? "Medicación"
          : r.tipo === "control"
            ? "Control"
            : r.tipo === "vacuna"
              ? "Vacuna"
              : "Recordatorio";
      const horariosLabel = formatHorariosLabel(r.horarios);
      rows.push({
        id: `rec-${r.origen || "c"}-${r.id}`,
        tipo: tipoLabel,
        title: r.titulo,
        date: r.fecha_proxima || null,
        dateLabel: r.de_por_vida
          ? "De por vida"
          : r.fecha_proxima
            ? null
            : esMedicacion
              ? "Sin fecha límite"
              : null,
        diasLabel: r.de_por_vida
          ? null
          : r.fecha_proxima
            ? etiquetaDiasVencimiento(diasHastaFecha(r.fecha_proxima))
            : null,
        detail: [r.detalle, horariosLabel ? `Horarios: ${horariosLabel}` : null]
          .filter(Boolean)
          .join(" · ") || null,
        sort: r.de_por_vida
          ? "0000-00-00"
          : r.fecha_proxima || "9999-12-31",
      });
    }
    if (perfil.proximaCita?.inicio) {
      const dia = String(perfil.proximaCita.inicio).slice(0, 10);
      if (enVentanaRecordatorio(dia)) {
        rows.push({
          id: `cita-${perfil.proximaCita.id}`,
          tipo: "Turno",
          title: perfil.proximaCita.clinicas?.nombre || "Clínica",
          dateLabel: formatDateTime(perfil.proximaCita.inicio),
          diasLabel: etiquetaDiasVencimiento(diasHastaFecha(dia)),
          detail: perfil.proximaCita.motivo || etiquetaEstado(perfil.proximaCita.estado),
          sort: dia,
        });
      }
    }
    return rows.sort((a, b) => String(a.sort).localeCompare(String(b.sort)));
  }, [perfil, hoy]);

  const razasDisponibles = useMemo(() => razasParaEspecie(especie || "Perro"), [especie]);
  const razaFueraDeLista = Boolean(raza) && !razasDisponibles.includes(raza);

  function cancelEditing() {
    if (!perfil) {
      setEditing(false);
      return;
    }
    setNombre(perfil.nombre || "");
    setEspecie(perfil.especie || "Perro");
    setRaza(perfil.raza || "");
    setSexo(perfil.sexo || "");
    setNroChip(perfil.nro_chip || "");
    setFechaNacimiento(perfil.fecha_nacimiento || "");
    setPeso(perfil.peso != null ? String(perfil.peso) : "");
    setCastrado(perfil.castrado === true ? "si" : perfil.castrado === false ? "no" : "ns");
    setFallecido(Boolean(perfil.fallecido));
    setTemperamento(perfil.temperamento || "");
    setEnfermedad(perfil.enfermedad || "");
    setMedicacion(perfil.medicacion || "");
    setDatosAdicionales(perfil.datos_adicionales || "");
    setClinicaCabeceraId(perfil.clinica_cabecera_id || "");
    setClinicaRefNombre(perfil.clinica_ref_nombre || "");
    setClinicaRefDireccion(perfil.clinica_ref_direccion || "");
    setClinicaRefTelefono(perfil.clinica_ref_telefono || "");
    setEditing(false);
  }

  if (authLoading || loading) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-stone-500">
        Cargando…
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-stone-500">
        Redirigiendo…
      </section>
    );
  }

  if (error && !perfil) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-12 text-center">
        <p className="text-sm text-red-700">{error}</p>
        <Link href="/tutor" className="mt-4 inline-block text-sm text-aguara-orange underline">
          Volver a mis mascotas
        </Link>
      </section>
    );
  }

  if (!perfil) return null;

  const castradoValor =
    perfil.castrado === true ? "Sí" : perfil.castrado === false ? "No" : "N/S";
  const clinicaAsignada =
    perfil.clinica_cabecera?.nombre || perfil.clinica_ref_nombre || null;
  const clinicaDetalle = [
    clinicaAsignada,
    perfil.clinica_cabecera?.ciudad || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const recordatoriosSinCita = recordatoriosPerfil.filter((item) => item.tipo !== "Turno");
  const reloadPerfilFicha = async () => {
    const next = await cargarPerfilClinicoMascota(chapitaId);
    setPerfil(next);
  };

  async function handleTogglePerdida() {
    const activar = !perfil.perdida;
    const ok = await confirmAccion(
      activar
        ? `¿Marcar a ${perfil.nombre} como mascota perdida?`
        : `¿Marcar a ${perfil.nombre} como encontrada?`,
    );
    if (!ok) return;
    setBusyPerdida(true);
    setPerdidaMsg("");
    setError("");
    try {
      await marcarMascotaPerdida(perfil.chapitaId || chapitaId, activar);
      setPerdidaMsg(
        activar
          ? "Aviso de mascota perdida activado."
          : "Marcaste a tu mascota como encontrada.",
      );
      await reload();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo actualizar el estado de mascota perdida.",
      );
    } finally {
      setBusyPerdida(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/tutor" className={secondaryBtnClass}>
          ← Mis mascotas
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/tutor?tab=recordatorios"
            className="text-sm font-medium text-aguara-orange underline"
          >
            Ver todos los recordatorios
          </Link>
          {!editing ? (
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => setEditing(true)}
            >
              Editar
            </button>
          ) : null}
        </div>
      </div>

      <div className={`${cardClass} mb-5`}>
        {editing ? (
          <form onSubmit={handleSaveBasics} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-aguara-orange">Mi mascota</p>
              <button
                type="button"
                className="text-sm text-aguara-orange underline"
                onClick={cancelEditing}
              >
                Cancelar
              </button>
            </div>
            <div className="flex items-start gap-4">
              <div className="shrink-0">
                {perfil.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={perfil.foto_url}
                    alt=""
                    className="size-20 rounded-2xl object-cover"
                  />
                ) : (
                  <span className="grid size-20 place-items-center rounded-2xl bg-aguara-cream text-2xl font-semibold text-aguara-orange">
                    {nombre?.charAt(0)?.toUpperCase() || "·"}
                  </span>
                )}
                <input
                  ref={fotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFotoChange}
                />
                <button
                  type="button"
                  disabled={uploadingFoto}
                  className="mt-2 w-full text-center text-xs font-medium text-aguara-orange underline disabled:opacity-60"
                  onClick={() => fotoInputRef.current?.click()}
                >
                  {uploadingFoto ? "Subiendo…" : perfil.foto_url ? "Cambiar foto" : "Agregar foto"}
                </button>
              </div>
              <div className="min-w-0 flex-1 grid gap-3 sm:grid-cols-2">
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium text-stone-700">Nombre</span>
                  <input
                    required
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Especie</span>
                  <select
                    required
                    value={especie}
                    onChange={(e) => {
                      setEspecie(e.target.value);
                      setRaza("");
                    }}
                    className={fieldClass}
                  >
                    {ESPECIES_MASCOTA.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Raza</span>
                  <select
                    value={raza}
                    onChange={(e) => setRaza(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Sin especificar</option>
                    {razasDisponibles.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                    {razaFueraDeLista ? <option value={raza}>{raza}</option> : null}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Sexo</span>
                  <select
                    required
                    value={sexo}
                    onChange={(e) => setSexo(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Elegí una opción</option>
                    {SEXOS_MASCOTA.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Nº de chip</span>
                  <input
                    value={nroChip}
                    onChange={(e) => setNroChip(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Fecha de nacimiento</span>
                  <input
                    type="date"
                    value={fechaNacimiento}
                    onChange={(e) => setFechaNacimiento(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Peso actual (kg)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={peso}
                    onChange={(e) => setPeso(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Castrado/a</span>
                  <select
                    required
                    value={castrado}
                    onChange={(e) => setCastrado(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Elegí una opción</option>
                    <option value="si">Sí</option>
                    <option value="no">No</option>
                    <option value="ns">No lo sé</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Temperamento</span>
                  <select
                    required
                    value={temperamento}
                    onChange={(e) => setTemperamento(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Elegí una opción</option>
                    {TEMPERAMENTOS_MASCOTA.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium text-stone-700">
                    ¿Posee alguna enfermedad? ¿Cuál?
                  </span>
                  <input
                    value={enfermedad}
                    onChange={(e) => setEnfermedad(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium text-stone-700">
                    ¿Toma alguna medicación? ¿Cuál?
                  </span>
                  <input
                    value={medicacion}
                    onChange={(e) => setMedicacion(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium text-stone-700">Datos adicionales</span>
                  <textarea
                    rows={3}
                    value={datosAdicionales}
                    onChange={(e) => setDatosAdicionales(e.target.value)}
                    className={fieldClass}
                  />
                </label>
                <label className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-3 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-stone-300 text-aguara-orange focus:ring-aguara-orange"
                    checked={fallecido}
                    onChange={(e) => setFallecido(e.target.checked)}
                  />
                  <span>
                    <span className="block font-medium text-stone-800">Fallecido/a</span>
                    <span className="mt-0.5 block text-xs text-stone-500">
                      Marcá esta opción si la mascota ya no está. Se verá en su ficha.
                    </span>
                  </span>
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium text-stone-700">
                    Clínica de cabecera{" "}
                    <span className="font-normal text-stone-500">(opcional)</span>
                  </span>
                  <select
                    value={
                      clinicaCabeceraId
                        ? clinicaCabeceraId
                        : clinicaRefNombre.trim()
                          ? CLINICA_AGREGAR_VALUE
                          : ""
                    }
                    onChange={(e) => handleClinicaSelectChange(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="">Sin clínica de cabecera</option>
                    <option value={CLINICA_AGREGAR_VALUE}>Agregar clínica</option>
                    {clinicas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                        {c.ciudad ? ` · ${c.ciudad}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {clinicaRefNombre.trim() && !clinicaCabeceraId ? (
                  <div className="sm:col-span-2 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-2 text-sm text-stone-700">
                    <p className="font-medium">{clinicaRefNombre}</p>
                    {clinicaRefDireccion ? (
                      <p className="text-stone-500">{clinicaRefDireccion}</p>
                    ) : null}
                    {clinicaRefTelefono ? (
                      <p className="text-stone-500">Tel. {clinicaRefTelefono}</p>
                    ) : null}
                    <button
                      type="button"
                      className="mt-2 text-sm font-medium text-orange-700 hover:underline"
                      onClick={openClinicaRefModal}
                    >
                      Editar clínica de referencia
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              {saving ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="mx-auto shrink-0 sm:mx-0">
              {perfil.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={perfil.foto_url}
                  alt=""
                  className="size-28 rounded-2xl object-cover sm:size-32"
                />
              ) : (
                <span className="grid size-28 place-items-center rounded-2xl bg-[#FFF1E8] text-4xl font-semibold text-[#F26419] sm:size-32">
                  {perfil.nombre?.charAt(0)?.toUpperCase() || "·"}
                </span>
              )}
              <input
                ref={fotoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFotoChange}
              />
              <button
                type="button"
                disabled={uploadingFoto}
                className="mt-2 w-full text-center text-xs font-medium text-[#F26419] underline disabled:opacity-60"
                onClick={() => fotoInputRef.current?.click()}
              >
                {uploadingFoto ? "Subiendo…" : perfil.foto_url ? "Cambiar foto" : "Agregar foto"}
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#F26419]">Mi mascota</p>
                    {perfil.fallecido ? (
                      <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                        Fallecido/a
                      </span>
                    ) : null}
                    {perfil.perdida ? (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                        Marcada como perdida
                        {perfil.perdida_desde
                          ? ` · desde ${formatDateTime(perfil.perdida_desde)}`
                          : ""}
                      </span>
                    ) : null}
                  </div>
                  <h1 className="mt-1 text-3xl font-semibold tracking-tight text-aguara-ink">
                    {perfil.nombre}
                  </h1>
                  <p className="mt-1 text-sm text-stone-500">
                    {[perfil.especie, perfil.raza, perfil.sexo].filter(Boolean).join(" · ") ||
                      "Mascota"}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                  {sinChapita ? (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkMsg("");
                        setError("");
                        setShowVincularModal(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFF1E8] px-3 py-1.5 text-xs font-semibold text-[#F26419] transition hover:bg-[#ffe4d1]"
                    >
                      <IconIdBadge className="h-3.5 w-3.5" />
                      Sin identificador todavía
                    </button>
                  ) : (
                    <span className="inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                      <IconIdBadge className="h-3.5 w-3.5" />
                      QR activo · {perfil.chapitaId || chapitaId}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busyPerdida}
                    onClick={handleTogglePerdida}
                    className={
                      perfil.perdida
                        ? secondaryBtnClass
                        : "inline-flex h-9 items-center justify-center rounded-full bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    }
                  >
                    {busyPerdida
                      ? "Guardando…"
                      : perfil.perdida
                        ? "Ya la encontré"
                        : "Mascota Perdida"}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {perfil.nro_sistema ? (
                  <PerfilDatoIcon
                    icon={<IconSistema />}
                    label="N° sistema"
                    value={perfil.nro_sistema}
                    mono
                  />
                ) : null}
                {perfil.fecha_nacimiento ? (
                  <PerfilDatoIcon
                    icon={<IconCalendario />}
                    label="Nacimiento"
                    value={formatDate(perfil.fecha_nacimiento)}
                  />
                ) : null}
                {perfil.edad ? (
                  <PerfilDatoIcon icon={<IconEdad />} label="Edad" value={perfil.edad} />
                ) : null}
                {perfil.peso != null ? (
                  <PerfilDatoIcon
                    icon={<IconPeso />}
                    label="Peso"
                    value={`${perfil.peso} kg`}
                  />
                ) : null}
                <PerfilDatoIcon
                  icon={<IconCastrado />}
                  label="Castrado/a"
                  value={castradoValor}
                />
                {perfil.temperamento ? (
                  <PerfilDatoIcon
                    icon={<IconTemperamento />}
                    label="Temperamento"
                    value={perfil.temperamento}
                  />
                ) : null}
                {clinicaDetalle ? (
                  <PerfilDatoIcon
                    icon={<IconClinica />}
                    label="Clínica"
                    value={clinicaDetalle}
                    className="sm:col-span-2"
                  />
                ) : null}
                {perfil.nro_chip ? (
                  <PerfilDatoIcon
                    icon={<IconSistema />}
                    label="Chip"
                    value={perfil.nro_chip}
                    className="sm:col-span-2"
                  />
                ) : null}
              </div>

              {perfil.enfermedad || perfil.medicacion || perfil.datos_adicionales ? (
                <div className="mt-3 space-y-1 text-sm text-stone-500">
                  {perfil.enfermedad ? <p>Enfermedad: {perfil.enfermedad}</p> : null}
                  {perfil.medicacion ? <p>Medicación: {perfil.medicacion}</p> : null}
                  {perfil.datos_adicionales ? (
                    <p className="whitespace-pre-wrap">
                      Datos adicionales: {perfil.datos_adicionales}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {error ? (
        <p className="mb-4 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {fotoMsg ? <p className="mb-4 text-sm text-emerald-700">{fotoMsg}</p> : null}
      {perdidaMsg ? <p className="mb-4 text-sm text-emerald-700">{perdidaMsg}</p> : null}
      {linkMsg ? <p className="mb-4 text-sm text-emerald-700">{linkMsg}</p> : null}

      <section className={`${cardClass} mb-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-aguara-ink">Próximo turno y recordatorios</h2>
            <p className="text-sm text-stone-500">
              Turnos próximos y vencimientos de la semana
            </p>
          </div>
          <Link href={sacarTurnoHref} className={primaryBtnClass}>
            Sacar turno
          </Link>
        </div>

        {perfil.proximaCita ? (
          <div className="mt-4 rounded-xl border border-stone-100 bg-aguara-cream/40 px-3 py-3 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-aguara-orange">
              Próximo turno
            </p>
            <p className="mt-1 font-medium text-aguara-ink">
              {formatDateTime(perfil.proximaCita.inicio)}
            </p>
            <p className="text-stone-600">
              {perfil.proximaCita.clinicas?.nombre || "Clínica"}
              {perfil.proximaCita.clinicas?.ciudad
                ? ` · ${perfil.proximaCita.clinicas.ciudad}`
                : ""}
            </p>
            {perfil.proximaCita.motivo ? (
              <p className="text-stone-600">Motivo: {perfil.proximaCita.motivo}</p>
            ) : null}
            <p className="mt-1 text-stone-500">
              Estado: {etiquetaEstado(perfil.proximaCita.estado)}
            </p>
          </div>
        ) : null}

        {!perfil.proximaCita && recordatoriosSinCita.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">
            No hay turnos ni recordatorios cargados por ahora.
          </p>
        ) : recordatoriosSinCita.length > 0 ? (
          <ul className="mt-3 divide-y divide-stone-100">
            {recordatoriosSinCita.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-aguara-orange">
                    {item.tipo}
                  </p>
                  <p className="font-medium text-aguara-ink">{item.title}</p>
                  {item.detail ? <p className="text-stone-500">{item.detail}</p> : null}
                </div>
                <div className="shrink-0 text-right">
                  {item.diasLabel ? (
                    <p className="font-medium text-aguara-ink">{item.diasLabel}</p>
                  ) : null}
                  <p className="text-stone-600">
                    {item.dateLabel || (item.date ? formatDate(item.date) : "—")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <div className="mb-5">
        <EscaneosMascotaSection mascotaId={perfil.chapitaId || chapitaId} />
      </div>

      <div className={`${cardClass} !p-0 overflow-hidden`}>
        <div
          className="flex gap-1 overflow-x-auto border-b border-stone-200 px-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Ficha clínica"
        >
          {FICHA_TABS.map((item) => {
            const active = fichaTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFichaTab(item.id)}
                className={`min-h-[44px] shrink-0 px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border-b-2 border-[#F26419] text-[#F26419]"
                    : "border-b-2 border-transparent text-stone-500 hover:text-stone-800"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6" role="tabpanel">
          {fichaTab === "vacunas" ? (
            <div className="space-y-6">
              <VacunasPerfilSection
                embedded
                tutor={tutor}
                perfil={perfil}
                chapitaId={chapitaId}
                onChanged={reloadPerfilFicha}
              />
              <div className="border-t border-stone-100 pt-5">
                <DesparasitacionesPerfilSection
                  embedded
                  tutor={tutor}
                  perfil={perfil}
                  chapitaId={chapitaId}
                  onChanged={reloadPerfilFicha}
                />
              </div>
            </div>
          ) : null}

          {fichaTab === "consultas" ? (
            <div>
              <h3 className="text-base font-semibold text-aguara-ink">
                Historial de consultas
              </h3>
              <ConsultaHistorialList
                consultas={perfil.consultas || []}
                archivos={perfil.archivos || []}
                onOpen={setConsultaAbierta}
              />
            </div>
          ) : null}

          {fichaTab === "tratamientos" ? (
            <TratamientosPerfilSection
              embedded
              tutor={tutor}
              perfil={perfil}
              chapitaId={chapitaId}
              onChanged={reloadPerfilFicha}
            />
          ) : null}
        </div>
      </div>

      {consultaAbierta ? (
        <ConsultaHcLecturaModal
          consulta={consultaAbierta}
          perfilNombre={perfil?.nombre}
          perfilPeso={perfil?.peso}
          archivos={(perfil.archivos || []).filter(
            (a) => a.consulta_id === consultaAbierta.id,
          )}
          onClose={() => setConsultaAbierta(null)}
        />
      ) : null}

      {showVincularModal ? (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tutor-vincular-chapita-title"
          onClick={() => {
            if (linking) return;
            setShowVincularModal(false);
          }}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id="tutor-vincular-chapita-title"
              className="text-lg font-semibold text-stone-900"
            >
              Vincular identificador
            </h2>
            <p className="text-sm text-stone-500">
              Ingresá el código impreso en el identificador (o el del QR) para asociarlo a esta
              mascota.
            </p>
            <form onSubmit={handleVincularChapita} className="space-y-4">
              <Field label="Código del identificador" id="perfil-codigo-chapita-modal">
                <input
                  id="perfil-codigo-chapita-modal"
                  required
                  autoFocus
                  placeholder="Ej: T2-015"
                  className={fieldClass}
                  value={codigoChapita}
                  onChange={(e) => setCodigoChapita(e.target.value)}
                />
              </Field>
              {error ? (
                <p className="text-sm text-red-700" role="alert">
                  {error}
                </p>
              ) : null}
              {linkMsg ? <p className="text-sm text-emerald-700">{linkMsg}</p> : null}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className={secondaryBtnClass}
                  disabled={linking}
                  onClick={() => setShowVincularModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={linking} className={primaryBtnClass}>
                  {linking ? "Vinculando…" : "Guardar código / vincular"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {showClinicaRefModal ? (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tutor-clinica-ref-title"
          onClick={() => setShowClinicaRefModal(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="tutor-clinica-ref-title" className="text-lg font-semibold text-stone-900">
              Clínica de referencia
            </h2>
            <p className="text-sm text-stone-500">
              Aunque no esté en Aguará, queda como referencia de la mascota.
            </p>
            <label className="block text-sm">
              <span className="mb-1 block text-stone-600">Nombre</span>
              <input
                type="text"
                autoFocus
                value={draftRef.nombre}
                onChange={(e) => {
                  setDraftRef((d) => ({ ...d, nombre: e.target.value }));
                  setClinicaRefMsg("");
                }}
                className={fieldClass}
                placeholder="Ej. Veterinaria San Roque"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-stone-600">Dirección</span>
              <input
                type="text"
                value={draftRef.direccion}
                onChange={(e) => {
                  setDraftRef((d) => ({ ...d, direccion: e.target.value }));
                  setClinicaRefMsg("");
                }}
                className={fieldClass}
                placeholder="Calle, número, ciudad"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-stone-600">Teléfono de contacto</span>
              <input
                type="tel"
                value={draftRef.telefono}
                onChange={(e) => {
                  setDraftRef((d) => ({ ...d, telefono: e.target.value }));
                  setClinicaRefMsg("");
                }}
                className={fieldClass}
                placeholder="Ej. 11 5555-1234"
              />
            </label>
            {clinicaRefMsg ? (
              <p
                className={`text-sm ${
                  /guardada/i.test(clinicaRefMsg) ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {clinicaRefMsg}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() => setShowClinicaRefModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingClinicaRef}
                onClick={handleGuardarClinicaRef}
                className={primaryBtnClass}
              >
                {savingClinicaRef ? "Guardando…" : "Guardar clínica"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function VacunasPerfilSection({ tutor, perfil, chapitaId, onChanged, embedded = false }) {
  const [busy, setBusy] = useState(false);

  return (
    <section className={embedded ? "space-y-3" : `${cardClass} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {embedded ? (
          <h3 className="text-base font-semibold text-aguara-ink">Vacunas</h3>
        ) : (
          <h2 className="text-lg font-semibold text-aguara-ink">Vacunas</h2>
        )}
        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
          Catálogo completo · vencimiento a 1 año
        </span>
      </div>
      <VacunasCatalogoList
        especie={perfil.especie}
        vacunas={perfil.vacunas || []}
        formatDate={formatDate}
        fieldClass={fieldClass}
        primaryBtnClass={primaryBtnClass}
        secondaryBtnClass={secondaryBtnClass}
        busy={busy}
        canUpdateVacuna={(v) => v.origen === "tutor" && Boolean(tutor?.id)}
        onRegistrar={async ({ nombre, fecha, proxima_fecha, imagen_url }) => {
          if (!tutor?.id) throw new Error("Sesión de tutor no disponible.");
          setBusy(true);
          try {
            await crearVacunaTutor(tutor.id, {
              mascota_id: chapitaId,
              paciente_id: perfil.pacienteIds?.[0] || null,
              nombre,
              fecha,
              proxima_fecha,
              imagen_url: imagen_url || null,
            });
            await onChanged();
          } finally {
            setBusy(false);
          }
        }}
        onActualizarFecha={async (vacuna, { fecha, proxima_fecha, imagen_url }) => {
          if (!tutor?.id) throw new Error("Sesión de tutor no disponible.");
          if (vacuna.origen !== "tutor") {
            throw new Error("Las vacunas de la clínica las actualiza la clínica.");
          }
          setBusy(true);
          try {
            const patch = {
              nombre: vacuna.nombre,
              fecha,
              proxima_fecha,
            };
            if (imagen_url !== undefined) {
              patch.imagen_url = imagen_url || null;
            }
            await actualizarVacunaTutor(tutor.id, vacuna.id, patch);
            await onChanged();
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}

function DesparasitacionesPerfilSection({
  tutor,
  perfil,
  chapitaId,
  onChanged,
  embedded = false,
}) {
  const [busy, setBusy] = useState(false);

  return (
    <section className={embedded ? "space-y-3" : `${cardClass} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {embedded ? (
          <h3 className="text-base font-semibold text-aguara-ink">Desparasitaciones</h3>
        ) : (
          <h2 className="text-lg font-semibold text-aguara-ink">Desparasitaciones</h2>
        )}
        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
          Interna / externa · vencimiento a 90 días
        </span>
      </div>
      <DesparasitacionesCatalogoList
        desparasitaciones={perfil.desparasitaciones || []}
        formatDate={formatDate}
        fieldClass={fieldClass}
        primaryBtnClass={primaryBtnClass}
        secondaryBtnClass={secondaryBtnClass}
        busy={busy}
        canUpdateDesparasitacion={(d) => d.origen === "tutor" && Boolean(tutor?.id)}
        onRegistrar={async ({ producto, fecha, proxima_fecha }) => {
          if (!tutor?.id) throw new Error("Sesión de tutor no disponible.");
          setBusy(true);
          try {
            await crearDesparasitacionTutor(tutor.id, {
              mascota_id: chapitaId,
              paciente_id: perfil.pacienteIds?.[0] || null,
              producto,
              fecha,
              proxima_fecha,
            });
            await onChanged();
          } finally {
            setBusy(false);
          }
        }}
        onActualizarFecha={async (row, { fecha, proxima_fecha }) => {
          if (!tutor?.id) throw new Error("Sesión de tutor no disponible.");
          if (row.origen !== "tutor") {
            throw new Error(
              "Las desparasitaciones de la clínica las actualiza la clínica.",
            );
          }
          setBusy(true);
          try {
            await actualizarDesparasitacionTutor(tutor.id, row.id, {
              producto: row.producto,
              fecha,
              proxima_fecha,
            });
            await onChanged();
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}

function TratamientosPerfilSection({
  tutor,
  perfil,
  chapitaId,
  onChanged,
  embedded = false,
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    titulo: "",
    detalle: "",
    fecha_inicio: new Date().toISOString().slice(0, 10),
    fecha_fin: "",
    de_por_vida: false,
    horarios: [""],
  });

  async function handleSubmit(event) {
    event.preventDefault();
    if (!tutor?.id) return;
    if (!(await confirmGuardar(`el tratamiento “${form.titulo.trim()}”`))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await crearTratamientoTutor(tutor.id, {
        mascota_id: chapitaId,
        paciente_id: perfil.pacienteIds?.[0] || null,
        titulo: form.titulo,
        detalle: form.detalle,
        fecha_inicio: form.fecha_inicio,
        fecha_fin: form.fecha_fin,
        de_por_vida: form.de_por_vida,
        horarios: normalizeHorarios(form.horarios),
      });
      setForm({
        titulo: "",
        detalle: "",
        fecha_inicio: new Date().toISOString().slice(0, 10),
        fecha_fin: "",
        de_por_vida: false,
        horarios: [""],
      });
      setMessage("Tratamiento agregado.");
      setShowAdd(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el tratamiento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={embedded ? undefined : cardClass}>
      <h3
        className={
          embedded
            ? "text-base font-semibold text-aguara-ink"
            : "text-lg font-semibold text-aguara-ink"
        }
      >
        Tratamientos activos
      </h3>

      {(perfil.tratamientos || []).length === 0 ? (
        <p className="mt-3 text-sm text-stone-500">Sin tratamientos activos.</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {(perfil.tratamientos || []).map((t) => (
            <li
              key={`${t.origen || "clinica"}-${t.id}`}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-aguara-cream/40 px-3 py-2"
            >
              <div>
                <strong>{t.titulo}</strong>
                {t.origen === "tutor" ? (
                  <span className="ml-1 text-xs text-aguara-orange">(cargado por vos)</span>
                ) : (
                  <span className="ml-1 text-xs text-stone-500">
                    (cargado por {t.clinica_nombre || "la clínica"})
                  </span>
                )}
                {t.detalle ? (
                  <span className="block text-stone-600">
                    <span className="text-stone-400">Dosis: </span>
                    {t.detalle}
                  </span>
                ) : null}
                <span className="mt-1 block text-stone-500">
                  Desde {formatDate(t.fecha_inicio)}
                  {t.de_por_vida
                    ? " · De por vida"
                    : t.fecha_fin
                      ? ` · Hasta ${formatDate(t.fecha_fin)}`
                      : ""}
                </span>
                {formatHorariosLabel(t.horarios) ? (
                  <span className="mt-0.5 block text-stone-500">
                    Horarios: {formatHorariosLabel(t.horarios)}
                  </span>
                ) : null}
              </div>
              {t.origen === "tutor" && tutor?.id ? (
                <button
                  type="button"
                  className="text-xs text-stone-500 underline"
                  onClick={async () => {
                    if (!(await confirmEliminar(`el tratamiento “${t.titulo}”`))) return;
                    try {
                      await eliminarTratamientoTutor(tutor.id, t.id);
                      await onChanged();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "No se pudo eliminar.");
                    }
                  }}
                >
                  Finalizar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-aguara-orange hover:underline"
        aria-expanded={showAdd}
        onClick={() => {
          setShowAdd((v) => !v);
          setError("");
          setMessage("");
        }}
      >
        {showAdd ? "Ocultar formulario" : "+ Agregar tratamiento"}
      </button>

      {showAdd ? (
        <form onSubmit={handleSubmit} className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Tratamiento / medicación" id="perf-tx-titulo" className="sm:col-span-2">
            <input
              id="perf-tx-titulo"
              required
              className={fieldClass}
              value={form.titulo}
              onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              placeholder="Nombre del medicamento o tratamiento"
            />
          </Field>
          <Field label="Detalle / indicaciones" id="perf-tx-det" className="sm:col-span-2">
            <input
              id="perf-tx-det"
              className={fieldClass}
              value={form.detalle}
              onChange={(e) => setForm((f) => ({ ...f, detalle: e.target.value }))}
              placeholder="Opcional"
            />
          </Field>
          <Field label="Inicio" id="perf-tx-ini" className="sm:col-span-2">
            <input
              id="perf-tx-ini"
              type="date"
              required
              className={fieldClass}
              value={form.fecha_inicio}
              onChange={(e) => setForm((f) => ({ ...f, fecha_inicio: e.target.value }))}
            />
          </Field>
          <div className="sm:col-span-2">
            <MedicacionExtrasFields
              fieldClass={fieldClass}
              horarios={form.horarios}
              onHorariosChange={(horarios) => setForm((f) => ({ ...f, horarios }))}
              dePorVida={form.de_por_vida}
              onDePorVidaChange={(de_por_vida) =>
                setForm((f) => ({
                  ...f,
                  de_por_vida,
                  fecha_fin: de_por_vida ? "" : f.fecha_fin,
                }))
              }
              fechaFin={form.fecha_fin}
              onFechaFinChange={(fecha_fin) => setForm((f) => ({ ...f, fecha_fin }))}
              fechaFinLabel="Fecha de finalización"
            />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              {saving ? "…" : "Agregar tratamiento"}
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="mt-2 text-sm text-emerald-700">{message}</p> : null}
    </section>
  );
}

function PerfilDatoIcon({ icon, label, value, mono = false, className = "" }) {
  return (
    <div className={`flex items-start gap-2.5 text-sm ${className}`}>
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#FFF1E8] text-[#F26419]">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-stone-400">{label}</p>
        <p
          className={`font-medium text-aguara-ink ${mono ? "font-mono text-[13px]" : ""}`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function IconSistema() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M4 3.5A1.5 1.5 0 0 1 5.5 2h9A1.5 1.5 0 0 1 16 3.5v13a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 16.5v-13Zm2 1.5v2h8v-2H6Zm0 4v1.5h5V9H6Zm0 3v1.5h8V12H6Z" />
    </svg>
  );
}

function IconCalendario() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M6 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h.5A2.5 2.5 0 0 1 18 6.5v9A2.5 2.5 0 0 1 15.5 18h-11A2.5 2.5 0 0 1 2 15.5v-9A2.5 2.5 0 0 1 4.5 4H5V3a1 1 0 0 1 1-1Zm10 7H4v6.5a.5.5 0 0 0 .5.5h11a.5.5 0 0 0 .5-.5V9Z" />
    </svg>
  );
}

function IconEdad() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm.75 2.5v3.19l2.03 2.03a.75.75 0 1 1-1.06 1.06l-2.35-2.35A.75.75 0 0 1 9 9.75V6.5a.75.75 0 0 1 1.5 0Z" />
    </svg>
  );
}

function IconPeso() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M7.5 3.5A1.5 1.5 0 0 1 9 2h2a1.5 1.5 0 0 1 1.5 1.5V5h1.75A2.75 2.75 0 0 1 17 7.75v7.5A2.75 2.75 0 0 1 14.25 18H5.75A2.75 2.75 0 0 1 3 15.25v-7.5A2.75 2.75 0 0 1 5.75 5H7.5V3.5Zm0 3H5.75c-.69 0-1.25.56-1.25 1.25v7.5c0 .69.56 1.25 1.25 1.25h8.5c.69 0 1.25-.56 1.25-1.25v-7.5c0-.69-.56-1.25-1.25-1.25H12.5v.75a.75.75 0 0 1-1.5 0V6.5h-2v.75a.75.75 0 0 1-1.5 0V6.5Z" />
    </svg>
  );
}

function IconCastrado() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path
        fillRule="evenodd"
        d="M10 1.5 2.5 5v4.5c0 4.3 2.95 7.95 7.5 9 4.55-1.05 7.5-4.7 7.5-9V5L10 1.5Zm3.03 6.28a.75.75 0 0 0-1.06-1.06L9 9.69 7.78 8.47a.75.75 0 0 0-1.06 1.06l1.75 1.75c.3.3.77.3 1.06 0l3.5-3.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function IconTemperamento() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M9.99 17.3c-.35 0-.7-.12-.97-.37C6.3 14.4 3.5 11.55 3.5 8.55 3.5 6.2 5.35 4.4 7.65 4.4c1.1 0 2.15.45 2.85 1.22A3.85 3.85 0 0 1 13.35 4.4c2.3 0 4.15 1.8 4.15 4.15 0 3-2.8 5.85-5.52 8.38a1.4 1.4 0 0 1-.99.37Z" />
    </svg>
  );
}

function IconClinica() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
      <path d="M4 3.5A1.5 1.5 0 0 1 5.5 2h9A1.5 1.5 0 0 1 16 3.5V18H4V3.5ZM9.25 5v2.25H7v1.5h2.25V11h1.5V8.75H13v-1.5H10.75V5h-1.5ZM6 13v1.5h3V13H6Zm5 0v1.5h3V13h-3Z" />
    </svg>
  );
}

function IconIdBadge({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden>
      <path d="M3.5 4.5A2.5 2.5 0 0 1 6 2h8a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 14 18H6a2.5 2.5 0 0 1-2.5-2.5v-11ZM10 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-3.5 7.25c0-1.1 1.57-1.75 3.5-1.75s3.5.65 3.5 1.75V14h-7v-.75Z" />
    </svg>
  );
}

