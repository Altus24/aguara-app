"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import CitaForm from "@/components/clinica/CitaForm";
import { FichaCliente } from "@/components/clinica/ClientesSection";
import ClienteSearchField from "@/components/clinica/ClienteSearchField";
import { ConsultaForm, DetalleConsulta, detalleEliminarHistoria } from "@/components/clinica/HistoriasSection";
import useHcJpegExport from "@/components/clinica/useHcJpegExport";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import DescargarHistorialHcModal from "@/components/hc/DescargarHistorialHcModal";
import {
  cardClass,
  Field,
  fieldClass,
  formatDate,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import {
  IconCalendar,
  IconCheck,
  IconDownload,
  IconEdit,
  IconEye,
  IconFilePlus,
  IconPaw,
  IconPhone,
  IconPlus,
  IconTrash,
  IconUser,
  IconX,
} from "@/components/panel/icons";
import {
  PanelAvatar,
  PanelBadge,
  PanelCard,
  PanelEmpty,
  PanelModal,
  PanelPageHeader,
  PanelSearch,
  panelField,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import ClinicReadOnlyBanner from "@/components/clinica/ClinicReadOnlyBanner";
import { ConsultaHistorialTable } from "@/components/hc/ConsultaHistorialTable";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import { formatIdentificadorPublico } from "@/lib/chapitas/chapitaId";
import MascotaRegistroFields, {
  ESPECIE_AVE,
  ESPECIES_MASCOTA,
  SEXOS_MASCOTA,
  TemperamentoCheckboxes,
  composeEspecie,
  emptyPetFormConCabecera,
  esEspecieAve,
  especieSelectValue,
  serializeTemperamentos,
  validateMascotaRegistroForm,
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
import { IconArrowLeft } from "@/components/shared/BackButton";
import ReadField from "@/components/shared/ReadField";
import {
  IconAlergias,
  IconCastrado,
  IconChip,
  IconColor,
  IconEdad,
  IconEnfermedad,
  IconEspecie,
  IconNotas,
  IconPencil,
  IconPeso,
  IconQr,
  IconRaza,
  IconSexo,
  IconSistema,
  IconTemperamento,
  IconTutor,
  IconWhatsApp,
} from "@/components/shared/petProfileIcons";
import {
  actualizarFotoPacienteClinica,
  actualizarNotasInternasPaciente,
  actualizarPaciente,
  actualizarVacuna,
  actualizarDesparasitacion,
  crearArchivosDesdeFiles,
  crearCliente,
  crearDesparasitacion,
  crearPaciente,
  crearRecordatorio,
  crearVacuna,
  eliminarArchivo,
  eliminarConsulta,
  eliminarPaciente,
  eliminarVacuna,
  listarArchivosPacienteCompletas,
  listarClientes,
  listarConsultasPacienteCompletas,
  listarDesparasitacionesPacienteCompletas,
  listarPacientes,
  listarPacientesPaginado,
  listarRecordatoriosPaciente,
  listarTratamientosPaciente,
  listarVacunasPacienteCompletas,
  listarVeterinarios,
  marcarPacienteFallecido,
  obtenerPaciente,
  resolverAlcanceHcPaciente,
} from "@/lib/chapitas/clinicaOps";
import { listarServiciosActivos } from "@/lib/chapitas/clinicas";
import RazaCombobox from "@/components/mascotas/RazaCombobox";
import { crearTratamiento } from "@/lib/chapitas/mascotaPerfil";
import { verificarTutorAntesDeCrear } from "@/lib/chapitas/verificarTutorAlta";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { loadCached } from "@/lib/chapitas/clinicaCatalogCache";
import {
  actualizarVacunaTutor,
  eliminarVacunaTutor,
} from "@/lib/chapitas/tutorPortal";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { cropFotoPerfil } from "@/lib/cropFotoPerfil";
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from "@/lib/chapitas/mascotasTutor";

const PHOTO_TYPES = MASCOTA_PHOTO_TYPES;
const FICHA_NUEVO = "__nuevo__";
const NOTA_INTERNA_RE = /^(\d{1,2}\/\d{1,2}\/\d{2,4})\s+[—–-]\s+([\s\S]*)$/;

function parseNotasInternas(texto) {
  const raw = String(texto || "").trim();
  if (!raw) return [];
  return raw
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk, index) => {
      const match = chunk.match(NOTA_INTERNA_RE);
      if (match) {
        return { id: index, fecha: match[1], texto: match[2].trim() };
      }
      return { id: index, fecha: null, texto: chunk };
    });
}

function serializeNotasInternas(entries) {
  return (entries || [])
    .map((entry) => {
      const texto = String(entry?.texto || "").trim();
      if (!texto) return null;
      return entry.fecha ? `${entry.fecha} — ${texto}` : texto;
    })
    .filter(Boolean)
    .join("\n\n");
}

function stripNombreArchivoExt(nombre) {
  return String(nombre || "")
    .replace(/\.(jpe?g|png|webp|pdf)$/i, "")
    .trim();
}

function etiquetaNombreArchivo(archivo, mascotaNombre = "") {
  const tipo = String(archivo?.tipo || "").toLowerCase();
  const base = stripNombreArchivoExt(archivo?.nombre);
  if (tipo === "pedido_estudio" || tipo === "estudio") {
    if (/^pedido de estudio/i.test(base)) return base;
    const quien = String(mascotaNombre || "").trim() || "la mascota";
    return `Pedido de estudio de ${quien}`;
  }
  if (tipo === "receta") {
    if (/^receta de /i.test(base)) return base;
    const quien = String(mascotaNombre || "").trim() || "la mascota";
    return `Receta de ${quien}`;
  }
  return base || "Archivo";
}

function castradoToForm(value) {
  if (value === true || value === "si") return "si";
  if (value === false || value === "no") return "no";
  if (value === "ns" || value == null) return "ns";
  return "";
}

function castradoLabel(value) {
  if (value === true || value === "si") return "Sí";
  if (value === false || value === "no") return "No";
  if (value === "ns" || value == null) return "No sé";
  return "—";
}

function formatEdadDetalle(fechaNacimiento) {
  if (!fechaNacimiento) return null;
  const nac = new Date(fechaNacimiento);
  if (Number.isNaN(nac.getTime())) return null;
  const hoy = new Date();
  let meses =
    (hoy.getFullYear() - nac.getFullYear()) * 12 + (hoy.getMonth() - nac.getMonth());
  if (hoy.getDate() < nac.getDate()) meses -= 1;
  if (meses < 0) meses = 0;
  const años = Math.floor(meses / 12);
  const mesesRest = meses % 12;
  const parts = [];
  if (años > 0) parts.push(`${años}a`);
  if (mesesRest > 0) parts.push(`${mesesRest}m`);
  if (parts.length === 0) parts.push("<1m");
  return parts.join(" ");
}

function whatsappHrefFromPhone(telefono) {
  if (!telefono) return null;
  const digits = String(telefono).replace(/\D/g, "");
  if (!digits) return null;
  let normalized = digits;
  if (digits.startsWith("54")) normalized = digits;
  else if (digits.startsWith("0")) normalized = `54${digits.slice(1)}`;
  else if (digits.length <= 10) normalized = `549${digits}`;
  return `https://wa.me/${normalized}`;
}

const outlineOrangeBtnClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-aguara-orange bg-white px-4 text-sm font-medium text-aguara-orange hover:bg-[#fff4eb] disabled:opacity-60";

function formFromPaciente(p) {
  return {
    nombre: p?.nombre || "",
    especie: especieSelectValue(p?.especie || "Canino"),
    especie_detalle: especieDetalleFromValue(p?.especie),
    raza: p?.raza || "",
    sexo: p?.sexo || "",
    castrado: castradoToForm(p?.castrado),
    temperamento: p?.temperamento || "",
    fecha_nacimiento: p?.fecha_nacimiento || "",
    peso: p?.peso ?? "",
    color: p?.color || "",
    chip: p?.chip || "",
    enfermedad: p?.enfermedad || "",
    alergias: p?.alergias || "",
    notas: p?.notas || "",
    chapita_codigo: formatIdentificadorPublico(p?.chapita_codigo) || "",
    fallecido: Boolean(p?.fallecido),
  };
}

const actionIconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

const PAGE_SIZES = [6, 10, 20];
const DEFAULT_PAGE_SIZE = 6;
const SEARCH_DEBOUNCE_MS = 320;

function edadAproximada(fechaNacimiento) {
  if (!fechaNacimiento) return "—";
  const nac = new Date(fechaNacimiento);
  if (Number.isNaN(nac.getTime())) return "—";
  const hoy = new Date();
  let meses =
    (hoy.getFullYear() - nac.getFullYear()) * 12 + (hoy.getMonth() - nac.getMonth());
  if (hoy.getDate() < nac.getDate()) meses -= 1;
  if (meses < 0) return "—";
  const años = Math.floor(meses / 12);
  const mesesRest = meses % 12;
  if (años <= 0) return mesesRest <= 0 ? "<1m" : `${mesesRest}m`;
  if (mesesRest === 0) return `${años}a`;
  return `${años}a ${mesesRest}m`;
}

function clienteIdDePaciente(p) {
  return p?.cliente_id || p?.clinica_clientes?.id || null;
}

export default function PacientesSection({
  clinicaId,
  clinicaNombre,
  onOpenPaciente,
  clienteFiltroId = null,
  clienteFiltroNombre = "",
  onClearClienteFiltro,
  initialPacienteId = null,
  onInitialPacienteConsumed,
  readOnly = false,
  isActive = true,
  listResetTick = 0,
}) {
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [pacientes, setPacientes] = useState([]);
  const [total, setTotal] = useState(0);
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [especieFiltro, setEspecieFiltro] = useState("todas");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [modalNueva, setModalNueva] = useState(false);
  const [pacienteFocusId, setPacienteFocusId] = useState(null);
  const [pacienteInitialEditing, setPacienteInitialEditing] = useState(false);
  const [clienteFocusId, setClienteFocusId] = useState(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setBusquedaDebounced(busqueda.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [busqueda]);

  async function fetchPage({ offset = 0, append = false, silent = false } = {}) {
    const seq = ++requestSeq.current;
    if (append) setLoadingMore(true);
    else if (!silent) setLoading(true);
    setError("");
    try {
      const result = await listarPacientesPaginado(clinicaId, {
        q: busquedaDebounced,
        especie: especieFiltro,
        clienteId: clienteFiltroId || null,
        limit: pageSize,
        offset,
        reconciliar: offset === 0 && !append,
      });
      if (seq !== requestSeq.current) return;
      setTotal(result.total || 0);
      setPacientes((prev) => {
        if (!append) return result.rows ?? [];
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const row of result.rows || []) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          merged.push(row);
        }
        return merged;
      });
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar las mascotas.");
      if (!append) {
        setPacientes([]);
        setTotal(0);
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  async function reloadPacientes({ silent = false } = {}) {
    await fetchPage({ offset: 0, append: false, silent });
  }

  async function openModalNueva() {
    setModalNueva(true);
    if ((clientes || []).length) return;
    try {
      setClientes(
        (await loadCached(clinicaId, "clientes", () => listarClientes(clinicaId))) ?? [],
      );
    } catch {
      /* el formulario muestra vacío y permite alta de tutor nuevo */
    }
  }

  useEffect(() => {
    if (!initialPacienteId) return;
    setClienteFocusId(null);
    setPacienteInitialEditing(false);
    setPacienteFocusId(String(initialPacienteId));
    onInitialPacienteConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPacienteId]);

  useEffect(() => {
    void fetchPage({ offset: 0, append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, busquedaDebounced, especieFiltro, pageSize, clienteFiltroId]);

  const especies = useMemo(() => ESPECIES_MASCOTA, []);

  const mostrando = pacientes.length;
  const hayMas = mostrando < total;

  function verPaciente(id, { editing = false } = {}) {
    if (typeof onOpenPaciente === "function") {
      onOpenPaciente(id, { editing });
      return;
    }
    setPacienteInitialEditing(Boolean(editing));
    setPacienteFocusId(id);
  }

  function verTutor(clienteId) {
    if (!clienteId) return;
    setClienteFocusId(clienteId);
  }

  async function onEliminarMascota(p) {
    if (readOnly || !p?.id) return;
    const nombre = p.nombre || "esta mascota";
    if (!(await confirmEliminar(`la mascota “${nombre}” de esta clínica`))) return;
    setError("");
    try {
      await eliminarPaciente(p.id);
      if (String(pacienteFocusId) === String(p.id)) {
        setPacienteFocusId(null);
        setPacienteInitialEditing(false);
      }
      await reloadPacientes({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la mascota.");
    }
  }

  function resetToList() {
    if (pacienteFocusId) {
      setPacienteFocusId(null);
      setPacienteInitialEditing(false);
      void reloadPacientes({ silent: true });
      return true;
    }
    if (clienteFocusId) {
      setClienteFocusId(null);
      void reloadPacientes({ silent: true });
      return true;
    }
    if (clienteFiltroId) {
      onClearClienteFiltro?.();
      return true;
    }
    return false;
  }

  usePanelNestedView(
    isActive && Boolean(pacienteFocusId || clienteFocusId || clienteFiltroId),
    resetToList,
    { chromeBack: false },
  );

  // Re-click en “Mascotas” del menú: volver al listado aunque falle el registro anidado.
  useEffect(() => {
    if (!listResetTick) return;
    resetToList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listResetTick]);

  if (pacienteFocusId) {
    return (
      <FichaPaciente
        clinicaId={clinicaId}
        pacienteId={pacienteFocusId}
        initialEditing={pacienteInitialEditing}
        panelActive={isActive}
        readOnly={readOnly}
        onBack={() => {
          setPacienteFocusId(null);
          setPacienteInitialEditing(false);
          void reloadPacientes({ silent: true });
        }}
      />
    );
  }

  if (clienteFocusId) {
    return (
      <FichaCliente
        clinicaId={clinicaId}
        clinicaNombre={clinicaNombre}
        clienteId={clienteFocusId}
        readOnly={readOnly}
        onBack={() => {
          setClienteFocusId(null);
          void reloadPacientes({ silent: true });
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ClinicReadOnlyBanner show={readOnly} />
      <PanelPageHeader
        title="Gestión de Mascotas"
        subtitle="Administra el registro de todas las mascotas."
        action={
          readOnly ? null : (
            <button type="button" className={panelPrimaryBtn} onClick={() => void openModalNueva()}>
              <IconPlus />
              Nueva Mascota
            </button>
          )
        }
      />

      {clienteFiltroId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f37021]/30 bg-[#fff4eb] px-4 py-3 text-sm">
          <p className="text-slate-800">
            Mostrando mascotas de{" "}
            <strong className="font-semibold">{clienteFiltroNombre || "cliente"}</strong>
          </p>
          {typeof onClearClienteFiltro === "function" ? (
            <button
              type="button"
              className="font-medium text-[#f37021] hover:underline"
              onClick={onClearClienteFiltro}
            >
              Ver todas
            </button>
          ) : null}
        </div>
      ) : null}

      <PanelCard>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full max-w-md">
            <PanelSearch
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por nombre, N° sistema (AG-…), chapita o tutor…"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="v3-filtro-especie" className="shrink-0 text-sm text-slate-500">
                Especie
              </label>
              <select
                id="v3-filtro-especie"
                className={`${panelField} max-w-[12rem]`}
                value={especieFiltro}
                onChange={(e) => setEspecieFiltro(e.target.value)}
              >
                <option value="todas">Todas las especies</option>
                {especies.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="v3-page-size-mascotas" className="shrink-0 text-sm text-slate-500">
                Por página
              </label>
              <select
                id="v3-page-size-mascotas"
                className={`${panelField} w-[4.5rem]`}
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value) || DEFAULT_PAGE_SIZE)}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando mascotas…</p>
        ) : error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : pacientes.length === 0 ? (
          <PanelEmpty
            message={
              total === 0 && !busquedaDebounced && especieFiltro === "todas" && !clienteFiltroId
                ? "Aún no hay mascotas registradas en esta clínica."
                : "No hay resultados con los filtros actuales."
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto -mx-5 sm:-mx-6">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3 sm:px-6">Mascota</th>
                    <th className="px-3 py-3">Datos</th>
                    <th className="px-3 py-3 text-center">Tutor</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-5 py-3 sm:px-6 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pacientes.map((p) => {
                    const clienteId = clienteIdDePaciente(p);
                    const tutorNombre = p.clinica_clientes?.nombre_completo || "—";
                    const tel = p.clinica_clientes?.telefono || "";
                    const nacHint = p.fecha_nacimiento ? formatDate(p.fecha_nacimiento) : null;
                    const sizeClass = "text-xs text-slate-500";
                    const especie = p.especie?.trim() || "";
                    const raza = p.raza?.trim() || "";
                    const edad = edadAproximada(p.fecha_nacimiento);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 sm:px-6">
                          <div className="flex items-center gap-3">
                            <PanelAvatar name={p.nombre} tone="blue" src={p.foto_url || null} />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900">
                                {p.nombre || "—"}
                              </p>
                              {p.nro_sistema ? (
                                <p className={`font-mono ${sizeClass}`}>{p.nro_sistema}</p>
                              ) : null}
                              {nacHint ? (
                                <p className={sizeClass}>Nac. {nacHint}</p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className={`space-y-0.5 ${sizeClass}`}>
                            <p>{especie || "—"}</p>
                            {raza ? <p>{raza}</p> : null}
                            <p className="tabular-nums">{edad}</p>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center">
                          <div className="inline-flex flex-col items-center">
                            {clienteId && tutorNombre !== "—" ? (
                              <button
                                type="button"
                                className={`${sizeClass} hover:text-[#f37021] hover:underline`}
                                onClick={() => verTutor(clienteId)}
                              >
                                {tutorNombre}
                              </button>
                            ) : (
                              <span className={sizeClass}>{tutorNombre}</span>
                            )}
                            {tel ? <span className={sizeClass}>{tel}</span> : null}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {p.fallecido ? (
                            <PanelBadge tone="yellow">Fallecido/a</PanelBadge>
                          ) : p.sin_permiso ? (
                            <PanelBadge tone="gray">Sin permiso</PanelBadge>
                          ) : (
                            <PanelBadge tone="green">Activa</PanelBadge>
                          )}
                        </td>
                        <td className="px-5 py-3 sm:px-6">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Ver ficha"
                              aria-label={`Ver ${p.nombre || "mascota"}`}
                              onClick={() => verPaciente(p.id, { editing: false })}
                            >
                              <IconEye />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Editar ficha"
                              aria-label={`Editar ${p.nombre || "mascota"}`}
                              onClick={() => verPaciente(p.id, { editing: true })}
                            >
                              <IconEdit />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Ver perfil del tutor"
                              aria-label={`Ver tutor de ${p.nombre || "mascota"}`}
                              disabled={!clienteId}
                              onClick={() => verTutor(clienteId)}
                            >
                              <IconUser />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Eliminar mascota"
                              aria-label={`Eliminar ${p.nombre || "mascota"}`}
                              disabled={readOnly}
                              onClick={() => void onEliminarMascota(p)}
                            >
                              <IconTrash />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                Mostrando{" "}
                <span className="font-medium tabular-nums text-slate-700">{mostrando}</span> de{" "}
                <span className="font-medium tabular-nums text-slate-700">{total}</span> mascota
                {total === 1 ? "" : "s"}
              </p>
              {hayMas ? (
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={loadingMore}
                  onClick={() => void fetchPage({ offset: pacientes.length, append: true })}
                >
                  {loadingMore ? "Cargando…" : "Ver más mascotas"}
                </button>
              ) : null}
            </div>
          </>
        )}
      </PanelCard>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <IconPaw className="h-3.5 w-3.5 text-[#f37021]" />
        {loading
          ? "Cargando…"
          : `Mostrando ${mostrando} de ${total} mascota${total === 1 ? "" : "s"}`}
      </p>

      <PanelModal
        open={modalNueva}
        size="xl"
        title="Registrar nueva mascota"
        onClose={() => setModalNueva(false)}
        footer={
          <button type="button" className={panelSecondaryBtn} onClick={() => setModalNueva(false)}>
            Cancelar
          </button>
        }
      >
        <NuevoPacienteForm
          clinicaId={clinicaId}
          clientes={clientes}
          submitLabel="Guardar mascota"
          onClientCreated={async (cliente) => {
            if (cliente?.id) {
              setClientes((prev) => {
                if ((prev || []).some((c) => String(c.id) === String(cliente.id))) return prev;
                return [...(prev || []), cliente].sort((a, b) =>
                  String(a.nombre_completo || "").localeCompare(
                    String(b.nombre_completo || ""),
                    "es",
                  ),
                );
              });
            } else {
              setClientes((await listarClientes(clinicaId)) ?? []);
            }
          }}
          onCreated={async () => {
            setModalNueva(false);
            await reloadPacientes({ silent: true });
          }}
        />
      </PanelModal>
    </div>
  );
}
export function NuevoPacienteForm({
  clinicaId,
  clientes,
  onCreated,
  onClientCreated,
  submitLabel = "Guardar paciente",
}) {
  const [form, setForm] = useState(() => ({
    cliente_id: "",
    chapita_codigo: "",
    nuevo_cliente_nombre: "",
    nuevo_cliente_email: "",
    nuevo_cliente_telefono: "",
    nuevo_cliente_telefono_secundario: "",
    nuevo_cliente_direccion: "",
    nuevo_cliente_dni: "",
    ...emptyPetFormConCabecera(clinicaId),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modoTutor, setModoTutor] = useState("existente"); // existente | nuevo
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const clinicasCabecera = useClinicaCabeceraOptions(clinicaId);

  useEffect(() => {
    setForm((f) =>
      f.clinica_cabecera_id === clinicaId ? f : { ...f, clinica_cabecera_id: clinicaId || "" },
    );
  }, [clinicaId]);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  async function handlePhoto(event) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setFoto(null);
      setPreview(null);
      return;
    }
    if (!PHOTO_TYPES.has(file.type)) {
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

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const invalid = validateMascotaRegistroForm(form);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (modoTutor === "nuevo") {
      if (!form.nuevo_cliente_nombre.trim() || !form.nuevo_cliente_telefono.trim()) {
        setError("Completá nombre y teléfono del tutor.");
        return;
      }
      if (!form.nuevo_cliente_email.trim()) {
        setError("El email del tutor es obligatorio para que figure en Tutores Aguará.");
        return;
      }
    }
    let tutorVerif = null;
    if (modoTutor === "nuevo") {
      tutorVerif = await verificarTutorAntesDeCrear(clinicaId, {
        email: form.nuevo_cliente_email,
        telefono: form.nuevo_cliente_telefono,
        telefono_secundario: form.nuevo_cliente_telefono_secundario,
        dni: form.nuevo_cliente_dni,
      });
      if (!tutorVerif) return;
    }
    if (!(await confirmGuardar("el nuevo paciente"))) return;
    setSaving(true);
    try {
      let clienteId = form.cliente_id;
      if (modoTutor === "nuevo") {
        const cliente = await crearCliente(
          clinicaId,
          {
            nombre_completo: form.nuevo_cliente_nombre,
            email: form.nuevo_cliente_email,
            telefono: form.nuevo_cliente_telefono,
            telefono_secundario: form.nuevo_cliente_telefono_secundario,
            direccion: form.nuevo_cliente_direccion,
            dni: form.nuevo_cliente_dni,
          },
          { tutorKnown: tutorVerif?.coincidencia },
        );
        clienteId = cliente.id;
        await onClientCreated?.(cliente);
      }
      if (!clienteId) throw new Error("Seleccioná un tutor existente o registrá uno nuevo.");
      // Una sola subida/compresión dentro de crearPaciente (foto ya preparada en handlePhoto).
      await crearPaciente(clinicaId, {
        cliente_id: clienteId,
        nombre: form.nombre_mascota,
        especie: form.especie,
        raza: form.raza,
        sexo: form.sexo,
        castrado: form.castrado,
        temperamento: form.temperamento,
        color: form.color,
        fecha_nacimiento: form.fecha_nacimiento,
        peso: form.peso,
        nro_chip: form.nro_chip,
        enfermedad: form.enfermedad,
        medicacion: form.medicacion,
        datos_adicionales: form.datos_adicionales,
        foto: foto || null,
        chapita_codigo: form.chapita_codigo,
        clinica_cabecera_id: form.clinica_cabecera_id || null,
        clinica_ref_nombre: form.clinica_ref_nombre,
        clinica_ref_direccion: form.clinica_ref_direccion,
        clinica_ref_telefono: form.clinica_ref_telefono,
      });
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
        <p className="text-sm font-medium text-aguara-ink">Tutor de la mascota</p>
        <p className="text-xs text-stone-500">
          ¿Es un cliente nuevo o ya está registrado en la clínica?
        </p>
        <div className="flex flex-wrap gap-4 text-sm text-stone-800">
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="modo-tutor-mascota"
              checked={modoTutor === "existente"}
              onChange={() => {
                setModoTutor("existente");
                setForm((f) => ({
                  ...f,
                  nuevo_cliente_nombre: "",
                  nuevo_cliente_email: "",
                  nuevo_cliente_telefono: "",
                  nuevo_cliente_telefono_secundario: "",
                  nuevo_cliente_direccion: "",
                  nuevo_cliente_dni: "",
                }));
              }}
            />
            Cliente existente
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="modo-tutor-mascota"
              checked={modoTutor === "nuevo"}
              onChange={() => {
                setModoTutor("nuevo");
                setForm((f) => ({ ...f, cliente_id: "" }));
              }}
            />
            Cliente nuevo
          </label>
        </div>

        {modoTutor === "existente" ? (
          <Field label="Buscar tutor *" id="np-cliente">
            <ClienteSearchField
              id="np-cliente"
              clientes={clientes}
              value={form.cliente_id}
              required
              onChange={(id) => setForm((f) => ({ ...f, cliente_id: id }))}
              placeholder="Buscar por nombre, teléfono, DNI o email…"
            />
            {(clientes || []).length === 0 ? (
              <p className="mt-1 text-xs text-stone-500">
                Todavía no hay clientes. Elegí “Cliente nuevo” para registrarlo acá.
              </p>
            ) : null}
          </Field>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-stone-500">
              Con email y teléfono también queda como tutor Aguará.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre y apellido *" id="np-dueno">
                <input
                  id="np-dueno"
                  required
                  className={fieldClass}
                  value={form.nuevo_cliente_nombre}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nuevo_cliente_nombre: e.target.value }))
                  }
                />
              </Field>
              <Field label="Teléfono *" id="np-tel">
                <input
                  id="np-tel"
                  type="tel"
                  required
                  className={fieldClass}
                  value={form.nuevo_cliente_telefono}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nuevo_cliente_telefono: e.target.value }))
                  }
                />
              </Field>
              <Field label="Email *" id="np-email">
                <input
                  id="np-email"
                  type="email"
                  required
                  className={fieldClass}
                  value={form.nuevo_cliente_email}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nuevo_cliente_email: e.target.value }))
                  }
                />
              </Field>
              <Field label="Tel. secundario" id="np-tel2">
                <input
                  id="np-tel2"
                  type="tel"
                  className={fieldClass}
                  value={form.nuevo_cliente_telefono_secundario}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      nuevo_cliente_telefono_secundario: e.target.value,
                    }))
                  }
                />
              </Field>
              <Field label="DNI" id="np-dni">
                <input
                  id="np-dni"
                  inputMode="numeric"
                  autoComplete="off"
                  className={fieldClass}
                  value={form.nuevo_cliente_dni}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nuevo_cliente_dni: e.target.value }))
                  }
                />
              </Field>
              <Field label="Dirección" id="np-dir" className="sm:col-span-2">
                <input
                  id="np-dir"
                  className={fieldClass}
                  value={form.nuevo_cliente_direccion}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, nuevo_cliente_direccion: e.target.value }))
                  }
                />
              </Field>
            </div>
          </div>
        )}
      </div>

      <MascotaRegistroFields
        form={form}
        onChange={(name, value) => setForm((f) => ({ ...f, [name]: value }))}
        preview={preview}
        onPhoto={handlePhoto}
        fieldClass={fieldClass}
        fotoInputId="np-foto"
        clinicas={clinicasCabecera}
      />

      <Field label="Código identificador (opcional)" id="np-chapita">
        <input
          id="np-chapita"
          className={fieldClass}
          placeholder="Ej. T1-004 — dejar vacío si aún no tiene"
          value={form.chapita_codigo}
          onChange={(e) => setForm((f) => ({ ...f, chapita_codigo: e.target.value }))}
        />
      </Field>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button type="submit" disabled={saving} className={primaryBtnClass}>
        {saving ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}

