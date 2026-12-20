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
  enriquecerPerfilClinicoMascota,
  listarConsultasPerfilMascota,
  marcarMascotaPerdida,
} from "@/lib/chapitas/mascotaPerfil";
import {
  chapitaDisponibleParaActivar,
  eliminarMascotaTutor,
  vincularChapitaAMascotaDigital,
} from "@/lib/chapitas/mascotasTutor";
import BackButton, { IconArrowLeft } from "@/components/shared/BackButton";
import EscaneosMascotaSection from "@/components/tutor/EscaneosMascotaSection";
import { IconDownload, IconEdit, IconPlus, IconTrash } from "@/components/panel/icons";
import DescargarHistorialHcModal from "@/components/hc/DescargarHistorialHcModal";
import { PanelModal } from "@/components/panel/ui";
import { IconMedicacionRec } from "@/components/tutor/recordatorioIcons";
import {
  actualizarDesparasitacionTutor,
  actualizarTratamientoTutor,
  actualizarVacunaTutor,
  buildConsultaText,
  crearDesparasitacionTutor,
  crearTratamientoTutor,
  crearVacunaTutor,
  downloadTextFile,
  eliminarTratamientoTutor,
  listarClinicas,
} from "@/lib/chapitas/tutorPortal";
import { confirmAccion, confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { cropFotoPerfil } from "@/lib/cropFotoPerfil";
import {
  CLINICA_AGREGAR_VALUE,
  ESPECIE_AVE,
  ESPECIES_MASCOTA,
  SEXOS_MASCOTA,
  TemperamentoCheckboxes,
  composeEspecie,
  esEspecieAve,
  especieSelectValue,
  parseTemperamentos,
  serializeTemperamentos,
} from "@/components/mascotas/MascotaRegistroFields";
import { especieDetalleFromValue } from "@/lib/chapitas/especiesMascota";
import MedicacionExtrasFields, {
  formatHorariosLabel,
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import AntirrabicaComprobanteSection from "@/components/mascotas/AntirrabicaComprobanteSection";
import CarnetVacunacionSection, {
  TIPO_CARNET_VACUNACION,
} from "@/components/mascotas/CarnetVacunacionSection";
import DesparasitacionesCatalogoList from "@/components/mascotas/DesparasitacionesCatalogoList";
import EsquemaVacunasView from "@/components/mascotas/EsquemaVacunasView";
import { esVacunaAntirrabica } from "@/lib/chapitas/vacunas";
import { DESPARASITACION_VIGENCIA_DIAS } from "@/lib/chapitas/desparasitaciones";
import { sincronizarRecordatorioDesparasitacion } from "@/lib/chapitas/desparasitacionRecordatorio";
import {
  guardarVigenciaDesparasitacion,
  leerVigenciaDesparasitacion,
} from "@/lib/chapitas/desparasitacionVigencia";
import {
  actualizarVacuna,
  crearArchivosDesdeFiles,
  eliminarArchivo,
} from "@/lib/chapitas/clinicaOps";
import {
  diasHastaFecha,
  enVentanaRecordatorio,
  etiquetaDiasVencimiento,
} from "@/lib/chapitas/recordatoriosVentana";
import RazaCombobox from "@/components/mascotas/RazaCombobox";
import {
  ConsultaHcLecturaModal,
} from "@/components/hc/ConsultaHistorialUi";
import { ConsultaHistorialTable } from "@/components/hc/ConsultaHistorialTable";
import { formatIdentificadorPublico } from "@/lib/chapitas/chapitaId";
import ReadField from "@/components/shared/ReadField";
import {
  IconCastrado,
  IconChip,
  IconClinica,
  IconColor,
  IconEdad,
  IconEnfermedad,
  IconEspecie,
  IconId,
  IconAlergias,
  IconMedicacion,
  IconNotas,
  IconPencil,
  IconPeso,
  IconRaza,
  IconSexo,
  IconSistema,
  IconTemperamento,
} from "@/components/shared/petProfileIcons";
import {
  Field,
  cardClass,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";

export default function TutorMascotaPerfil({
  chapitaId: chapitaIdProp,
  onBack = null,
  onDeleted = null,
  onChapitaIdChange = null,
  embedded = false,
} = {}) {
  const params = useParams();
  const router = useRouter();
  const paramsId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const chapitaId = chapitaIdProp || paramsId;
  const { tutor, isAuthenticated, authLoading } = useTutorAuth();
  const hideLocalBack = embedded && typeof onBack === "function";

  const [perfil, setPerfil] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [nombre, setNombre] = useState("");
  const [especie, setEspecie] = useState("Canino");
  const [especieDetalle, setEspecieDetalle] = useState("");
  const [raza, setRaza] = useState("");
  const [color, setColor] = useState("");
  const [sexo, setSexo] = useState("");
  const [nroChip, setNroChip] = useState("");
  const [fechaNacimiento, setFechaNacimiento] = useState("");
  const [peso, setPeso] = useState("");
  const [castrado, setCastrado] = useState("");
  const [fallecido, setFallecido] = useState(false);
  const [temperamento, setTemperamento] = useState("");
  const [enfermedad, setEnfermedad] = useState("");
  const [alergias, setAlergias] = useState("");
  const [medicacion, setMedicacion] = useState("");
  const [datosAdicionales, setDatosAdicionales] = useState("");
  const [clinicaCabeceraId, setClinicaCabeceraId] = useState("");
  const [clinicaRefNombre, setClinicaRefNombre] = useState("");
  const [clinicaRefDireccion, setClinicaRefDireccion] = useState("");
  const [clinicaRefTelefono, setClinicaRefTelefono] = useState("");
  const [clinicaRefMsg, setClinicaRefMsg] = useState("");
  const [savingClinicaRef, setSavingClinicaRef] = useState(false);
  const [showClinicaRefModal, setShowClinicaRefModal] = useState(false);
  /** Select del modal de cabecera: id | "" | CLINICA_AGREGAR_VALUE */
  const [draftCabeceraSelect, setDraftCabeceraSelect] = useState("");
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
  const [busyEliminar, setBusyEliminar] = useState(false);
  /** Pestaña de ficha clínica: vacunas | consultas | tratamientos */
  const [fichaTab, setFichaTab] = useState("vacunas");
  const [consultaAbierta, setConsultaAbierta] = useState(null);
  /** Estado propio: enriquecer/reload de ficha no debe pisar el HC. */
  const [consultas, setConsultas] = useState([]);
  const [loadingConsultas, setLoadingConsultas] = useState(false);
  const [consultasError, setConsultasError] = useState("");
  const [showPdfHistorialModal, setShowPdfHistorialModal] = useState(false);
  const consultasLoadSeq = useRef(0);
  const fotoInputRef = useRef(null);
  const sinChapita = isDigitalMascotaId(chapitaId);
  const sacarTurnoHref = `/tutor?tab=agenda&sacar=1&mascota=${encodeURIComponent(chapitaId)}`;
  const FICHA_TABS = [
    { id: "vacunas", label: "Vacunas" },
    { id: "consultas", label: "Consultas" },
    { id: "tratamientos", label: "Tratamientos" },
    { id: "escaneos", label: "Escaneos QR" },
  ];

  useEffect(() => {
    if (!authLoading && !isAuthenticated && chapitaId) {
      // QRs viejos apuntaban a /tutor/mascota/:id; sin sesión → ficha pública.
      router.replace(`/mascota/${encodeURIComponent(chapitaId)}`);
    }
  }, [authLoading, isAuthenticated, router, chapitaId]);

  async function cargarConsultasPerfil(data) {
    const pacienteIds = data?.pacienteIds || [];
    if (!pacienteIds.length) {
      setConsultasError("");
      setLoadingConsultas(false);
      setConsultas([]);
      return [];
    }
    const seq = ++consultasLoadSeq.current;
    setLoadingConsultas(true);
    setConsultasError("");
    try {
      const rows = await listarConsultasPerfilMascota(pacienteIds);
      if (seq !== consultasLoadSeq.current) return rows;
      setConsultas(rows);
      return rows;
    } catch (err) {
      if (seq !== consultasLoadSeq.current) return [];
      console.error("No se pudieron cargar las consultas del tutor:", err);
      setConsultasError(
        err instanceof Error ? err.message : "No se pudo cargar el historial de consultas.",
      );
      setConsultas([]);
      return [];
    } finally {
      if (seq === consultasLoadSeq.current) setLoadingConsultas(false);
    }
  }

  function applyPerfilForm(data) {
    setNombre(data.nombre || "");
    setEspecie(especieSelectValue(data.especie || "Canino"));
    setEspecieDetalle(especieDetalleFromValue(data.especie));
    setRaza(data.raza || "");
    setColor(data.color || "");
    setSexo(data.sexo || "");
    setNroChip(data.nro_chip || "");
    setFechaNacimiento(data.fecha_nacimiento || "");
    setPeso(data.peso != null ? String(data.peso) : "");
    setCastrado(data.castrado === true ? "si" : data.castrado === false ? "no" : "ns");
    setFallecido(Boolean(data.fallecido));
    setTemperamento(data.temperamento || "");
    setEnfermedad(data.enfermedad || "");
    setAlergias(data.alergias || "");
    setMedicacion(data.medicacion || "");
    setDatosAdicionales(data.datos_adicionales || "");
    setClinicaCabeceraId(data.clinica_cabecera_id || "");
    setClinicaRefNombre(data.clinica_ref_nombre || "");
    setClinicaRefDireccion(data.clinica_ref_direccion || "");
    setClinicaRefTelefono(data.clinica_ref_telefono || "");
  }

  async function reload() {
    setLoading(true);
    setError("");
    consultasLoadSeq.current += 1;
    setConsultas([]);
    setConsultasError("");
    const loadChapitaId = chapitaId;
    try {
      // 1º paint: cabecera + vacunas/desparas. El resto en background.
      const data = await cargarPerfilClinicoMascota(chapitaId, { secondary: false });
      if (!data) {
        setPerfil(null);
        setError("No encontramos esa mascota.");
        setLoading(false);
        return;
      }
      if (tutor?.id && data.tutor_id && data.tutor_id !== tutor.id) {
        setPerfil(null);
        setError("Esta mascota no pertenece a tu cuenta.");
        setLoading(false);
        return;
      }
      setPerfil(data);
      applyPerfilForm(data);
      setLoading(false);

      void cargarConsultasPerfil(data);
      void enriquecerPerfilClinicoMascota(loadChapitaId)
        .then((full) => {
          if (!full || String(full.chapitaId) !== String(loadChapitaId)) return;
          setPerfil((prev) => {
            if (!prev || String(prev.chapitaId) !== String(loadChapitaId)) return prev;
            // HC vive en estado `consultas`; no pisarlo con full.consultas ([]).
            return full;
          });
        })
        .catch((err) => {
          console.error("No se pudo completar la ficha de la mascota:", err);
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el perfil.");
      setPerfil(null);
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
    if (!parseTemperamentos(temperamento).length) {
      setError("Indicá al menos un temperamento.");
      return;
    }
    if (!(await confirmGuardar("los datos de la mascota"))) return;
    setSaving(true);
    setError("");
    setClinicaRefMsg("");
    try {
      await actualizarDatosBasicosMascota(chapitaId, {
        nombre_mascota: nombre,
        especie: composeEspecie(especieSelectValue(especie), especieDetalle),
        raza,
        color,
        sexo,
        nro_chip: nroChip,
        fecha_nacimiento: fechaNacimiento,
        peso,
        castrado,
        temperamento: serializeTemperamentos(temperamento) || null,
        enfermedad,
        alergias,
        medicacion,
        datos_adicionales: datosAdicionales,
        clinica_cabecera_id: clinicaCabeceraId || null,
        clinica_ref_nombre: clinicaRefNombre,
        clinica_ref_direccion: clinicaRefDireccion,
        clinica_ref_telefono: clinicaRefTelefono,
        fallecido,
      });
      setEditing(false);
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los datos.");
    } finally {
      setSaving(false);
    }
  }

  function openClinicaRefModal() {
    const cabeceraValida = clinicas.some(
      (c) => String(c.id) === String(clinicaCabeceraId || ""),
    );
    setDraftCabeceraSelect(
      cabeceraValida
        ? clinicaCabeceraId
        : clinicaRefNombre.trim()
          ? CLINICA_AGREGAR_VALUE
          : "",
    );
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

  function handleDraftCabeceraSelectChange(value) {
    setDraftCabeceraSelect(value);
    setClinicaRefMsg("");
    if (value !== CLINICA_AGREGAR_VALUE) {
      setDraftRef({ nombre: "", direccion: "", telefono: "" });
    }
  }

  async function handleGuardarClinicaRef() {
    const seleccion = draftCabeceraSelect;

    if (seleccion === CLINICA_AGREGAR_VALUE) {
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
        void reload();
      } catch (err) {
        setClinicaRefMsg(
          err instanceof Error ? err.message : "No se pudo guardar la clínica.",
        );
      } finally {
        setSavingClinicaRef(false);
      }
      return;
    }

    const clinicaElegida = clinicas.find((c) => String(c.id) === String(seleccion));
    const etiqueta = clinicaElegida?.nombre
      ? `la clínica “${clinicaElegida.nombre}”`
      : "quitar la clínica de cabecera";
    if (!(await confirmGuardar(etiqueta))) return;

    setSavingClinicaRef(true);
    setError("");
    setClinicaRefMsg("");
    try {
      await actualizarClinicaReferenciaMascota(chapitaId, {
        clinica_cabecera_id: seleccion || null,
        clinica_ref_nombre: "",
        clinica_ref_direccion: "",
        clinica_ref_telefono: "",
        permitirVacio: !seleccion,
      });
      setClinicaCabeceraId(seleccion || "");
      setClinicaRefNombre("");
      setClinicaRefDireccion("");
      setClinicaRefTelefono("");
      setClinicaRefMsg(seleccion ? "Clínica de cabecera guardada." : "Clínica quitada.");
      setShowClinicaRefModal(false);
      setEditing(false);
      void reload();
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
    let cropped = null;
    try {
      cropped = await cropFotoPerfil(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer la foto.");
      return;
    }
    if (!cropped) return;
    if (!(await confirmGuardar("la nueva foto de perfil"))) return;
    setUploadingFoto(true);
    setError("");
    setFotoMsg("");
    try {
      await actualizarFotoMascota(chapitaId, cropped);
      setFotoMsg("Foto actualizada.");
      void reload();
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
      if (typeof onChapitaIdChange === "function") {
        onChapitaIdChange(nuevoId);
      } else {
        router.replace(`/tutor?tab=mascotas&mascota=${encodeURIComponent(nuevoId)}`);
      }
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

  function cancelEditing() {
    if (!perfil) {
      setEditing(false);
      return;
    }
    setNombre(perfil.nombre || "");
    setEspecie(especieSelectValue(perfil.especie || "Canino"));
    setEspecieDetalle(especieDetalleFromValue(perfil.especie));
    setRaza(perfil.raza || "");
    setColor(perfil.color || "");
    setSexo(perfil.sexo || "");
    setNroChip(perfil.nro_chip || "");
    setFechaNacimiento(perfil.fecha_nacimiento || "");
    setPeso(perfil.peso != null ? String(perfil.peso) : "");
    setCastrado(perfil.castrado === true ? "si" : perfil.castrado === false ? "no" : "ns");
    setFallecido(Boolean(perfil.fallecido));
    setTemperamento(perfil.temperamento || "");
    setEnfermedad(perfil.enfermedad || "");
    setAlergias(perfil.alergias || "");
    setMedicacion(perfil.medicacion || "");
    setDatosAdicionales(perfil.datos_adicionales || "");
    setClinicaCabeceraId(perfil.clinica_cabecera_id || "");
    setClinicaRefNombre(perfil.clinica_ref_nombre || "");
    setClinicaRefDireccion(perfil.clinica_ref_direccion || "");
    setClinicaRefTelefono(perfil.clinica_ref_telefono || "");
    setEditing(false);
  }

  if (authLoading || (loading && !perfil)) {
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
        {hideLocalBack ? (
          <button
            type="button"
            className="mt-4 inline-block text-sm text-aguara-orange underline"
            onClick={onBack}
          >
            Volver a mis mascotas
          </button>
        ) : (
          <Link href="/tutor?tab=mascotas" className="mt-4 inline-block text-sm text-aguara-orange underline">
            Volver a mis mascotas
          </Link>
        )}
      </section>
    );
  }

  if (!perfil) return null;

  const castradoValor =
    perfil.castrado === true ? "Sí" : perfil.castrado === false ? "No" : "N/S";
  const clinicaAsignada =
    perfil.clinica_cabecera?.nombre || perfil.clinica_ref_nombre || null;
  const clinicaUbicacion =
    perfil.clinica_cabecera?.ciudad ||
    perfil.clinica_ref_direccion ||
    perfil.clinica_cabecera?.direccion ||
    null;
  const identificadorQr =
    formatIdentificadorPublico(perfil.chapitaId || chapitaId) ||
    (sinChapita ? null : perfil.chapitaId || chapitaId);
  const recordatoriosSinCita = recordatoriosPerfil.filter((item) => item.tipo !== "Turno");
  const reloadPerfilFicha = async () => {
    const next = await cargarPerfilClinicoMascota(chapitaId);
    if (!next) return;
    setPerfil(next);
    void cargarConsultasPerfil(next);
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
      void reload();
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

  const esTitular = Boolean(tutor?.id && perfil.tutor_id && String(perfil.tutor_id) === String(tutor.id));

  async function handleEliminarMascota() {
    if (!esTitular || busyEliminar) return;
    const nombre = perfil.nombre || "esta mascota";
    if (
      !(await confirmEliminar(
        `la mascota “${nombre}” y actualizar las clínicas donde está cargada`,
      ))
    ) {
      return;
    }
    setBusyEliminar(true);
    setError("");
    try {
      await eliminarMascotaTutor(tutor, perfil.chapitaId || chapitaId);
      if (typeof onDeleted === "function") {
        onDeleted();
        return;
      }
      if (typeof onBack === "function") {
        onBack();
        return;
      }
      router.push("/tutor?tab=mascotas");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la mascota.");
    } finally {
      setBusyEliminar(false);
    }
  }

  return (
    <section
      className={
        embedded
          ? "w-full"
          : "mx-auto w-full max-w-4xl px-4 py-8 sm:py-12"
      }
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {hideLocalBack ? (
          <button type="button" className={secondaryBtnClass} onClick={onBack}>
            <IconArrowLeft className="h-4 w-4" /> Volver
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <BackButton href="/tutor?tab=mascotas" label="Volver a mis mascotas" />
            <Link
              href="/tutor?tab=mascotas"
              className="text-sm font-medium text-slate-600 hover:text-[#f37021]"
            >
              Mis mascotas
            </Link>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/tutor?tab=recordatorios"
            className="text-sm font-medium text-aguara-orange underline"
          >
            Ver todos los recordatorios
          </Link>
          {esTitular ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-red-700 hover:underline disabled:opacity-60"
              disabled={busyEliminar}
              onClick={() => void handleEliminarMascota()}
            >
              <IconTrash className="h-4 w-4" />
              {busyEliminar ? "Eliminando…" : "Eliminar mascota"}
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
                    value={especieSelectValue(especie)}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEspecie(next);
                      if (next !== ESPECIE_AVE) setEspecieDetalle("");
                      setRaza("");
                    }}
                    className={fieldClass}
                  >
                    {ESPECIES_MASCOTA.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                    {especie && !ESPECIES_MASCOTA.includes(especieSelectValue(especie)) ? (
                      <option value={especie}>{especie}</option>
                    ) : null}
                  </select>
                  {esEspecieAve(especie) ? (
                    <input
                      className={`${fieldClass} mt-2`}
                      value={especieDetalle}
                      onChange={(e) => setEspecieDetalle(e.target.value)}
                      placeholder="¿Qué ave? Ej.: loro, canario…"
                      required
                      aria-label="Especificar ave"
                    />
                  ) : null}
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Raza</span>
                  <RazaCombobox
                    value={raza}
                    especie={especie || "Canino"}
                    onChange={setRaza}
                    fieldClass={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-stone-700">Color</span>
                  <input
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className={fieldClass}
                    placeholder="Ej. negro, atigrado, blanco y marrón"
                    autoComplete="off"
                  />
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
                <TemperamentoCheckboxes
                  idPrefix="tutor-edit-temperamento"
                  value={temperamento}
                  onChange={setTemperamento}
                  required
                  labelClassName="flex items-center gap-2 text-sm text-stone-700"
                />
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
                  <span className="mb-1 block font-medium text-stone-700">Alergias</span>
                  <input
                    value={alergias}
                    onChange={(e) => setAlergias(e.target.value)}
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
                  <span className="mb-1 block font-medium text-stone-700">Otros datos</span>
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
          <div className="space-y-5">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
              <div className="mx-auto w-full max-w-[12rem] shrink-0 text-center lg:mx-0 lg:max-w-[10.5rem] lg:text-left">
                {perfil.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={perfil.foto_url}
                    alt=""
                    className="mx-auto aspect-square w-full rounded-xl object-cover ring-1 ring-stone-200"
                  />
                ) : (
                  <span className="mx-auto grid aspect-square w-full place-items-center rounded-xl bg-[#FFF1E8] text-4xl font-semibold text-[#F26419]">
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
                <div className="mt-3 flex items-center justify-center gap-1.5 lg:justify-start">
                  <h1 className="text-xl font-semibold leading-tight tracking-tight text-slate-900">
                    {perfil.nombre}
                  </h1>
                  <button
                    type="button"
                    disabled={uploadingFoto}
                    title={perfil.foto_url ? "Cambiar foto" : "Agregar foto"}
                    aria-label={perfil.foto_url ? "Cambiar foto" : "Agregar foto"}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-[#F26419] transition hover:bg-[#FFF1E8] disabled:opacity-60"
                    onClick={() => fotoInputRef.current?.click()}
                  >
                    <IconCamera className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 lg:justify-start">
                  {sinChapita ? (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkMsg("");
                        setError("");
                        setShowVincularModal(true);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-full bg-[#FFF1E8] px-2.5 py-1 text-[11px] font-semibold text-[#F26419] transition hover:bg-[#ffe4d1]"
                    >
                      <IconIdBadge className="h-4 w-4" />
                      Sin identificador
                    </button>
                  ) : (
                    <span className="inline-flex items-center justify-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                      <IconIdBadge className="h-4 w-4" />
                      QR activo
                    </span>
                  )}
                  {perfil.perdida ? (
                    <span
                      className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-800"
                      title={
                        perfil.perdida_desde
                          ? `Desde ${formatDateTime(perfil.perdida_desde)}`
                          : undefined
                      }
                    >
                      Perdida
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyPerdida}
                      onClick={handleTogglePerdida}
                      className="inline-flex h-7 items-center justify-center rounded-full bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {busyPerdida ? "…" : "Perdida"}
                    </button>
                  )}
                  {perfil.perdida ? (
                    <button
                      type="button"
                      disabled={busyPerdida}
                      onClick={handleTogglePerdida}
                      className="inline-flex h-7 items-center justify-center rounded-full border border-stone-200 bg-white px-2.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
                    >
                      {busyPerdida ? "…" : "Ya la encontré"}
                    </button>
                  ) : null}
                  {perfil.fallecido ? (
                    <span className="inline-flex items-center rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                      Fallecido/a
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="grid min-w-0 flex-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(15rem,0.85fr)] lg:gap-6">
                <section className="min-w-0">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400">
                      Datos de la mascota
                    </h3>
                    <button
                      type="button"
                      title="Editar"
                      aria-label="Editar datos de la mascota"
                      className="inline-flex size-8 items-center justify-center rounded-lg text-[#F26419] transition hover:bg-[#FFF1E8]"
                      onClick={() => setEditing(true)}
                    >
                      <IconPencil className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                    <ReadField label="Especie" value={perfil.especie} icon={<IconEspecie />} />
                    <ReadField label="Raza" value={perfil.raza} icon={<IconRaza />} />
                    <ReadField label="Color" value={perfil.color} icon={<IconColor />} />
                    <ReadField label="Sexo" value={perfil.sexo} icon={<IconSexo />} />
                    <ReadField
                      label="Castrado"
                      value={castradoValor}
                      icon={<IconCastrado />}
                    />
                    <ReadField
                      label="Edad"
                      value={perfil.edad || perfil.fecha_nacimiento || null}
                      icon={<IconEdad />}
                    >
                      {perfil.edad || perfil.fecha_nacimiento ? (
                        <div className="flex flex-col gap-0.5">
                          {perfil.edad ? (
                            <span className="text-sm tabular-nums text-aguara-ink">
                              {perfil.edad}
                            </span>
                          ) : null}
                          {perfil.fecha_nacimiento ? (
                            <span className="text-[11px] tabular-nums text-stone-500">
                              {formatDate(perfil.fecha_nacimiento)}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </ReadField>
                    <ReadField
                      label="Peso"
                      value={
                        perfil.peso != null && perfil.peso !== ""
                          ? `${perfil.peso} kg`
                          : null
                      }
                      icon={<IconPeso />}
                    />
                    <ReadField
                      label="Temperamento"
                      value={perfil.temperamento}
                      icon={<IconTemperamento />}
                    />
                    <ReadField
                      label="Enfermedad"
                      value={perfil.enfermedad || null}
                      icon={<IconEnfermedad />}
                    />
                    <ReadField
                      label="Alergias"
                      value={perfil.alergias || null}
                      icon={<IconAlergias />}
                    />
                    <ReadField
                      label="Medicación"
                      value={perfil.medicacion || null}
                      icon={<IconMedicacion />}
                    />
                    <ReadField
                      label="Otros datos"
                      value={perfil.datos_adicionales || null}
                      icon={<IconNotas />}
                    />
                  </div>
                </section>

                <div className="space-y-4">
                  <section className="rounded-xl border border-stone-200 bg-stone-50/80 p-3.5 sm:p-4">
                    <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400">
                      Identificadores
                    </h3>
                    <div className="space-y-2">
                      <div className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-200/80">
                        <ReadField
                          label="ID de Sistema"
                          value={perfil.nro_sistema}
                          icon={<IconSistema />}
                        />
                      </div>
                      <div className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-200/80">
                        <ReadField
                          label="Identificador QR"
                          value={identificadorQr}
                          icon={<IconId />}
                        />
                      </div>
                      <div className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-200/80">
                        <ReadField label="Chip" value={perfil.nro_chip} icon={<IconChip />} />
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-stone-200 bg-white p-3.5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400">
                        <IconClinica className="h-5 w-5 text-[#F26419]" />
                        Clínica de cabecera
                      </h3>
                      <button
                        type="button"
                        title="Editar clínica"
                        aria-label="Editar clínica de cabecera"
                        className="inline-flex size-7 items-center justify-center rounded-lg text-[#F26419] transition hover:bg-[#FFF1E8]"
                        onClick={openClinicaRefModal}
                      >
                        <IconPencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {clinicaAsignada ? (
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Clínica: {clinicaAsignada}
                        </p>
                        {clinicaUbicacion ? (
                          <p className="mt-1 text-xs leading-relaxed text-stone-500">
                            {clinicaUbicacion}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-sm text-stone-500">Sin clínica de cabecera</p>
                    )}
                  </section>
                </div>
              </div>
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

      <section className={`${cardClass} mb-5 !p-4 sm:!p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-aguara-ink">
              Próximo turno y recordatorios
            </h2>
            <p className="text-xs text-stone-500">
              Turnos próximos y vencimientos de la semana
            </p>
          </div>
          <Link
            href={sacarTurnoHref}
            className={`${primaryBtnClass} !px-3 !py-1.5 text-xs`}
          >
            Sacar turno
          </Link>
        </div>

        {perfil.proximaCita ? (
          <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-lg border border-stone-100 bg-aguara-cream/40 px-2.5 py-2 text-xs">
            <div className="min-w-0">
              <p className="font-medium text-aguara-ink">
                <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-wide text-aguara-orange">
                  Turno
                </span>
                {formatDateTime(perfil.proximaCita.inicio)}
              </p>
              <p className="truncate text-stone-600">
                {perfil.proximaCita.clinicas?.nombre || "Clínica"}
                {perfil.proximaCita.clinicas?.ciudad
                  ? ` · ${perfil.proximaCita.clinicas.ciudad}`
                  : ""}
                {perfil.proximaCita.motivo
                  ? ` · ${perfil.proximaCita.motivo}`
                  : ""}
              </p>
            </div>
            <p className="shrink-0 text-stone-500">
              {etiquetaEstado(perfil.proximaCita.estado)}
            </p>
          </div>
        ) : null}

        {!perfil.proximaCita && recordatoriosSinCita.length === 0 ? (
          <p className="mt-2.5 text-xs text-stone-500">
            No hay turnos ni recordatorios cargados por ahora.
          </p>
        ) : recordatoriosSinCita.length > 0 ? (
          <ul className="mt-2 divide-y divide-stone-100">
            {recordatoriosSinCita.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-aguara-ink">
                    <span className="mr-1.5 text-[10px] font-semibold uppercase tracking-wide text-aguara-orange">
                      {item.tipo}
                    </span>
                    {item.title}
                  </p>
                  {item.detail ? (
                    <p className="truncate text-stone-500">{item.detail}</p>
                  ) : null}
                </div>
                <div className="shrink-0 text-right leading-tight">
                  {item.diasLabel ? (
                    <p className="font-medium text-aguara-ink">{item.diasLabel}</p>
                  ) : null}
                  <p className="text-stone-500">
                    {item.dateLabel || (item.date ? formatDate(item.date) : "—")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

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
                onClick={() => {
                  setFichaTab(item.id);
                  if (
                    item.id === "consultas" &&
                    !loadingConsultas &&
                    !consultas.length &&
                    (perfil?.pacienteIds || []).length
                  ) {
                    void cargarConsultasPerfil(perfil);
                  }
                }}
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
              <div className="border-t border-stone-300 pt-5">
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
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-aguara-ink">
                  Historial de consultas
                </h3>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-[#FFF1E8] hover:text-[#F26419] disabled:opacity-50"
                  disabled={loadingConsultas || !consultas.length}
                  title="Descargar historial clínico en PDF"
                  onClick={() => {
                    setConsultasError("");
                    setShowPdfHistorialModal(true);
                  }}
                >
                  <IconDownload className="h-3.5 w-3.5" />
                  Descargar historial PDF
                </button>
              </div>
              <p className="mb-3 text-xs text-stone-500">
                Consultas cargadas por tus clínicas. También las ves en la sección Historial.
              </p>
              {consultasError ? (
                <p className="mb-3 text-sm text-red-700" role="alert">
                  {consultasError}{" "}
                  <button
                    type="button"
                    className="font-medium underline"
                    onClick={() => void cargarConsultasPerfil(perfil)}
                  >
                    Reintentar
                  </button>
                </p>
              ) : null}
              {loadingConsultas && !consultas.length ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Cargando consultas…
                </p>
              ) : (
                <ConsultaHistorialTable
                  consultas={consultas}
                  archivos={perfil.archivos || []}
                  emptyText={
                    (perfil.pacienteIds || []).length
                      ? "Sin consultas registradas."
                      : "Todavía no hay vínculo con una clínica para esta mascota."
                  }
                  hideMascota
                  onOpen={setConsultaAbierta}
                  onDownload={(c) => {
                    const nombre =
                      perfil?.nombre ||
                      c.mascota_nombre ||
                      c.clinica_pacientes?.nombre ||
                      "mascota";
                    const slug = String(nombre)
                      .trim()
                      .toLowerCase()
                      .replace(/\s+/g, "-")
                      .replace(/[^a-z0-9áéíóúñ_-]/gi, "")
                      .slice(0, 40);
                    downloadTextFile(
                      `consulta-${slug || "mascota"}-${String(c.fecha || "").slice(0, 10)}.txt`,
                      buildConsultaText({
                        ...c,
                        clinica_pacientes: {
                          ...(c.clinica_pacientes || {}),
                          nombre,
                        },
                      }),
                    );
                  }}
                />
              )}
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

          {fichaTab === "escaneos" ? (
            <EscaneosMascotaSection
              embedded
              mascotaId={perfil.chapitaId || chapitaId}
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

      <DescargarHistorialHcModal
        open={showPdfHistorialModal}
        onClose={() => setShowPdfHistorialModal(false)}
        consultas={consultas}
        mascotaNombre={perfil?.nombre || "Mascota"}
        tutorNombre={tutor?.nombre_completo || tutor?.nombre || ""}
        onError={(msg) => setConsultasError(msg)}
      />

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
          onClick={() => !savingClinicaRef && setShowClinicaRefModal(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="tutor-clinica-ref-title" className="text-lg font-semibold text-stone-900">
              Clínica de cabecera
            </h2>
            <p className="text-sm text-stone-500">
              Elegí una clínica de Aguará o agregá una de referencia si no está en la lista.
            </p>
            <label className="block text-sm">
              <span className="mb-1 block text-stone-600">Clínica</span>
              <select
                autoFocus
                value={draftCabeceraSelect}
                onChange={(e) => handleDraftCabeceraSelectChange(e.target.value)}
                className={fieldClass}
              >
                <option value="">Sin clínica de cabecera</option>
                {clinicas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                    {c.ciudad ? ` · ${c.ciudad}` : ""}
                  </option>
                ))}
                <option value={CLINICA_AGREGAR_VALUE}>Agregar clínica (no está en Aguará)</option>
              </select>
            </label>
            {clinicas.length === 0 ? (
              <p className="text-sm text-amber-800">
                No hay clínicas de Aguará disponibles por ahora. Podés agregar una de
                referencia.
              </p>
            ) : null}
            {draftCabeceraSelect === CLINICA_AGREGAR_VALUE ? (
              <>
                <p className="text-sm text-stone-500">
                  Aunque no esté en Aguará, queda como referencia de la mascota.
                </p>
                <label className="block text-sm">
                  <span className="mb-1 block text-stone-600">Nombre</span>
                  <input
                    type="text"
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
              </>
            ) : null}
            {clinicaRefMsg ? (
              <p
                className={`text-sm ${
                  /guardada|quitada/i.test(clinicaRefMsg)
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {clinicaRefMsg}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={secondaryBtnClass}
                disabled={savingClinicaRef}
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
                {savingClinicaRef ? "Guardando…" : "Guardar"}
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
      </div>
      <EsquemaVacunasView
        compact
        especie={perfil.especie}
        vacunas={perfil.vacunas || []}
        mascota={perfil}
        tutor={tutor}
        pacientesVinculados={perfil.pacientesVinculados || []}
        pacienteId={perfil.pacienteIds?.[0] || perfil.pacientesVinculados?.[0]?.id || null}
        fechaNacimiento={perfil.fecha_nacimiento || null}
        formatDate={formatDate}
        fieldClass={fieldClass}
        primaryBtnClass={primaryBtnClass}
        secondaryBtnClass={secondaryBtnClass}
        busy={busy}
        canUpdateVacuna={() => false}
        recordatorioSync={{
          origen: "tutor",
          tutorId: tutor?.id || null,
          mascotaId: chapitaId || null,
          pacienteId: perfil.pacienteIds?.[0] || null,
        }}
        onRegistrar={async ({ nombre, fecha, proxima_fecha, notas }) => {
          if (!tutor?.id) throw new Error("Sesión de tutor no disponible.");
          setBusy(true);
          try {
            await crearVacunaTutor(tutor.id, {
              mascota_id: chapitaId,
              paciente_id: perfil.pacienteIds?.[0] || null,
              nombre,
              fecha,
              proxima_fecha,
              notas: notas || null,
            });
            await onChanged();
          } finally {
            setBusy(false);
          }
        }}
      />
      {(() => {
        const antirrabicas = (perfil.vacunas || []).filter((v) =>
          esVacunaAntirrabica(v.nombre),
        );
        const ultimaAntirrabica = antirrabicas.reduce((best, v) => {
          if (!best) return v;
          return new Date(v.fecha || 0) > new Date(best.fecha || 0) ? v : best;
        }, null);
        const actorTutor =
          String(tutor?.nombre_completo || tutor?.nombre || "").trim() || "Tutor";
        return (
          <AntirrabicaComprobanteSection
            imagenUrl={ultimaAntirrabica?.imagen_url || null}
            busy={busy}
            disabled={!ultimaAntirrabica}
            disabledHint={
              !ultimaAntirrabica
                ? "Registrá primero la fecha de la antirrábica."
                : ""
            }
            modificadoEn={ultimaAntirrabica?.imagen_modificado_en || null}
            modificadoPor={ultimaAntirrabica?.imagen_modificado_por || null}
            onSaveUrls={async (imagen_url) => {
              if (!ultimaAntirrabica) {
                throw new Error("Registrá primero la fecha de la antirrábica.");
              }
              setBusy(true);
              try {
                if (ultimaAntirrabica.origen === "clinica") {
                  await actualizarVacuna(ultimaAntirrabica.id, {
                    nombre: ultimaAntirrabica.nombre,
                    fecha: ultimaAntirrabica.fecha,
                    proxima_fecha: ultimaAntirrabica.proxima_fecha,
                    lote: ultimaAntirrabica.lote || null,
                    notas: ultimaAntirrabica.notas || null,
                    veterinario_id: ultimaAntirrabica.veterinario_id || null,
                    imagen_url,
                    imagen_modificado_por: actorTutor,
                  });
                } else {
                  if (!tutor?.id) {
                    throw new Error("Sesión de tutor no disponible.");
                  }
                  await actualizarVacunaTutor(tutor.id, ultimaAntirrabica.id, {
                    nombre: ultimaAntirrabica.nombre,
                    fecha: ultimaAntirrabica.fecha,
                    proxima_fecha: ultimaAntirrabica.proxima_fecha,
                    imagen_url,
                    imagen_modificado_por: actorTutor,
                  });
                }
                await onChanged();
              } finally {
                setBusy(false);
              }
            }}
          />
        );
      })()}
      {(() => {
        const destino = perfil.pacienteArchivo;
        const puedeCarnet = Boolean(destino?.clinica_id && destino?.paciente_id);
        const carnets = (perfil.archivos || []).filter(
          (a) => a.tipo === TIPO_CARNET_VACUNACION,
        );
        const actorTutor =
          String(tutor?.nombre_completo || tutor?.nombre || "").trim() || "Tutor";
        return (
          <CarnetVacunacionSection
            items={carnets}
            busy={busy}
            disabled={!puedeCarnet}
            disabledHint={
              puedeCarnet
                ? ""
                : "Cuando la mascota esté en una clínica Aguará, podés cargar el carnet acá."
            }
            onUpload={
              puedeCarnet
                ? async (files) => {
                    setBusy(true);
                    try {
                      await crearArchivosDesdeFiles(destino.clinica_id, {
                        paciente_id: destino.paciente_id,
                        tipo: TIPO_CARNET_VACUNACION,
                        files,
                        creado_por: actorTutor,
                      });
                      await onChanged();
                    } finally {
                      setBusy(false);
                    }
                  }
                : undefined
            }
            onDelete={
              puedeCarnet
                ? async (item) => {
                    setBusy(true);
                    try {
                      await eliminarArchivo(item.id);
                      await onChanged();
                    } finally {
                      setBusy(false);
                    }
                  }
                : undefined
            }
          />
        );
      })()}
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
  const [vigenciaDias, setVigenciaDias] = useState(DESPARASITACION_VIGENCIA_DIAS);
  const pacienteId = perfil.pacienteIds?.[0] || null;

  useEffect(() => {
    let cancelled = false;
    void leerVigenciaDesparasitacion({
      mascotaId: chapitaId,
      pacienteId,
    })
      .then((dias) => {
        if (!cancelled) setVigenciaDias(dias);
      })
      .catch(() => {
        if (!cancelled) setVigenciaDias(DESPARASITACION_VIGENCIA_DIAS);
      });
    return () => {
      cancelled = true;
    };
  }, [chapitaId, pacienteId]);

  return (
    <section className={embedded ? "space-y-3" : `${cardClass} space-y-3`}>
      {embedded ? (
        <h3 className="text-base font-semibold text-aguara-ink">Desparasitaciones</h3>
      ) : (
        <h2 className="text-lg font-semibold text-aguara-ink">Desparasitaciones</h2>
      )}
      <DesparasitacionesCatalogoList
        desparasitaciones={perfil.desparasitaciones || []}
        formatDate={formatDate}
        fieldClass={fieldClass}
        primaryBtnClass={primaryBtnClass}
        secondaryBtnClass={secondaryBtnClass}
        busy={busy}
        vigenciaDias={vigenciaDias}
        canUpdateDesparasitacion={(d) => d.origen === "tutor" && Boolean(tutor?.id)}
        onGuardarVigencia={async (dias) => {
          const saved = await guardarVigenciaDesparasitacion({
            mascotaId: chapitaId,
            pacienteId,
            dias,
          });
          setVigenciaDias(saved);
        }}
        onRegistrar={async ({ producto, tipo, fecha, proxima_fecha }) => {
          if (!tutor?.id) throw new Error("Sesión de tutor no disponible.");
          setBusy(true);
          try {
            const row = await crearDesparasitacionTutor(tutor.id, {
              mascota_id: chapitaId,
              paciente_id: pacienteId,
              producto,
              tipo: tipo || null,
              fecha,
              proxima_fecha,
            });
            await sincronizarRecordatorioDesparasitacion({
              origen: "tutor",
              tutorId: tutor.id,
              mascotaId: chapitaId,
              pacienteId,
              desparasitacion: row || { producto, tipo },
              proximaFecha: proxima_fecha,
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
            const updated = await actualizarDesparasitacionTutor(tutor.id, row.id, {
              producto: row.producto,
              tipo: row.tipo || null,
              fecha,
              proxima_fecha,
            });
            await sincronizarRecordatorioDesparasitacion({
              origen: "tutor",
              tutorId: tutor.id,
              mascotaId: chapitaId,
              pacienteId,
              desparasitacion: updated || row,
              proximaFecha: proxima_fecha,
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

function emptyTratamientoForm() {
  return {
    titulo: "",
    detalle: "",
    fecha_inicio: new Date().toISOString().slice(0, 10),
    fecha_fin: "",
    de_por_vida: false,
    horarios: [""],
  };
}

function formatFechaCortaTratamiento(value) {
  if (!value) return "—";
  const raw = String(value).slice(0, 10);
  const d = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(d.getTime())) return formatDate(raw);
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
}

const tratamientoCardClass =
  "rounded-lg border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm";
const tratamientoActionBtnClass =
  "inline-flex size-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-[#F26419]";
const tratamientoActionDangerBtnClass =
  "inline-flex size-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600";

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
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyTratamientoForm);

  const isEdit = Boolean(editing?.id);
  const modalOpen = Boolean(showAdd || isEdit);
  const tratamientos = perfil.tratamientos || [];
  const mascotaNombre = perfil.nombre || "Mascota";

  function resetForm() {
    setForm(emptyTratamientoForm());
  }

  function closeModal() {
    setShowAdd(false);
    setEditing(null);
    resetForm();
  }

  function openCreate() {
    setEditing(null);
    resetForm();
    setShowAdd(true);
    setError("");
    setMessage("");
  }

  function openEdit(t) {
    setShowAdd(false);
    setEditing(t);
    setForm({
      titulo: t.titulo || "",
      detalle: t.detalle || "",
      fecha_inicio: t.fecha_inicio
        ? String(t.fecha_inicio).slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      fecha_fin: t.fecha_fin ? String(t.fecha_fin).slice(0, 10) : "",
      de_por_vida: Boolean(t.de_por_vida),
      horarios:
        Array.isArray(t.horarios) && t.horarios.length ? t.horarios : [""],
    });
    setError("");
    setMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!tutor?.id) return;
    const titulo = form.titulo.trim();
    if (!(await confirmGuardar(`el tratamiento “${titulo}”`))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = {
        mascota_id: chapitaId,
        paciente_id: perfil.pacienteIds?.[0] || null,
        titulo,
        detalle: form.detalle,
        fecha_inicio: form.fecha_inicio,
        fecha_fin: form.fecha_fin,
        de_por_vida: form.de_por_vida,
        horarios: normalizeHorarios(form.horarios),
      };
      if (isEdit) {
        await actualizarTratamientoTutor(tutor.id, editing.id, payload);
        setMessage("Tratamiento actualizado.");
      } else {
        await crearTratamientoTutor(tutor.id, payload);
        setMessage("Tratamiento agregado.");
      }
      closeModal();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el tratamiento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={embedded ? "space-y-2" : `${cardClass} space-y-2`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <IconMedicacionRec className="h-3.5 w-3.5 text-[#F26419]" />
            Tratamientos activos
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Medicamentos y tratamientos en curso.
          </p>
        </div>
      </div>

      {!tratamientos.length ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center">
          <span className="mb-2 inline-flex size-10 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
            <IconMedicacionRec className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-slate-800">Sin tratamientos activos</p>
          <p className="mt-0.5 max-w-md text-xs text-slate-500">
            Cuando agregues un tratamiento, aparecerá acá.
          </p>
          <button
            type="button"
            className={`${primaryBtnClass} mt-3`}
            onClick={openCreate}
          >
            <IconPlus className="h-4 w-4" />
            Agregar tratamiento
          </button>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {tratamientos.map((t) => {
            const meta = [
              t.de_por_vida
                ? "De por vida"
                : t.fecha_fin
                  ? `${etiquetaDiasVencimiento(diasHastaFecha(t.fecha_fin))} · ${formatFechaCortaTratamiento(t.fecha_fin)}`
                  : null,
              t.fecha_inicio
                ? `Desde ${formatFechaCortaTratamiento(t.fecha_inicio)}`
                : null,
              formatHorariosLabel(t.horarios)
                ? `Horarios: ${formatHorariosLabel(t.horarios)}`
                : null,
              t.detalle || null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <li
                key={`${t.origen || "clinica"}-${t.id}`}
                className={tratamientoCardClass}
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                    <IconMedicacionRec className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {mascotaNombre} · {t.titulo}
                      </p>
                      <span className="inline-flex rounded-full bg-violet-50 px-1.5 py-px text-[10px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-600/15">
                        {t.origen === "tutor"
                          ? "Tutor"
                          : t.clinica_nombre || "Clínica"}
                      </span>
                    </div>
                    {meta ? (
                      <p className="truncate text-xs text-slate-500">{meta}</p>
                    ) : null}
                  </div>
                  {t.origen === "tutor" && tutor?.id ? (
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        className={tratamientoActionBtnClass}
                        aria-label="Editar tratamiento"
                        title="Editar"
                        onClick={() => openEdit(t)}
                      >
                        <IconEdit className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={tratamientoActionDangerBtnClass}
                        aria-label="Finalizar tratamiento"
                        title="Finalizar"
                        onClick={async () => {
                          if (!(await confirmEliminar(`el tratamiento “${t.titulo}”`))) {
                            return;
                          }
                          try {
                            await eliminarTratamientoTutor(tutor.id, t.id);
                            if (editing?.id === t.id) closeModal();
                            await onChanged();
                          } catch (err) {
                            setError(
                              err instanceof Error
                                ? err.message
                                : "No se pudo eliminar.",
                            );
                          }
                        }}
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {tratamientos.length > 0 ? (
        <button
          type="button"
          className={`${primaryBtnClass} w-full sm:w-auto`}
          onClick={openCreate}
        >
          <IconPlus className="h-4 w-4" />
          Agregar tratamiento
        </button>
      ) : null}

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <PanelModal
        open={modalOpen}
        onClose={closeModal}
        title={isEdit ? "Editar tratamiento" : "Agregar tratamiento"}
        size="md"
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={closeModal}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="perf-tx-form"
              disabled={saving}
              className={primaryBtnClass}
            >
              {saving ? "…" : isEdit ? "Guardar cambios" : "Agregar tratamiento"}
            </button>
          </>
        }
      >
        <form id="perf-tx-form" onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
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
          <Field label="Fecha de inicio" id="perf-tx-ini">
            <input
              id="perf-tx-ini"
              type="date"
              required
              className={fieldClass}
              value={form.fecha_inicio}
              onChange={(e) => setForm((f) => ({ ...f, fecha_inicio: e.target.value }))}
            />
          </Field>
          {!form.de_por_vida ? (
            <Field label="Fecha de fin" id="perf-tx-fin">
              <input
                id="perf-tx-fin"
                type="date"
                className={fieldClass}
                value={form.fecha_fin}
                onChange={(e) => setForm((f) => ({ ...f, fecha_fin: e.target.value }))}
              />
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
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
              showFechaFin={false}
            />
          </div>
        </form>
      </PanelModal>
    </section>
  );
}

function IconIdBadge({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden>
      <path d="M3.5 4.5A2.5 2.5 0 0 1 6 2h8a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 14 18H6a2.5 2.5 0 0 1-2.5-2.5v-11ZM10 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-3.5 7.25c0-1.1 1.57-1.75 3.5-1.75s3.5.65 3.5 1.75V14h-7v-.75Z" />
    </svg>
  );
}

function IconCamera({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className={className}
      aria-hidden
    >
      <path
        d="M4.5 8.5A2.5 2.5 0 0 1 7 6h1.2l1.1-1.6A1.5 1.5 0 0 1 10.5 4h3a1.5 1.5 0 0 1 1.2.6L15.8 6H17a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 17 19H7a2.5 2.5 0 0 1-2.5-2.5v-8Z"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12.5" r="3.2" />
    </svg>
  );
}