export function FichaPaciente({
  clinicaId,
  pacienteId,
  onBack,
  initialEditing = false,
  /** false si la pestaña padre está oculta (keep-alive): no registrar “Volver”. */
  panelActive = true,
  readOnly = false,
}) {
  const { clinica } = useClinicAuth();
  const actorClinica = String(clinica?.nombre || "").trim() || "Clínica";
  const [paciente, setPaciente] = useState(null);
  const [consultas, setConsultas] = useState([]);
  const [vacunas, setVacunas] = useState([]);
  const [desparas, setDesparas] = useState([]);
  const [archivos, setArchivos] = useState([]);
  const [recordatorios, setRecordatorios] = useState([]);
  const [tratamientos, setTratamientos] = useState([]);
  const [vets, setVets] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCitaForm, setShowCitaForm] = useState(false);
  const [showHcForm, setShowHcForm] = useState(false);
  const [selectedConsultaId, setSelectedConsultaId] = useState(null);
  const [autoOpenDoc, setAutoOpenDoc] = useState(null);
  const [fichaTab, setFichaTab] = useState("vacunas");
  const [vigenciaDesparasDias, setVigenciaDesparasDias] = useState(
    DESPARASITACION_VIGENCIA_DIAS,
  );
  const FICHA_TABS = [
    { id: "vacunas", label: "Vacunas" },
    { id: "consultas", label: "Consultas" },
    { id: "tratamientos", label: "Tratamientos" },
  ];
  const {
    descargarConsulta,
    hcExportHost,
    hcExportBusy,
  } = useHcJpegExport(clinicaId);
  const [citaMsg, setCitaMsg] = useState("");
  const [busyFicha, setBusyFicha] = useState(false);
  const [fichaMsg, setFichaMsg] = useState("");
  const [fichaErr, setFichaErr] = useState("");
  const [loadingConsultas, setLoadingConsultas] = useState(false);
  const [showPdfHistorialModal, setShowPdfHistorialModal] = useState(false);
  const consultasLoadSeq = useRef(0);
  const [archivoSel, setArchivoSel] = useState(FICHA_NUEVO);
  const [recordatorioSel, setRecordatorioSel] = useState(FICHA_NUEVO);
  const [tratamientoSel, setTratamientoSel] = useState(FICHA_NUEVO);
  const [archivoForm, setArchivoForm] = useState({ tipo: "estudio", files: [] });
  const archivoInputRef = useRef(null);
  const [recordatorioForm, setRecordatorioForm] = useState({
    tipo: "medicacion",
    titulo: "",
    detalle: "",
    fecha_proxima: "",
    de_por_vida: false,
    horarios: [""],
  });
  const [recordatorioCloseNonce, setRecordatorioCloseNonce] = useState(0);
  const [tratamientoForm, setTratamientoForm] = useState({
    titulo: "",
    detalle: "",
    fecha_inicio: "",
    fecha_fin: "",
    de_por_vida: false,
    horarios: [""],
  });
  const [tratamientoCloseNonce, setTratamientoCloseNonce] = useState(0);
  const [editing, setEditing] = useState(Boolean(initialEditing));
  const [editForm, setEditForm] = useState(() => formFromPaciente(null));
  const [savingEdit, setSavingEdit] = useState(false);
  const [notasInternas, setNotasInternas] = useState("");
  const [nuevaNotaInterna, setNuevaNotaInterna] = useState("");
  const [notasInternasErr, setNotasInternasErr] = useState("");
  const [savingNotasInternas, setSavingNotasInternas] = useState(false);
  const [showNotasInternasModal, setShowNotasInternasModal] = useState(false);
  const [editNotaIdx, setEditNotaIdx] = useState(null);
  const [editNotaTexto, setEditNotaTexto] = useState("");
  const fotoInputRef = useRef(null);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const notasInternasEntries = useMemo(
    () => parseNotasInternas(notasInternas),
    [notasInternas],
  );

  async function handleFotoChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file || !paciente) return;
    if (!PHOTO_TYPES.has(file.type)) {
      setFichaErr("La foto tiene que ser JPG, PNG o WebP.");
      return;
    }
    let cropped = null;
    try {
      cropped = await cropFotoPerfil(file);
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudo leer la foto.");
      return;
    }
    if (!cropped) return;
    let prepared = cropped;
    try {
      prepared = await prepareMascotaPhotoFile(cropped);
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudo procesar la foto.");
      return;
    }
    if (!(await confirmGuardar(`la foto de “${paciente.nombre || "la mascota"}”`))) return;
    setUploadingFoto(true);
    setFichaErr("");
    setFichaMsg("");
    try {
      const updated = await actualizarFotoPacienteClinica(
        paciente.id,
        clinicaId,
        prepared,
      );
      setPaciente(updated);
      setFichaMsg("Foto de perfil actualizada.");
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudo actualizar la foto.");
    } finally {
      setUploadingFoto(false);
    }
  }

  function syncSeleccion(items, setCurrent) {
    setCurrent((prev) => {
      if (!items.length) return FICHA_NUEVO;
      if (prev !== FICHA_NUEVO && items.some((item) => String(item.id) === String(prev))) {
        return String(prev);
      }
      return String(items[0].id);
    });
  }

  /**
   * @param {{ waitSecondary?: boolean, parts?: string[]|null }} [opts]
   * parts: perfil | vacunas | desparas | archivos | recordatorios | tratamientos | consultas | catalogos
   * null/omit = todas (apertura de ficha).
   */
  async function reloadFicha({ waitSecondary = true, parts = null } = {}) {
    const all = !parts || !parts.length;
    const want = (name) => all || parts.includes(name);
    const needsScope =
      want("vacunas") ||
      want("desparas") ||
      want("archivos") ||
      want("consultas") ||
      want("perfil");

    let p = paciente;
    if (want("perfil") || all || (needsScope && !p)) {
      p = await obtenerPaciente(pacienteId);
      if (want("perfil") || all) {
        setPaciente(p);
        setEditForm(formFromPaciente(p));
        setNotasInternas(p?.notas_internas || "");
        void leerVigenciaDesparasitacion({
          pacienteId: p?.id || pacienteId,
          mascotaId: p?.mascota_chapita_id || null,
        })
          .then((dias) => setVigenciaDesparasDias(dias))
          .catch(() => setVigenciaDesparasDias(DESPARASITACION_VIGENCIA_DIAS));
      }
    }
    if (!p && needsScope) {
      p = await obtenerPaciente(pacienteId);
    }

    let scopeIds = null;
    if (needsScope && p) {
      ({ scopeIds } = await resolverAlcanceHcPaciente(p, clinicaId));
    }

    const tasks = [];

    if (want("catalogos") || all) {
      tasks.push(
        Promise.all([
          loadCached(clinicaId, "vets", () => listarVeterinarios(clinicaId)),
          loadCached(clinicaId, "servicios", () => listarServiciosActivos(clinicaId)),
          loadCached(clinicaId, "clientes", () => listarClientes(clinicaId)),
        ]).then(([vetsRows, serviciosRows, clientesRows]) => {
          setVets((vetsRows || []).filter((vet) => vet.activo !== false));
          setServicios(serviciosRows || []);
          setClientes(clientesRows || []);
        }),
      );
    }

    if (want("recordatorios") || all) {
      tasks.push(
        listarRecordatoriosPaciente(pacienteId).then((rec) => {
          setRecordatorios(rec);
          syncSeleccion(rec || [], setRecordatorioSel);
        }),
      );
    }

    if (want("tratamientos") || all) {
      tasks.push(
        listarTratamientosPaciente(pacienteId).then((trat) => {
          setTratamientos(trat);
          syncSeleccion(trat || [], setTratamientoSel);
        }),
      );
    }

    if ((want("vacunas") || all) && p) {
      tasks.push(
        listarVacunasPacienteCompletas(p, { clinicaId, scopeIds }).then((v) => {
          setVacunas(v);
        }),
      );
    }

    if ((want("desparas") || all) && p) {
      tasks.push(
        listarDesparasitacionesPacienteCompletas(p, { clinicaId, scopeIds }).then((d) => {
          setDesparas(d);
        }),
      );
    }

    if ((want("archivos") || all) && p) {
      tasks.push(
        listarArchivosPacienteCompletas(p, { clinicaId, scopeIds }).then((a) => {
          setArchivos(a);
          syncSeleccion(a || [], setArchivoSel);
        }),
      );
    }

    await Promise.all(tasks);

    if ((want("consultas") || all) && p) {
      const seq = ++consultasLoadSeq.current;
      setLoadingConsultas(true);
      const secondary = listarConsultasPacienteCompletas(p, {
        clinicaId,
        scopeIds,
      })
        .then((c) => {
          // Ignorar respuestas viejas (carrera con carga diferida / Strict Mode).
          if (seq !== consultasLoadSeq.current) return c;
          setConsultas(c || []);
          return c;
        })
        .catch((err) => {
          if (seq !== consultasLoadSeq.current) return;
          console.error("No se pudieron cargar las consultas de la ficha:", err);
          setFichaErr(
            err instanceof Error ? err.message : "No se pudo cargar el historial de consultas.",
          );
        })
        .finally(() => {
          if (seq === consultasLoadSeq.current) setLoadingConsultas(false);
        });
      if (waitSecondary) await secondary;
      else void secondary;
    }
  }

  function cancelEditPerfil() {
    setEditForm(formFromPaciente(paciente));
    setEditing(false);
    setFichaErr("");
  }

  async function handleSavePerfil(event) {
    event.preventDefault();
    if (!paciente) return;
    if (!String(editForm.nombre || "").trim()) {
      setFichaErr("El nombre es obligatorio.");
      return;
    }
    if (!(await confirmGuardar(`el perfil de “${editForm.nombre.trim()}”`))) return;
    setSavingEdit(true);
    setFichaErr("");
    setFichaMsg("");
    try {
      const updated = await actualizarPaciente(paciente.id, {
        nombre: editForm.nombre,
        especie: composeEspecie(
          especieSelectValue(editForm.especie),
          editForm.especie_detalle || especieDetalleFromValue(editForm.especie),
        ),
        raza: editForm.raza,
        sexo: editForm.sexo,
        castrado: editForm.castrado,
        temperamento: serializeTemperamentos(editForm.temperamento) || null,
        fecha_nacimiento: editForm.fecha_nacimiento,
        peso: editForm.peso,
        color: editForm.color,
        chip: editForm.chip,
        enfermedad: editForm.enfermedad,
        alergias: editForm.alergias,
        notas: editForm.notas,
        chapita_codigo: editForm.chapita_codigo,
      });
      let finalPaciente = updated;
      if (Boolean(editForm.fallecido) !== Boolean(updated.fallecido)) {
        finalPaciente = await marcarPacienteFallecido(paciente.id, Boolean(editForm.fallecido));
      }
      setEditing(false);
      const idPublico = formatIdentificadorPublico(
        finalPaciente.mascota_chapita_id || finalPaciente.chapita_codigo,
      );
      const idAntes = formatIdentificadorPublico(
        paciente.mascota_chapita_id || paciente.chapita_codigo,
      );
      setFichaMsg(
        idPublico && idPublico !== idAntes
          ? `Datos actualizados. Identificador ${idPublico} activado.`
          : "Datos de la mascota actualizados.",
      );
      setPaciente((prev) => ({ ...prev, ...finalPaciente }));
      setEditForm(formFromPaciente({ ...paciente, ...finalPaciente }));
      void reloadFicha({ parts: ["perfil"], waitSecondary: false });
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudo guardar el perfil.");
    } finally {
      setSavingEdit(false);
    }
  }

  function openNotasInternasModal() {
    setNotasInternas(paciente?.notas_internas || "");
    setNuevaNotaInterna("");
    setNotasInternasErr("");
    setEditNotaIdx(null);
    setEditNotaTexto("");
    setShowNotasInternasModal(true);
    setFichaErr("");
  }

  function closeNotasInternasModal() {
    if (savingNotasInternas) return;
    setNotasInternas(paciente?.notas_internas || "");
    setNuevaNotaInterna("");
    setNotasInternasErr("");
    setEditNotaIdx(null);
    setEditNotaTexto("");
    setShowNotasInternasModal(false);
  }

  async function persistNotasInternas(texto, { successMsg, closeModal = false } = {}) {
    if (!paciente) return false;
    setSavingNotasInternas(true);
    setNotasInternasErr("");
    setFichaErr("");
    setFichaMsg("");
    try {
      const updated = await actualizarNotasInternasPaciente(paciente.id, texto);
      setPaciente((prevPac) => ({ ...prevPac, ...updated }));
      setNotasInternas(updated?.notas_internas || "");
      setNuevaNotaInterna("");
      setEditNotaIdx(null);
      setEditNotaTexto("");
      if (closeModal) setShowNotasInternasModal(false);
      if (successMsg) setFichaMsg(successMsg);
      return true;
    } catch (err) {
      setNotasInternasErr(
        err instanceof Error ? err.message : "No se pudieron guardar las notas internas.",
      );
      return false;
    } finally {
      setSavingNotasInternas(false);
    }
  }

  async function handleSaveNotasInternas(event) {
    event.preventDefault();
    if (!paciente) return;
    const nueva = nuevaNotaInterna.trim();
    if (!nueva) {
      setNotasInternasErr("Escribí la nota antes de guardar.");
      return;
    }
    if (!(await confirmGuardar("la nueva nota interna"))) return;
    const fecha = formatDate(new Date().toISOString().slice(0, 10));
    const entries = [
      { fecha, texto: nueva },
      ...parseNotasInternas(paciente.notas_internas || ""),
    ];
    await persistNotasInternas(serializeNotasInternas(entries), {
      successMsg: "Nota interna guardada (solo visible para esta clínica).",
    });
  }

  async function handleGuardarEdicionNota(index) {
    const texto = editNotaTexto.trim();
    if (!texto) {
      setNotasInternasErr("La nota no puede quedar vacía.");
      return;
    }
    if (!(await confirmGuardar("la nota interna"))) return;
    const entries = parseNotasInternas(paciente?.notas_internas || "").map((entry, i) =>
      i === index ? { ...entry, texto } : entry,
    );
    await persistNotasInternas(serializeNotasInternas(entries), {
      successMsg: "Nota interna actualizada.",
    });
  }

  async function handleEliminarNota(index) {
    const entry = parseNotasInternas(paciente?.notas_internas || "")[index];
    if (!entry) return;
    const preview = entry.texto.length > 40 ? `${entry.texto.slice(0, 40)}…` : entry.texto;
    const label = entry.fecha ? `la nota del ${entry.fecha}` : `la nota “${preview}”`;
    if (!(await confirmEliminar(label))) return;
    const entries = parseNotasInternas(paciente?.notas_internas || "").filter(
      (_, i) => i !== index,
    );
    await persistNotasInternas(serializeNotasInternas(entries), {
      successMsg: "Nota interna eliminada.",
    });
  }

  useEffect(() => {
    setEditing(Boolean(initialEditing));
  }, [pacienteId, initialEditing]);

  useEffect(() => {
    if (!fichaMsg && !fichaErr) return undefined;
    const t = window.setTimeout(() => {
      setFichaMsg("");
      setFichaErr("");
    }, 3200);
    return () => window.clearTimeout(t);
  }, [fichaMsg, fichaErr]);

  useEffect(() => {
    let cancelled = false;
    // Invalidar cualquier listado de consultas en vuelo de otra ficha.
    consultasLoadSeq.current += 1;
    async function load() {
      setLoading(true);
      setError("");
      setConsultas([]);
      try {
        // Primer paint sin esperar HC; las consultas llegan en bg con seq anti-carrera.
        await reloadFicha({ waitSecondary: false });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Error al cargar ficha.");
          setLoadingConsultas(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
      consultasLoadSeq.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, pacienteId]);

  usePanelNestedView(
    panelActive,
    () => {
      if (selectedConsultaId) {
        setSelectedConsultaId(null);
        return true;
      }
      onBack?.();
      return true;
    },
    { chromeBack: false },
  );

  if (loading && !paciente) {
    return <p className="text-sm text-stone-500">Cargando ficha…</p>;
  }
  if (error && !paciente) return <p className="text-sm text-red-700">{error}</p>;
  if (!paciente) return null;

  const tutor = paciente.clinica_clientes || null;
  const consultaModal =
    selectedConsultaId
      ? consultas.find((c) => String(c.id) === String(selectedConsultaId)) || null
      : null;
  const tutorTelefono = tutor?.telefono || "";
  const tutorWhatsappHref = whatsappHrefFromPhone(tutorTelefono);
  const identificadorPublico = formatIdentificadorPublico(paciente.chapita_codigo);
  const edadDetalle = formatEdadDetalle(paciente.fecha_nacimiento);

  async function handleEliminarConsulta(c) {
    if (readOnly || !c?.id) return;
    if (c.clinica_id && c.clinica_id !== clinicaId) return;
    const consulta = {
      ...c,
      clinica_pacientes: c.clinica_pacientes || { nombre: paciente?.nombre },
    };
    if (!(await confirmEliminar(detalleEliminarHistoria(consulta)))) return;
    setFichaErr("");
    try {
      await eliminarConsulta(c.id, { clinicaId });
      if (String(selectedConsultaId) === String(c.id)) {
        setSelectedConsultaId(null);
        setAutoOpenDoc(null);
      }
      setConsultas((prev) => (prev || []).filter((row) => String(row.id) !== String(c.id)));
      setArchivos((prev) =>
        (prev || []).filter((row) => String(row.consulta_id) !== String(c.id)),
      );
    } catch (err) {
      setFichaErr(
        err instanceof Error ? err.message : "No se pudo eliminar la historia clínica.",
      );
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={secondaryBtnClass} onClick={onBack}>
          <IconArrowLeft className="h-4 w-4" /> Volver al listado
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={outlineOrangeBtnClass}
            onClick={() => {
              setCitaMsg("");
              setShowHcForm(false);
              setShowCitaForm((v) => !v);
            }}
          >
            <IconCalendar className="h-4 w-4" />
            {showCitaForm ? "Cerrar turno" : "Programar turno"}
          </button>
          <button
            type="button"
            className={primaryBtnClass}
            onClick={() => {
              setCitaMsg("");
              setShowCitaForm(false);
              setShowHcForm(true);
            }}
          >
            <IconFilePlus className="h-4 w-4" />
            Nueva consulta
          </button>
        </div>
      </div>

      <div className={cardClass}>
        {editing ? (
          <form onSubmit={handleSavePerfil} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-aguara-ink">Editar datos de la mascota</h2>
                <p className="mt-1 text-sm text-stone-500">
                  Dueño: {paciente.clinica_clientes?.nombre_completo || "—"}
                  {paciente.clinica_clientes?.telefono
                    ? ` · ${paciente.clinica_clientes.telefono}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={cancelEditPerfil}
                disabled={savingEdit}
              >
                Cancelar
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre" id="edit-pac-nombre">
                <input
                  id="edit-pac-nombre"
                  required
                  className={fieldClass}
                  value={editForm.nombre}
                  onChange={(e) => setEditForm((f) => ({ ...f, nombre: e.target.value }))}
                />
              </Field>
              <Field label="Especie" id="edit-pac-especie">
                <select
                  id="edit-pac-especie"
                  className={fieldClass}
                  value={especieSelectValue(editForm.especie)}
                  onChange={(e) => {
                    const next = e.target.value;
                    setEditForm((f) => ({
                      ...f,
                      especie: next,
                      especie_detalle: next === ESPECIE_AVE ? f.especie_detalle || "" : "",
                      raza: "",
                    }));
                  }}
                >
                  {ESPECIES_MASCOTA.map((esp) => (
                    <option key={esp} value={esp}>
                      {esp}
                    </option>
                  ))}
                  {editForm.especie &&
                  !ESPECIES_MASCOTA.includes(especieSelectValue(editForm.especie)) ? (
                    <option value={editForm.especie}>{editForm.especie}</option>
                  ) : null}
                </select>
                {esEspecieAve(editForm.especie) ? (
                  <input
                    className={`${fieldClass} mt-2`}
                    value={
                      editForm.especie_detalle ??
                      especieDetalleFromValue(editForm.especie)
                    }
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        especie_detalle: e.target.value,
                        especie: composeEspecie(ESPECIE_AVE, e.target.value),
                      }))
                    }
                    placeholder="¿Qué ave? Ej.: loro, canario…"
                    required
                    aria-label="Especificar ave"
                  />
                ) : null}
              </Field>
              <Field label="Raza" id="edit-pac-raza">
                <RazaCombobox
                  id="edit-pac-raza"
                  value={editForm.raza}
                  especie={editForm.especie || "Canino"}
                  onChange={(next) => setEditForm((f) => ({ ...f, raza: next }))}
                  fieldClass={fieldClass}
                />
              </Field>
              <Field label="Sexo" id="edit-pac-sexo">
                <select
                  id="edit-pac-sexo"
                  className={fieldClass}
                  value={editForm.sexo}
                  onChange={(e) => setEditForm((f) => ({ ...f, sexo: e.target.value }))}
                >
                  <option value="">Sin especificar</option>
                  {SEXOS_MASCOTA.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Castrado/a" id="edit-pac-castrado">
                <select
                  id="edit-pac-castrado"
                  className={fieldClass}
                  value={editForm.castrado}
                  onChange={(e) => setEditForm((f) => ({ ...f, castrado: e.target.value }))}
                >
                  <option value="si">Sí</option>
                  <option value="no">No</option>
                  <option value="ns">No sé</option>
                </select>
              </Field>
              <TemperamentoCheckboxes
                idPrefix="edit-pac-temp"
                value={editForm.temperamento}
                onChange={(next) => setEditForm((f) => ({ ...f, temperamento: next }))}
                labelClassName="flex items-center gap-2 text-sm text-stone-700"
              />
              <Field label="Fecha de nacimiento" id="edit-pac-nac">
                <input
                  id="edit-pac-nac"
                  type="date"
                  className={fieldClass}
                  value={editForm.fecha_nacimiento || ""}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, fecha_nacimiento: e.target.value }))
                  }
                />
              </Field>
              <Field label="Peso (kg)" id="edit-pac-peso">
                <input
                  id="edit-pac-peso"
                  type="number"
                  step="0.1"
                  min="0"
                  className={fieldClass}
                  value={editForm.peso}
                  onChange={(e) => setEditForm((f) => ({ ...f, peso: e.target.value }))}
                />
              </Field>
              <Field label="Color" id="edit-pac-color">
                <input
                  id="edit-pac-color"
                  className={fieldClass}
                  value={editForm.color}
                  onChange={(e) => setEditForm((f) => ({ ...f, color: e.target.value }))}
                />
              </Field>
              <Field label="Chip" id="edit-pac-chip">
                <input
                  id="edit-pac-chip"
                  className={fieldClass}
                  value={editForm.chip}
                  onChange={(e) => setEditForm((f) => ({ ...f, chip: e.target.value }))}
                />
              </Field>
              <Field label="Identificador / chapita" id="edit-pac-chapita">
                <input
                  id="edit-pac-chapita"
                  className={fieldClass}
                  value={editForm.chapita_codigo}
                  onChange={(e) => setEditForm((f) => ({ ...f, chapita_codigo: e.target.value }))}
                  placeholder="Ej. T2-001"
                />
                <p className="mt-1 text-xs text-stone-500">
                  Al guardar se activa el QR (queda asociado a la mascota Aguará del tutor).
                </p>
              </Field>
              <Field label="Enfermedad" id="edit-pac-enf" className="sm:col-span-2">
                <input
                  id="edit-pac-enf"
                  className={fieldClass}
                  value={editForm.enfermedad}
                  onChange={(e) => setEditForm((f) => ({ ...f, enfermedad: e.target.value }))}
                />
              </Field>
              <Field label="Alergias" id="edit-pac-alerg" className="sm:col-span-2">
                <input
                  id="edit-pac-alerg"
                  className={fieldClass}
                  value={editForm.alergias}
                  onChange={(e) => setEditForm((f) => ({ ...f, alergias: e.target.value }))}
                />
              </Field>
              <Field label="Otros datos" id="edit-pac-otros" className="sm:col-span-2">
                <textarea
                  id="edit-pac-otros"
                  rows={3}
                  className={fieldClass}
                  value={editForm.notas}
                  onChange={(e) => setEditForm((f) => ({ ...f, notas: e.target.value }))}
                />
              </Field>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-aguara-orange focus:ring-aguara-orange"
                checked={editForm.fallecido}
                onChange={(e) => setEditForm((f) => ({ ...f, fallecido: e.target.checked }))}
              />
              <span>
                <span className="block font-medium text-stone-800">Fallecido/a</span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  Si está vinculado a Aguará, también se actualiza la ficha del tutor.
                </span>
              </span>
            </label>

            <button type="submit" disabled={savingEdit} className={primaryBtnClass}>
              {savingEdit ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
              <div className="mx-auto w-full max-w-[12rem] shrink-0 text-center lg:mx-0 lg:max-w-[10.5rem] lg:text-left">
                {paciente.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={paciente.foto_url}
                    alt=""
                    className="mx-auto aspect-square w-full rounded-xl object-cover ring-1 ring-stone-200"
                  />
                ) : (
                  <span className="mx-auto grid aspect-square w-full place-items-center rounded-xl bg-[#FFF1E8] text-4xl font-semibold text-[#F26419]">
                    {paciente.nombre?.charAt(0)?.toUpperCase() || "·"}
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
                  className="mt-2 text-xs font-medium text-[#F26419] underline disabled:opacity-60"
                  onClick={() => fotoInputRef.current?.click()}
                >
                  {uploadingFoto
                    ? "Subiendo…"
                    : paciente.foto_url
                      ? "Cambiar foto"
                      : "Agregar foto"}
                </button>
                <h2 className="mt-3 text-xl font-semibold leading-tight tracking-tight text-slate-900">
                  {paciente.nombre}
                </h2>
                <p className="mt-1 text-[11px] leading-snug text-stone-500">
                  {[paciente.especie, paciente.raza, paciente.sexo]
                    .map((v) => String(v || "").trim())
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </p>
                {paciente.fallecido ? (
                  <span className="mt-1.5 inline-flex items-center rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    Fallecido/a
                  </span>
                ) : paciente.sin_permiso ? (
                  <span className="mt-1.5 inline-flex items-center rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    Sin permiso
                  </span>
                ) : null}
              </div>

              <div className="grid min-w-0 flex-1 gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.9fr)] lg:gap-6">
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
                      onClick={() => {
                        setEditForm(formFromPaciente(paciente));
                        setEditing(true);
                        setFichaMsg("");
                        setFichaErr("");
                      }}
                    >
                      <IconPencil className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                    <ReadField
                      label="Especie"
                      value={paciente.especie}
                      icon={<IconEspecie />}
                    />
                    <ReadField label="Raza" value={paciente.raza} icon={<IconRaza />} />
                    <ReadField label="Color" value={paciente.color} icon={<IconColor />} />
                    <ReadField label="Sexo" value={paciente.sexo} icon={<IconSexo />} />
                    <ReadField
                      label="Castrado"
                      value={castradoLabel(paciente.castrado)}
                      icon={<IconCastrado />}
                    />
                    <ReadField
                      label="Edad"
                      value={edadDetalle || paciente.fecha_nacimiento || null}
                      icon={<IconEdad />}
                    >
                      {edadDetalle || paciente.fecha_nacimiento ? (
                        <div className="flex flex-col gap-0.5">
                          {edadDetalle ? (
                            <span className="text-sm tabular-nums text-aguara-ink">
                              {edadDetalle}
                            </span>
                          ) : null}
                          {paciente.fecha_nacimiento ? (
                            <span className="text-[11px] tabular-nums text-stone-500">
                              {formatDate(paciente.fecha_nacimiento)}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </ReadField>
                    <ReadField
                      label="Peso"
                      value={
                        paciente.peso != null && paciente.peso !== ""
                          ? `${paciente.peso} kg`
                          : null
                      }
                      icon={<IconPeso />}
                    />
                    <ReadField
                      label="Temperamento"
                      value={paciente.temperamento}
                      icon={<IconTemperamento />}
                    />
                    <ReadField
                      label="Enfermedad"
                      value={paciente.enfermedad}
                      icon={<IconEnfermedad />}
                    />
                    <ReadField
                      label="Alergias"
                      value={paciente.alergias}
                      icon={<IconAlergias />}
                    />
                    <ReadField
                      label="Otros datos"
                      value={paciente.notas}
                      icon={<IconNotas />}
                    />
                  </div>
                </section>

                <section className="rounded-xl border border-stone-200 bg-stone-50/80 p-3.5 sm:p-4">
                  <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400">
                    Datos identificatorios
                  </h3>
                  <div className="space-y-3">
                    <ReadField
                      label="ID de Sistema"
                      value={paciente.nro_sistema}
                      icon={<IconSistema />}
                    />
                    <ReadField
                      label="Identificador QR"
                      value={identificadorPublico}
                      icon={<IconQr />}
                    />
                    <ReadField label="Número de Chip" value={paciente.chip} icon={<IconChip />} />
                  </div>
                </section>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
              <section className="w-full shrink-0 rounded-xl border border-stone-200 bg-stone-50/80 p-3.5 text-left sm:w-[10.5rem]">
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-400">
                  Tutor
                </h3>
                {tutor?.nombre_completo ? (
                  <div className="space-y-2.5">
                    <ReadField
                      label="Nombre"
                      value={tutor.nombre_completo}
                      icon={<IconTutor />}
                    />
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center text-[#F26419]">
                        <IconPhone className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 leading-tight">
                        <p className="text-[10px] font-medium uppercase tracking-wide text-stone-400">
                          Teléfono
                        </p>
                        {tutorTelefono ? (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <a
                              href={`tel:${tutorTelefono}`}
                              className="text-sm font-medium text-aguara-ink hover:text-[#F26419]"
                            >
                              {tutorTelefono}
                            </a>
                            {tutorWhatsappHref ? (
                              <a
                                href={tutorWhatsappHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Abrir WhatsApp"
                                aria-label="Abrir WhatsApp"
                                className="inline-flex text-[#25D366] transition hover:opacity-80"
                              >
                                <IconWhatsApp className="h-4 w-4" />
                              </a>
                            ) : null}
                          </div>
                        ) : (
                          <p className="mt-0.5 text-sm text-aguara-ink">—</p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-stone-500">Sin tutor asociado</p>
                )}
              </section>

              <button
                type="button"
                onClick={openNotasInternasModal}
                className="flex min-h-[7.5rem] min-w-0 flex-1 items-start gap-3 rounded-xl border border-amber-200/80 bg-[#FFF8E8] px-3.5 py-3 text-left transition hover:border-amber-300 hover:bg-[#FFF3D6]"
                title="Notas internas (solo clínica)"
              >
                <span className="mt-0.5 text-amber-700">
                  <IconNotas className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-stone-800">Notas internas</span>
                    <IconPencil className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                  </span>
                  {paciente.notas_internas?.trim() ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-snug text-stone-600">
                      {paciente.notas_internas}
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-stone-400">Tocá para cargar notas internas…</p>
                  )}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      <PanelModal
        open={showNotasInternasModal}
        title="Notas internas"
        onClose={closeNotasInternasModal}
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={savingNotasInternas}
              onClick={closeNotasInternasModal}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={savingNotasInternas}
              className={primaryBtnClass}
              onClick={(e) => handleSaveNotasInternas(e)}
            >
              {savingNotasInternas ? "Guardando…" : "Guardar"}
            </button>
          </div>
        }
      >
        <form onSubmit={handleSaveNotasInternas} className="space-y-3">
          <p className="text-xs text-stone-500">
            Solo visibles para esta clínica. El tutor no las ve y no se transfieren a otras clínicas.
            Cada entrada se guarda con la fecha del día.
          </p>
          <textarea
            id="pac-notas-internas"
            rows={4}
            className={fieldClass}
            value={nuevaNotaInterna}
            onChange={(e) => {
              setNuevaNotaInterna(e.target.value);
              if (notasInternasErr) setNotasInternasErr("");
            }}
            placeholder="Nueva observación interna…"
            autoFocus
          />
          {notasInternasErr ? (
            <p className="text-sm text-red-700" role="alert">
              {notasInternasErr}
            </p>
          ) : null}
          {notasInternasEntries.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-stone-500">
                Historial
              </p>
              <ul className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-100 bg-white">
                {notasInternasEntries.map((entry, index) => {
                  const editing = editNotaIdx === index;
                  return (
                    <li key={`${entry.fecha || "nota"}-${index}`} className="px-3 py-2.5">
                      {editing ? (
                        <div className="space-y-2">
                          {entry.fecha ? (
                            <p className="text-[11px] font-medium text-stone-500">{entry.fecha}</p>
                          ) : null}
                          <textarea
                            rows={3}
                            className={fieldClass}
                            value={editNotaTexto}
                            disabled={savingNotasInternas}
                            onChange={(e) => setEditNotaTexto(e.target.value)}
                            aria-label="Editar nota interna"
                          />
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
                              disabled={savingNotasInternas}
                              title="Guardar"
                              aria-label="Guardar nota"
                              onClick={() => void handleGuardarEdicionNota(index)}
                            >
                              <IconCheck className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                              disabled={savingNotasInternas}
                              title="Cancelar"
                              aria-label="Cancelar edición"
                              onClick={() => {
                                setEditNotaIdx(null);
                                setEditNotaTexto("");
                                setNotasInternasErr("");
                              }}
                            >
                              <IconX className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            {entry.fecha ? (
                              <p className="text-[11px] font-medium text-stone-500">{entry.fecha}</p>
                            ) : null}
                            <p className="mt-0.5 whitespace-pre-wrap text-sm leading-snug text-stone-700">
                              {entry.texto}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-stone-500 transition hover:bg-[#fff4eb] hover:text-aguara-orange disabled:opacity-60"
                              disabled={savingNotasInternas}
                              title="Editar"
                              aria-label="Editar nota"
                              onClick={() => {
                                setEditNotaIdx(index);
                                setEditNotaTexto(entry.texto);
                                setNotasInternasErr("");
                              }}
                            >
                              <IconPencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-stone-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
                              disabled={savingNotasInternas}
                              title="Eliminar"
                              aria-label="Eliminar nota"
                              onClick={() => void handleEliminarNota(index)}
                            >
                              <IconTrash className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </form>
      </PanelModal>

      {citaMsg ? <p className="text-sm text-emerald-700">{citaMsg}</p> : null}

      {showCitaForm ? (
        <CitaForm
          clinicaId={clinicaId}
          pacientes={[paciente]}
          clientes={clientes}
          vets={vets}
          servicios={servicios}
          lockPaciente
          omitirPendiente
          initial={{
            paciente_id: paciente.id,
            cliente_id: paciente.cliente_id || paciente.clinica_clientes?.id || "",
            estado: "confirmada",
          }}
          defaultDay={new Date()}
          onCancel={() => setShowCitaForm(false)}
          onSaved={async () => {
            setShowCitaForm(false);
            setCitaMsg(`Turno programado para ${paciente.nombre}.`);
          }}
        />
      ) : null}

      <PanelModal
        open={showHcForm}
        size="xl"
        title={`Nueva consulta · ${paciente.nombre}`}
        onClose={() => setShowHcForm(false)}
      >
        <ConsultaForm
          clinicaId={clinicaId}
          pacientes={[paciente]}
          clientes={
            paciente.clinica_clientes
              ? [paciente.clinica_clientes]
              : clientes.filter(
                  (c) => c.id === (paciente.cliente_id || paciente.clinica_clientes?.id),
                )
          }
          vets={vets}
          lockPaciente
          embedded
          hideTitle
          initial={{
            paciente_id: paciente.id,
            cliente_id: paciente.cliente_id || paciente.clinica_clientes?.id || "",
          }}
          onCancel={() => setShowHcForm(false)}
          onSaved={async (consulta, meta) => {
            setShowHcForm(false);
            setCitaMsg(`Historia clínica creada para ${paciente.nombre}.`);
            if (consulta?.id) {
              setConsultas((prev) => [
                consulta,
                ...(prev || []).filter((c) => String(c.id) !== String(consulta.id)),
              ]);
            }
            void reloadFicha({ parts: ["consultas"], waitSecondary: false });
            if (consulta?.id) {
              const docs =
                Array.isArray(meta?.abrirDocs) && meta.abrirDocs.length
                  ? meta.abrirDocs
                  : [
                      meta?.abrirReceta ? "receta" : null,
                      meta?.abrirPedido ? "pedido" : null,
                    ].filter(Boolean);
              if (docs.length) setAutoOpenDoc(docs);
              setFichaTab("consultas");
              setSelectedConsultaId(consulta.id);
            }
          }}
        />
      </PanelModal>

      {(fichaMsg || fichaErr) ? (
        <div
          className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex justify-center px-3 sm:top-4"
          aria-live="polite"
        >
          <p
            className={`pointer-events-auto max-w-md rounded-xl border px-3.5 py-2.5 text-sm shadow-lg shadow-stone-900/10 ${
              fichaErr
                ? "border-red-200 bg-red-50 text-red-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-950"
            }`}
            role="status"
          >
            {fichaErr || fichaMsg}
          </p>
        </div>
      ) : null}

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
                  // Si el listado diferido falló o quedó vacío por carrera, reintentar al abrir la pestaña.
                  if (
                    item.id === "consultas" &&
                    !loadingConsultas &&
                    !(consultas || []).length
                  ) {
                    void reloadFicha({ parts: ["consultas"], waitSecondary: true });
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
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-aguara-ink">Vacunas</h3>
                </div>
                <EsquemaVacunasView
                  compact
                  strictSerieOrder={false}
                  especie={paciente.especie}
                  vacunas={vacunas}
                  clinicaId={clinicaId}
                  pacienteId={paciente.id}
                  fechaNacimiento={paciente.fecha_nacimiento || null}
                  formatDate={formatDate}
                  fieldClass={fieldClass}
                  primaryBtnClass={primaryBtnClass}
                  secondaryBtnClass={secondaryBtnClass}
                  busy={busyFicha}
                  canUpdateVacuna={() => true}
                  recordatorioSync={{
                    origen: "clinica",
                    clinicaId,
                    pacienteId: paciente.id,
                    clienteId:
                      paciente.cliente_id || paciente.clinica_clientes?.id || null,
                  }}
                  onRegistrar={async ({ nombre, fecha, proxima_fecha, imagen_url, notas }) => {
                    setBusyFicha(true);
                    setFichaErr("");
                    try {
                      await crearVacuna(clinicaId, {
                        paciente_id: paciente.id,
                        nombre,
                        fecha,
                        proxima_fecha,
                        imagen_url: imagen_url || null,
                        notas: notas || null,
                      });
                      await reloadFicha({
                        parts: ["vacunas", "recordatorios"],
                        waitSecondary: false,
                      });
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                  onActualizarFecha={async (vacuna, { fecha, proxima_fecha, imagen_url, notas }) => {
                    setBusyFicha(true);
                    setFichaErr("");
                    try {
                      if (vacuna.origen === "tutor") {
                        if (!vacuna.tutor_id) {
                          throw new Error("No se pudo identificar al tutor de la vacuna.");
                        }
                        const patchTutor = {
                          nombre: vacuna.nombre,
                          fecha,
                          proxima_fecha,
                          lote: vacuna.lote || null,
                          notas: notas !== undefined ? notas : vacuna.notas || null,
                        };
                        if (imagen_url !== undefined) {
                          patchTutor.imagen_url = imagen_url || null;
                        }
                        await actualizarVacunaTutor(vacuna.tutor_id, vacuna.id, patchTutor);
                      } else {
                        const patch = {
                          nombre: vacuna.nombre,
                          fecha,
                          proxima_fecha,
                          lote: vacuna.lote || null,
                          notas: notas !== undefined ? notas : vacuna.notas || null,
                          veterinario_id: vacuna.veterinario_id || null,
                        };
                        if (imagen_url !== undefined) {
                          patch.imagen_url = imagen_url || null;
                        }
                        await actualizarVacuna(vacuna.id, patch);
                      }
                      await reloadFicha({
                        parts: ["vacunas", "recordatorios"],
                        waitSecondary: false,
                      });
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                  onEliminar={async (vacuna) => {
                    setBusyFicha(true);
                    setFichaErr("");
                    try {
                      if (vacuna.origen === "tutor") {
                        if (!vacuna.tutor_id) {
                          throw new Error("No se pudo identificar al tutor de la vacuna.");
                        }
                        await eliminarVacunaTutor(vacuna.tutor_id, vacuna.id);
                      } else {
                        await eliminarVacuna(vacuna.id);
                      }
                      await reloadFicha({
                        parts: ["vacunas", "recordatorios"],
                        waitSecondary: false,
                      });
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                />
                {(() => {
                  const antirrabicas = (vacunas || []).filter((v) =>
                    esVacunaAntirrabica(v.nombre),
                  );
                  const ultimaAntirrabica = antirrabicas.reduce((best, v) => {
                    if (!best) return v;
                    return new Date(v.fecha || 0) > new Date(best.fecha || 0) ? v : best;
                  }, null);
                  return (
                    <AntirrabicaComprobanteSection
                      imagenUrl={ultimaAntirrabica?.imagen_url || null}
                      busy={busyFicha}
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
                        setBusyFicha(true);
                        setFichaMsg("");
                        setFichaErr("");
                        try {
                          if (ultimaAntirrabica.origen === "tutor") {
                            if (!ultimaAntirrabica.tutor_id) {
                              throw new Error("No se pudo identificar al tutor de la vacuna.");
                            }
                            await actualizarVacunaTutor(
                              ultimaAntirrabica.tutor_id,
                              ultimaAntirrabica.id,
                              {
                                nombre: ultimaAntirrabica.nombre,
                                fecha: ultimaAntirrabica.fecha,
                                proxima_fecha: ultimaAntirrabica.proxima_fecha,
                                lote: ultimaAntirrabica.lote || null,
                                notas: ultimaAntirrabica.notas || null,
                                imagen_url,
                                imagen_modificado_por: actorClinica,
                              },
                            );
                          } else {
                            await actualizarVacuna(ultimaAntirrabica.id, {
                              nombre: ultimaAntirrabica.nombre,
                              fecha: ultimaAntirrabica.fecha,
                              proxima_fecha: ultimaAntirrabica.proxima_fecha,
                              lote: ultimaAntirrabica.lote || null,
                              notas: ultimaAntirrabica.notas || null,
                              veterinario_id: ultimaAntirrabica.veterinario_id || null,
                              imagen_url,
                              imagen_modificado_por: actorClinica,
                            });
                          }
                          setFichaMsg("Comprobante antirrábica actualizado.");
                          await reloadFicha({
                            parts: ["vacunas"],
                            waitSecondary: false,
                          });
                        } finally {
                          setBusyFicha(false);
                        }
                      }}
                    />
                  );
                })()}
                <CarnetVacunacionSection
                  items={archivos.filter((a) => a.tipo === TIPO_CARNET_VACUNACION)}
                  busy={busyFicha}
                  onUpload={async (files) => {
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      await crearArchivosDesdeFiles(clinicaId, {
                        paciente_id: paciente.id,
                        tipo: TIPO_CARNET_VACUNACION,
                        files,
                        creado_por: actorClinica,
                      });
                      setFichaMsg("Carnet de vacunación guardado.");
                      await reloadFicha({ parts: ["archivos"], waitSecondary: false });
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                  onDelete={async (item) => {
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      await eliminarArchivo(item.id);
                      setFichaMsg("Imagen del carnet eliminada.");
                      await reloadFicha({ parts: ["archivos"], waitSecondary: false });
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                />
              </div>

              <div className="space-y-3 border-t border-stone-300 pt-5">
                <h3 className="text-base font-semibold text-aguara-ink">
                  Desparasitaciones
                </h3>
                <DesparasitacionesCatalogoList
                  desparasitaciones={desparas}
                  formatDate={formatDate}
                  fieldClass={fieldClass}
                  primaryBtnClass={primaryBtnClass}
                  secondaryBtnClass={secondaryBtnClass}
                  busy={busyFicha}
                  vigenciaDias={vigenciaDesparasDias}
                  canUpdateDesparasitacion={() => true}
                  onGuardarVigencia={async (dias) => {
                    const saved = await guardarVigenciaDesparasitacion({
                      pacienteId: paciente.id,
                      mascotaId: paciente.mascota_chapita_id || null,
                      dias,
                    });
                    setVigenciaDesparasDias(saved);
                    setFichaMsg("Vigencia de desparasitación guardada.");
                  }}
                  onRegistrar={async ({ producto, tipo, fecha, proxima_fecha }) => {
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      const row = await crearDesparasitacion(clinicaId, {
                        paciente_id: paciente.id,
                        producto,
                        tipo: tipo || null,
                        fecha,
                        proxima_fecha,
                      });
                      await sincronizarRecordatorioDesparasitacion({
                        origen: "clinica",
                        clinicaId,
                        pacienteId: paciente.id,
                        clienteId:
                          paciente.cliente_id || paciente.clinica_clientes?.id || null,
                        desparasitacion: row || { producto, tipo },
                        proximaFecha: proxima_fecha,
                      });
                      setFichaMsg("Desparasitación y recordatorio actualizados.");
                      await reloadFicha({
                        parts: ["desparas", "recordatorios"],
                        waitSecondary: false,
                      });
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error
                          ? err.message
                          : "No se pudo agregar la desparasitación.",
                      );
                      throw err;
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                  onActualizarFecha={async (row, { fecha, proxima_fecha }) => {
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      const updated = await actualizarDesparasitacion(row.id, {
                        producto: row.producto,
                        tipo: row.tipo || null,
                        fecha,
                        proxima_fecha,
                      });
                      await sincronizarRecordatorioDesparasitacion({
                        origen: "clinica",
                        clinicaId,
                        pacienteId: paciente.id,
                        clienteId:
                          paciente.cliente_id || paciente.clinica_clientes?.id || null,
                        desparasitacion: updated || row,
                        proximaFecha: proxima_fecha,
                      });
                      setFichaMsg("Desparasitación y recordatorio actualizados.");
                      await reloadFicha({
                        parts: ["desparas", "recordatorios"],
                        waitSecondary: false,
                      });
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error
                          ? err.message
                          : "No se pudo actualizar la desparasitación.",
                      );
                      throw err;
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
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
                  disabled={loadingConsultas || !(consultas || []).length}
                  title="Descargar historial clínico en PDF"
                  onClick={() => {
                    setFichaErr("");
                    setShowPdfHistorialModal(true);
                  }}
                >
                  <IconDownload className="h-3.5 w-3.5" />
                  Descargar historial PDF
                </button>
              </div>
              <p className="mb-3 text-xs text-stone-500">
                {paciente.sin_permiso
                  ? "Sin permiso del tutor: solo se muestran las historias generadas en esta clínica."
                  : "Incluye historias de otras clínicas con el mismo identificador (solo lectura)."}
              </p>
              {loadingConsultas && !(consultas || []).length ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Cargando consultas…
                </p>
              ) : (
                <ConsultaHistorialTable
                  consultas={consultas}
                  archivos={archivos}
                  clinicaId={clinicaId}
                  emptyText="Sin consultas registradas."
                  hideMascota
                  onOpen={(c) => setSelectedConsultaId(c.id)}
                  onDownload={async (c) => {
                    setFichaErr("");
                    try {
                      await descargarConsulta(c);
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error
                          ? err.message
                          : "No se pudo descargar la historia clínica.",
                      );
                    }
                  }}
                  onDelete={readOnly ? null : handleEliminarConsulta}
                />
              )}
              {hcExportBusy ? (
                <p className="mt-2 text-xs text-stone-500">Preparando descarga…</p>
              ) : null}
            </div>
          ) : null}

          {fichaTab === "tratamientos" ? (
            <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
              <FichaColocacionCard
                key={`tratamiento-activo-${tratamientoCloseNonce}`}
                plain
                title="Tratamiento activo"
                scrollVisible={2}
                closeNonce={tratamientoCloseNonce}
                items={tratamientos}
                selected={tratamientoSel}
                onSelect={setTratamientoSel}
                emptyLabel="Sin tratamientos previos."
                optionLabel={(t) =>
                  `${t.titulo}${t.de_por_vida ? " · de por vida" : t.fecha_fin ? ` · hasta ${formatDate(t.fecha_fin)}` : ""}${
                    formatHorariosLabel(t.horarios) ? ` · ${formatHorariosLabel(t.horarios)}` : ""
                  }`
                }
                renderDetalle={(t) => {
                  const detalle = String(t.detalle || "")
                    .replace(/\bDosis:\s*/gi, "")
                    .replace(/\bTiempo:\s*/gi, "")
                    .replace(/\bIndicaciones:\s*/gi, "")
                    .trim();
                  return (
                    <div className="space-y-1 text-sm text-stone-700">
                      <p className="font-medium text-aguara-ink">
                        {t.titulo}
                        {t.activo === false ? (
                          <span className="ml-2 text-xs font-normal text-stone-400">Inactivo</span>
                        ) : null}
                      </p>
                      {detalle ? <p className="text-stone-600">{detalle}</p> : null}
                      <p className="text-[11px] text-stone-500">
                        Inicio {formatDate(t.fecha_inicio) || "—"}
                        {" · "}
                        {t.de_por_vida
                          ? "De por vida"
                          : `Fin ${formatDate(t.fecha_fin) || "—"}`}
                      </p>
                      {formatHorariosLabel(t.horarios) ? (
                        <p className="text-[11px] text-stone-500">
                          Horarios: {formatHorariosLabel(t.horarios)}
                        </p>
                      ) : null}
                    </div>
                  );
                }}
                form={
                  <form
                    className="space-y-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        !(await confirmGuardar(
                          `el tratamiento “${tratamientoForm.titulo.trim()}”`,
                        ))
                      ) {
                        return;
                      }
                      setBusyFicha(true);
                      setFichaMsg("");
                      setFichaErr("");
                      try {
                        const creado = await crearTratamiento(clinicaId, {
                          paciente_id: paciente.id,
                          ...tratamientoForm,
                          horarios: normalizeHorarios(tratamientoForm.horarios),
                        });
                        setTratamientoForm({
                          titulo: "",
                          detalle: "",
                          fecha_inicio: "",
                          fecha_fin: "",
                          de_por_vida: false,
                          horarios: [""],
                        });
                        if (creado?.id) {
                          setTratamientos((prev) => [
                            creado,
                            ...(prev || []).filter((t) => String(t.id) !== String(creado.id)),
                          ]);
                          setTratamientoSel(String(creado.id));
                        }
                        setFichaMsg("Tratamiento guardado.");
                        setTratamientoCloseNonce((n) => n + 1);
                        void reloadFicha({
                          parts: ["tratamientos"],
                          waitSecondary: false,
                        });
                      } catch (err) {
                        setFichaErr(
                          err instanceof Error
                            ? err.message
                            : "No se pudo guardar el tratamiento.",
                        );
                      } finally {
                        setBusyFicha(false);
                      }
                    }}
                  >
                    <input
                      required
                      placeholder="Nombre del tratamiento"
                      className={fieldClass}
                      value={tratamientoForm.titulo}
                      onChange={(e) =>
                        setTratamientoForm((v) => ({ ...v, titulo: e.target.value }))
                      }
                    />
                    <input
                      placeholder="Detalle / indicaciones"
                      className={fieldClass}
                      value={tratamientoForm.detalle}
                      onChange={(e) =>
                        setTratamientoForm((v) => ({ ...v, detalle: e.target.value }))
                      }
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block text-xs text-stone-500">
                        Fecha de inicio
                        <input
                          type="date"
                          className={`${fieldClass} mt-1`}
                          value={tratamientoForm.fecha_inicio}
                          onChange={(e) =>
                            setTratamientoForm((v) => ({
                              ...v,
                              fecha_inicio: e.target.value,
                            }))
                          }
                        />
                      </label>
                      {!tratamientoForm.de_por_vida ? (
                        <label className="block text-xs text-stone-500">
                          Fecha de fin
                          <input
                            type="date"
                            className={`${fieldClass} mt-1`}
                            value={tratamientoForm.fecha_fin}
                            onChange={(e) =>
                              setTratamientoForm((v) => ({
                                ...v,
                                fecha_fin: e.target.value,
                              }))
                            }
                          />
                        </label>
                      ) : null}
                    </div>
                    <MedicacionExtrasFields
                      fieldClass={fieldClass}
                      horarios={tratamientoForm.horarios}
                      onHorariosChange={(horarios) =>
                        setTratamientoForm((v) => ({ ...v, horarios }))
                      }
                      dePorVida={tratamientoForm.de_por_vida}
                      onDePorVidaChange={(de_por_vida) =>
                        setTratamientoForm((v) => ({
                          ...v,
                          de_por_vida,
                          fecha_fin: de_por_vida ? "" : v.fecha_fin,
                        }))
                      }
                      showFechaFin={false}
                    />
                    <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                      Guardar tratamiento
                    </button>
                  </form>
                }
              />

              <FichaColocacionCard
                key={`recordatorio-tutor-${recordatorioCloseNonce}`}
                plain
                title="Recordatorio tutor"
                scrollVisible={3}
                closeNonce={recordatorioCloseNonce}
                items={recordatorios}
                selected={recordatorioSel}
                onSelect={setRecordatorioSel}
                emptyLabel="Sin recordatorios previos."
                optionLabel={(r) =>
                  `${r.titulo}${
                    r.de_por_vida
                      ? " · de por vida"
                      : r.fecha_proxima
                        ? ` · ${formatDate(r.fecha_proxima)}`
                        : ""
                  }${formatHorariosLabel(r.horarios) ? ` · ${formatHorariosLabel(r.horarios)}` : ""}`
                }
                renderDetalle={(r) => (
                  <div className="space-y-1 text-sm text-stone-700">
                    <p className="font-medium text-aguara-ink">
                      {r.titulo}
                      {r.tipo ? (
                        <span className="ml-2 text-xs font-normal capitalize text-stone-400">
                          {r.tipo}
                        </span>
                      ) : null}
                      {r.activo === false ? (
                        <span className="ml-2 text-xs font-normal text-stone-400">Inactivo</span>
                      ) : null}
                    </p>
                    {r.detalle ? <p className="text-stone-600">{r.detalle}</p> : null}
                    <p className="text-[11px] text-stone-500">
                      {r.de_por_vida
                        ? "De por vida"
                        : formatDate(r.fecha_proxima) || "—"}
                    </p>
                    {formatHorariosLabel(r.horarios) ? (
                      <p className="text-[11px] text-stone-500">
                        Horarios: {formatHorariosLabel(r.horarios)}
                      </p>
                    ) : null}
                  </div>
                )}
                form={
                  <form
                    className="space-y-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        !(await confirmGuardar(
                          `el recordatorio “${recordatorioForm.titulo.trim()}”`,
                        ))
                      ) {
                        return;
                      }
                      setBusyFicha(true);
                      setFichaMsg("");
                      setFichaErr("");
                      try {
                        const creado = await crearRecordatorio(clinicaId, {
                          paciente_id: paciente.id,
                          cliente_id:
                            paciente.cliente_id || paciente.clinica_clientes?.id || null,
                          ...recordatorioForm,
                          horarios: normalizeHorarios(recordatorioForm.horarios),
                        });
                        setRecordatorioForm({
                          tipo: "medicacion",
                          titulo: "",
                          detalle: "",
                          fecha_proxima: "",
                          de_por_vida: false,
                          horarios: [""],
                        });
                        if (creado?.id) {
                          setRecordatorios((prev) => [
                            creado,
                            ...(prev || []).filter((r) => String(r.id) !== String(creado.id)),
                          ]);
                          setRecordatorioSel(String(creado.id));
                        }
                        setFichaMsg("Recordatorio cargado para el tutor.");
                        // Remount: cierra el formulario y deja visible el listado con scroll.
                        setRecordatorioCloseNonce((n) => n + 1);
                        void reloadFicha({
                          parts: ["recordatorios"],
                          waitSecondary: false,
                        });
                      } catch (err) {
                        setFichaErr(
                          err instanceof Error
                            ? err.message
                            : "No se pudo cargar el recordatorio.",
                        );
                      } finally {
                        setBusyFicha(false);
                      }
                    }}
                  >
                    <select
                      className={fieldClass}
                      value={recordatorioForm.tipo}
                      onChange={(e) =>
                        setRecordatorioForm((v) => ({ ...v, tipo: e.target.value }))
                      }
                    >
                      <option value="medicacion">Medicación</option>
                      <option value="control">Control</option>
                      <option value="vacuna">Vacuna</option>
                      <option value="otro">Otro</option>
                    </select>
                    <input
                      required
                      placeholder="Título"
                      className={fieldClass}
                      value={recordatorioForm.titulo}
                      onChange={(e) =>
                        setRecordatorioForm((v) => ({ ...v, titulo: e.target.value }))
                      }
                    />
                    <input
                      placeholder="Detalle / dosis"
                      className={fieldClass}
                      value={recordatorioForm.detalle}
                      onChange={(e) =>
                        setRecordatorioForm((v) => ({ ...v, detalle: e.target.value }))
                      }
                    />
                    {recordatorioForm.tipo === "medicacion" ? (
                      <MedicacionExtrasFields
                        fieldClass={fieldClass}
                        horarios={recordatorioForm.horarios}
                        onHorariosChange={(horarios) =>
                          setRecordatorioForm((v) => ({ ...v, horarios }))
                        }
                        dePorVida={recordatorioForm.de_por_vida}
                        onDePorVidaChange={(de_por_vida) =>
                          setRecordatorioForm((v) => ({
                            ...v,
                            de_por_vida,
                            fecha_proxima: de_por_vida ? "" : v.fecha_proxima,
                          }))
                        }
                        fechaFin={recordatorioForm.fecha_proxima}
                        onFechaFinChange={(fecha_proxima) =>
                          setRecordatorioForm((v) => ({ ...v, fecha_proxima }))
                        }
                        fechaFinLabel="Hasta / próxima fecha"
                      />
                    ) : (
                      <label className="block text-xs text-stone-500">
                        Fecha
                        <input
                          type="date"
                          className={`${fieldClass} mt-1`}
                          value={recordatorioForm.fecha_proxima}
                          onChange={(e) =>
                            setRecordatorioForm((v) => ({
                              ...v,
                              fecha_proxima: e.target.value,
                            }))
                          }
                        />
                      </label>
                    )}
                    <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                      Cargar para el tutor
                    </button>
                  </form>
                }
              />

              <FichaColocacionCard
                plain
                title="Archivo"
                scrollVisible={4}
                items={archivos.filter((a) => a.tipo !== TIPO_CARNET_VACUNACION)}
                selected={archivoSel}
                onSelect={setArchivoSel}
                emptyLabel="Sin archivos previos."
                optionLabel={(a) => {
                  const nombre = etiquetaNombreArchivo(a, paciente.nombre);
                  const fecha = formatDate(a.creado_en, "");
                  return fecha ? `${nombre} · ${fecha}` : nombre;
                }}
                renderDetalle={(a) => {
                  const fecha = formatDate(a.creado_en, "");
                  return (
                    <div className="text-sm text-stone-700">
                      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <a
                          href={a.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-aguara-orange hover:underline"
                        >
                          {etiquetaNombreArchivo(a, paciente.nombre)}
                        </a>
                        {fecha ? (
                          <span className="text-[11px] tabular-nums text-stone-500">{fecha}</span>
                        ) : null}
                      </p>
                    </div>
                  );
                }}
                form={
                  <form
                    className="space-y-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const files = archivoForm.files || [];
                      if (!files.length) {
                        setFichaErr("Seleccioná al menos un archivo del ordenador.");
                        return;
                      }
                      const label =
                        files.length === 1
                          ? `el archivo “${files[0].name}”`
                          : `los ${files.length} archivos seleccionados`;
                      if (!(await confirmGuardar(label))) return;
                      setBusyFicha(true);
                      setFichaMsg("");
                      setFichaErr("");
                      try {
                        await crearArchivosDesdeFiles(clinicaId, {
                          paciente_id: paciente.id,
                          consulta_id: null,
                          tipo: archivoForm.tipo,
                          files,
                        });
                        setArchivoForm({ tipo: "estudio", files: [] });
                        if (archivoInputRef.current) archivoInputRef.current.value = "";
                        setFichaMsg(
                          files.length === 1
                            ? "Archivo adjuntado."
                            : `${files.length} archivos adjuntados.`,
                        );
                        await reloadFicha({ parts: ["archivos"], waitSecondary: false });
                      } catch (err) {
                        setFichaErr(
                          err instanceof Error
                            ? err.message
                            : "No se pudo adjuntar el archivo.",
                        );
                      } finally {
                        setBusyFicha(false);
                      }
                    }}
                  >
                    <select
                      className={fieldClass}
                      value={archivoForm.tipo}
                      onChange={(e) =>
                        setArchivoForm((v) => ({ ...v, tipo: e.target.value }))
                      }
                    >
                      <option value="estudio">Estudio</option>
                      <option value="foto">Foto</option>
                      <option value="lab">Laboratorio</option>
                      <option value="otro">Otro</option>
                    </select>
                    <label className="block text-xs text-stone-500">
                      Archivos del ordenador
                      <input
                        ref={archivoInputRef}
                        required
                        type="file"
                        multiple
                        className={`${fieldClass} mt-1`}
                        onChange={(e) =>
                          setArchivoForm((v) => ({
                            ...v,
                            files: Array.from(e.target.files || []),
                          }))
                        }
                      />
                    </label>
                    {archivoForm.files?.length ? (
                      <ul className="space-y-1 text-xs text-stone-600">
                        {archivoForm.files.map((f) => (
                          <li key={`${f.name}-${f.size}-${f.lastModified}`}>
                            {f.name} · {(f.size / 1024).toFixed(0)} KB
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                      {archivoForm.files?.length > 1 ? "Adjuntar archivos" : "Adjuntar"}
                    </button>
                    <p className="text-xs text-stone-400">
                      Podés elegir varios (PDF, imágenes, Word, etc.). Máx. 20 MB c/u.
                    </p>
                  </form>
                }
              />
            </div>
          ) : null}
        </div>
      </div>

      <PanelModal
        open={Boolean(selectedConsultaId)}
        size="xl"
        title={
          consultaModal?.clinica_pacientes?.nombre ||
          paciente?.nombre ||
          "Historia clínica"
        }
        onClose={() => {
          setSelectedConsultaId(null);
          setAutoOpenDoc(null);
        }}
      >
        {selectedConsultaId ? (
          <DetalleConsulta
            key={selectedConsultaId}
            clinicaId={clinicaId}
            consultaId={selectedConsultaId}
            vets={vets}
            hideBack
            readOnly={readOnly}
            autoOpenDoc={autoOpenDoc}
            onAutoOpenDocConsumed={() => setAutoOpenDoc(null)}
            onBack={() => {
              setSelectedConsultaId(null);
              setAutoOpenDoc(null);
            }}
            onDeleted={(deleted) => {
              const id = deleted?.id || selectedConsultaId;
              setConsultas((prev) =>
                (prev || []).filter((row) => String(row.id) !== String(id)),
              );
              setArchivos((prev) =>
                (prev || []).filter((row) => String(row.consulta_id) !== String(id)),
              );
              setSelectedConsultaId(null);
              setAutoOpenDoc(null);
              void reloadFicha({ parts: ["consultas", "archivos"], waitSecondary: false });
            }}
            onChanged={async (saved) => {
              if (saved?.id) {
                setConsultas((prev) =>
                  (prev || []).map((c) =>
                    String(c.id) === String(saved.id) ? { ...c, ...saved } : c,
                  ),
                );
              }
              void reloadFicha({ parts: ["consultas", "archivos"], waitSecondary: false });
            }}
          />
        ) : null}
      </PanelModal>
      <DescargarHistorialHcModal
        open={showPdfHistorialModal}
        onClose={() => setShowPdfHistorialModal(false)}
        consultas={consultas || []}
        mascotaNombre={paciente?.nombre || "Mascota"}
        tutorNombre={paciente?.clinica_clientes?.nombre_completo || ""}
        onError={(msg) => setFichaErr(msg)}
      />
      {hcExportHost}
    </div>
  );
}

const fichaAccionBtnClass =
  "inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 text-[11px] font-medium text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419]";

const fichaAgregarBtnClass =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF1E8] text-lg font-medium leading-none text-[#F26419] transition hover:bg-[#ffe4d1]";

function FichaColocacionCard({
  title,
  items,
  selected,
  onSelect,
  optionLabel,
  renderDetalle,
  form,
  emptyLabel,
  plain = false,
  /** Si > 0: lista todos los ítems con scroll; altura ≈ N filas visibles. */
  scrollVisible = 0,
  /** Incrementar tras guardar para forzar el cierre del formulario. */
  closeNonce = 0,
}) {
  const [agregando, setAgregando] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const itemsLenRef = useRef(items.length);
  const modoScroll = Number(scrollVisible) > 0;

  // Tras guardar un ítem nuevo, cerrar el formulario.
  useEffect(() => {
    if (agregando && items.length > itemsLenRef.current) {
      setAgregando(false);
      setHistorialAbierto(false);
      if (items[0]?.id) onSelect(String(items[0].id));
    }
    itemsLenRef.current = items.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  useEffect(() => {
    if (!closeNonce) return;
    setAgregando(false);
    setHistorialAbierto(false);
    if (items[0]?.id) onSelect(String(items[0].id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeNonce]);

  const ultimo = items[0] || null;
  const anteriores = items.slice(1);
  const selectedItem =
    selected && selected !== FICHA_NUEVO
      ? items.find((item) => String(item.id) === String(selected)) || ultimo
      : ultimo;
  const mostrandoAnterior =
    Boolean(selectedItem) &&
    Boolean(ultimo) &&
    String(selectedItem.id) !== String(ultimo.id);

  return (
    <div className={plain ? "space-y-3" : `${cardClass} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <h3 className="text-sm font-semibold text-aguara-ink">{title}</h3>
          {items.length > 0 ? (
            <span className="text-[11px] tabular-nums text-stone-400">{items.length}</span>
          ) : null}
        </div>
        {agregando ? (
          <button
            type="button"
            className={fichaAccionBtnClass}
            onClick={() => {
              setAgregando(false);
              if (ultimo?.id) onSelect(String(ultimo.id));
            }}
          >
            Cerrar
          </button>
        ) : (
          <button
            type="button"
            className={fichaAgregarBtnClass}
            aria-label="Agregar"
            title="Agregar"
            onClick={() => {
              setAgregando(true);
              setHistorialAbierto(false);
              onSelect(FICHA_NUEVO);
            }}
          >
            +
          </button>
        )}
      </div>

      {!agregando ? (
        ultimo ? (
          modoScroll ? (
            <ul
              className="divide-y divide-stone-100 overflow-y-auto overscroll-contain border-y border-stone-100"
              style={{ maxHeight: `${Number(scrollVisible) * 4.25}rem` }}
            >
              {items.map((item) => (
                <li key={item.id} className="py-2.5 text-sm text-stone-700">
                  {renderDetalle(item)}
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-2 border-y border-stone-100 py-1">
              <div className="py-2 text-sm text-stone-700">
                {renderDetalle(mostrandoAnterior ? selectedItem : ultimo)}
                {mostrandoAnterior ? (
                  <button
                    type="button"
                    className={`${fichaAccionBtnClass} mt-2 px-0`}
                    onClick={() => {
                      onSelect(String(ultimo.id));
                      setHistorialAbierto(false);
                    }}
                  >
                    Volver al último
                  </button>
                ) : null}
              </div>
              {anteriores.length > 0 ? (
                <div className="border-t border-stone-100 py-2">
                  <button
                    type="button"
                    className={fichaAccionBtnClass}
                    aria-expanded={historialAbierto}
                    onClick={() => setHistorialAbierto((v) => !v)}
                  >
                    {historialAbierto ? "Ocultar" : "Ver"} {anteriores.length} registro
                    {anteriores.length === 1 ? "" : "s"} anterior
                    {anteriores.length === 1 ? "" : "es"}
                  </button>
                  {historialAbierto ? (
                    <ul className="mt-2 divide-y divide-stone-100">
                      {anteriores.map((item) => {
                        const activo = String(selectedItem?.id) === String(item.id);
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              className={`w-full py-2.5 text-left transition hover:bg-[#FFF1E8]/60 ${
                                activo ? "bg-[#FFF1E8]/40" : ""
                              }`}
                              onClick={() => onSelect(String(item.id))}
                            >
                              {typeof optionLabel === "function" ? (
                                <p className="text-sm text-stone-700">{optionLabel(item)}</p>
                              ) : (
                                renderDetalle(item)
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        ) : (
          <p className="text-sm text-stone-500">{emptyLabel}</p>
        )
      ) : (
        <div className="space-y-2 border-t border-stone-100 pt-3">
          {form}
        </div>
      )}
    </div>
  );
}
