"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  cardClass,
  Field,
  fieldClass,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import ClienteSearchField from "@/components/clinica/ClienteSearchField";
import { ConsultaHistorialTable } from "@/components/hc/ConsultaHistorialTable";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import RegistrarClienteMascotaPanel from "@/components/clinica/RegistrarClienteMascotaPanel";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import {
  IconCalendar,
  IconDownload,
  IconEdit,
  IconFile,
  IconFileEdit,
  IconList,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUser,
} from "@/components/panel/icons";
import {
  PanelBadge,
  PanelEmpty,
  PanelModal,
  PanelPageHeader,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import { IconArrowLeft } from "@/components/shared/BackButton";
import HelpHint from "@/components/shared/HelpHint";
import MascotaRegistroFields, {
  emptyPetFormConCabecera,
  especieParaGuardar,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import { normalizeHorarios } from "@/components/mascotas/MedicacionExtrasFields";
import DocumentoPreviewFit from "@/components/clinica/DocumentoPreviewFit";
import EditarPedidoEstudioModal from "@/components/clinica/EditarPedidoEstudioModal";
import EditarRecetaModal from "@/components/clinica/EditarRecetaModal";
import HistoriasMobile from "@/components/clinica/HistoriasMobile";
import PedidoEstudioDocumento from "@/components/clinica/PedidoEstudioDocumento";
import RecetaDocumento, { exportRecetaJpeg } from "@/components/clinica/RecetaDocumento";
import useHcJpegExport from "@/components/clinica/useHcJpegExport";
import useRecetaConsulta from "@/components/clinica/useRecetaConsulta";
import { recetaConfigDeClinica } from "@/lib/chapitas/recetaConfig";
import { descargarBlobLocal } from "@/lib/chapitas/downloadFile";
import {
  emptyHcMedItem,
  formatHcMedicacionDisplay,
  formatHcMedicacionLines,
  parseHcMedicacion,
  serializeHcMedicacion,
} from "@/lib/chapitas/hcMedicacion";
import {
  emptyPedidoEstudioItem,
  parsePedidosEstudio,
  serializePedidosEstudio,
} from "@/lib/chapitas/pedidoEstudio";
import {
  actualizarConsulta,
  cerrarConsulta,
  consultaPendienteCompletar,
  consultaCerrada,
  estadoConsultaClinica,
  verificarCierreConsultaDisponible,
  crearArchivosDesdeFiles,
  crearConsulta,
  crearPaciente,
  eliminarConsulta,
  listarArchivos,
  listarArchivosPorConsultaIds,
  addDaysISO,
  listarClientes,
  listarConsultas,
  listarPacientes,
  listarVeterinarios,
  obtenerCliente,
  obtenerConsulta,
  obtenerPaciente,
} from "@/lib/chapitas/clinicaOps";
import { obtenerClinica } from "@/lib/chapitas/clinicas";
import { crearTratamiento } from "@/lib/chapitas/mascotaPerfil";
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from "@/lib/chapitas/mascotasTutor";
import { usePanelShellMode } from "@/lib/chapitas/usePanelShellMode";
import { usePanelView } from "@/context/PanelViewContext";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { formatDate, parseAppDate } from "@/lib/dateFormat";

const HIST_TABS = [
  { id: "todos", label: "Todas" },
  { id: "borradores", label: "Borrador" },
  { id: "cerradas", label: "Cerradas" },
];

const FECHA_TABS = [
  { id: "todos", label: "Todos", Icon: IconList },
  { id: "hoy", label: "Hoy", Icon: IconCalendar },
  { id: "semana", label: "Esta semana", Icon: IconCalendar },
];

/** Altura aprox. de ~10 filas; el resto se ve con scroll vertical. */
const LISTA_SCROLL_CLASS =
  "max-h-[42rem] overflow-y-auto overscroll-contain pr-1";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toDateKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function startOfWeekMonday(date = new Date()) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function consultaDateKey(consulta) {
  const d = parseAppDate(consulta?.fecha);
  return d ? toDateKey(d) : "";
}

export default function HistoriasSection({
  clinicaId,
  focusConsultaId = null,
  focusConsultaModo = null,
  onFocusConsultaConsumed,
  onOpenPaciente,
  readOnly = false,
  isActive = true,
}) {
  const [consultas, setConsultas] = useState([]);
  const [archivos, setArchivos] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [vets, setVets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [tab, setTab] = useState("todos");
  /** todos | hoy | semana — por defecto solo el día. */
  const [vistaFecha, setVistaFecha] = useState("hoy");
  const [diaActivo, setDiaActivo] = useState(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  });
  const [selectedId, setSelectedId] = useState(null);
  const [nuevoOpen, setNuevoOpen] = useState(false);
  const [avisoDetalle, setAvisoDetalle] = useState(null);
  const [startEditingDetalle, setStartEditingDetalle] = useState(false);
  const [detalleKey, setDetalleKey] = useState(0);
  const {
    descargarConsulta,
    hcExportHost,
    hcExportBusy,
  } = useHcJpegExport(clinicaId);
  const { vista } = usePanelView();
  const { useMobileShell } = usePanelShellMode(vista);

  const loadCatalogos = useCallback(async () => {
    const [p, cl, v] = await Promise.all([
      listarPacientes(clinicaId),
      listarClientes(clinicaId),
      listarVeterinarios(clinicaId),
    ]);
    setPacientes(p || []);
    setClientes(cl || []);
    setVets(v || []);
  }, [clinicaId]);

  const loadConsultas = useCallback(async () => {
    const c = await listarConsultas(clinicaId);
    setConsultas(c || []);
    const archivosRows = await listarArchivosPorConsultaIds((c || []).map((row) => row.id));
    setArchivos(archivosRows || []);
    return c || [];
  }, [clinicaId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadCatalogos(), loadConsultas()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las historias.");
    } finally {
      setLoading(false);
    }
  }, [loadCatalogos, loadConsultas]);

  function mergeConsultaEnLista(saved) {
    if (!saved?.id) return;
    setConsultas((prev) => {
      const id = String(saved.id);
      const idx = (prev || []).findIndex((row) => String(row.id) === id);
      if (idx < 0) return [saved, ...(prev || [])];
      const next = [...prev];
      next[idx] = { ...next[idx], ...saved };
      return next;
    });
  }

  useEffect(() => {
    load();
  }, [load]);

  const wasActiveRef = useRef(isActive);
  useEffect(() => {
    if (isActive && !wasActiveRef.current) void loadConsultas().catch(() => {});
    wasActiveRef.current = isActive;
  }, [isActive, loadConsultas]);

  useEffect(() => {
    if (!focusConsultaId) return;
    let cancelled = false;
    const soloVer = focusConsultaModo === "ver";
    setTab(soloVer ? "todos" : "borradores");
    setVistaFecha("todos");
    setAvisoDetalle(null);
    setStartEditingDetalle(soloVer ? "auto" : true);
    if (soloVer) setDetalleKey((k) => k + 1);
    setSelectedId(focusConsultaId);
    const yaEsta = consultas.some((c) => String(c.id) === String(focusConsultaId));
    if (yaEsta) {
      onFocusConsultaConsumed?.();
      return undefined;
    }
    void loadConsultas()
      .catch(() => {})
      .finally(() => {
        if (!cancelled) onFocusConsultaConsumed?.();
      });
    return () => {
      cancelled = true;
    };
    // Solo reaccionar al id entrante (evitar re-disparos por callbacks inline).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusConsultaId]);

  const weekStart = useMemo(() => startOfWeekMonday(diaActivo), [diaActivo]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i)),
    [weekStart],
  );

  const fechaLabel = useMemo(() => {
    if (vistaFecha === "hoy") return formatDate(diaActivo).slice(0, 5);
    const from = weekDays[0];
    const to = weekDays[6];
    return `${formatDate(from).slice(0, 5)} – ${formatDate(to).slice(0, 5)}`;
  }, [vistaFecha, diaActivo, weekDays]);

  const porFecha = useMemo(() => {
    if (vistaFecha === "todos") return consultas;
    if (vistaFecha === "hoy") {
      const key = toDateKey(diaActivo);
      return consultas.filter((c) => consultaDateKey(c) === key);
    }
    const keys = new Set(weekDays.map((d) => toDateKey(d)));
    return consultas.filter((c) => keys.has(consultaDateKey(c)));
  }, [consultas, vistaFecha, diaActivo, weekDays]);

  const borradores = useMemo(
    () => porFecha.filter((c) => !consultaCerrada(c)),
    [porFecha],
  );
  const cerradas = useMemo(() => porFecha.filter((c) => consultaCerrada(c)), [porFecha]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return [...porFecha]
      .filter((c) => {
        const estado = estadoConsultaClinica(c, clinicaId);
        if (tab === "borradores" && estado.key !== "borrador") return false;
        if (tab === "cerradas" && estado.key !== "cerrada") return false;
        if (!q) return true;
        const haystack = [
          c.clinica_pacientes?.nombre,
          c.clinica_pacientes?.especie,
          c.clinica_pacientes?.raza,
          c.motivo,
          c.diagnostico,
          c.clinica_veterinarios?.nombre,
          c.firmado_por,
          c.clinicas?.nombre,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const da = a.fecha ? new Date(a.fecha).getTime() : 0;
        const db = b.fecha ? new Date(b.fecha).getTime() : 0;
        return db - da;
      });
  }, [porFecha, busqueda, tab, clinicaId]);

  const selected = useMemo(
    () => consultas.find((c) => c.id === selectedId) || null,
    [consultas, selectedId],
  );

  const tabCounts = {
    todos: porFecha.length,
    borradores: borradores.length,
    cerradas: cerradas.length,
  };

  function shiftFecha(dir) {
    const step = vistaFecha === "semana" ? 7 : 1;
    setDiaActivo((prev) => addDaysISO(prev, dir * step));
    if (vistaFecha === "todos") setVistaFecha("hoy");
  }

  function setVistaFechaTab(id) {
    setVistaFecha(id);
    if (id === "hoy" || id === "semana") {
      const hoy = new Date();
      hoy.setHours(12, 0, 0, 0);
      setDiaActivo(hoy);
    }
  }

  function closeDetalle() {
    setSelectedId(null);
    setAvisoDetalle(null);
    setStartEditingDetalle(false);
  }

  usePanelNestedView(isActive && Boolean(selectedId), () => {
    if (!selectedId) return false;
    closeDetalle();
    return true;
  });

  function openConsulta(c) {
    const estado = estadoConsultaClinica(c, clinicaId);
    setStartEditingDetalle(Boolean(estado.pendiente && estado.propia));
    setSelectedId(c.id);
  }

  async function handleDescargarConsulta(c) {
    if (hcExportBusy) return;
    setError("");
    try {
      await descargarConsulta(c);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo descargar la historia clínica.",
      );
    }
  }

  function elegirDia(dia) {
    setDiaActivo(dia);
    setVistaFecha("hoy");
  }

  async function handleEliminarConsulta(c) {
    if (readOnly || !c?.id) return;
    if (c.clinica_id && c.clinica_id !== clinicaId) return;
    if (!(await confirmEliminar(detalleEliminarHistoria(c)))) return;
    setError("");
    try {
      await eliminarConsulta(c.id, { clinicaId });
      if (String(selectedId) === String(c.id)) closeDetalle();
      setConsultas((prev) => (prev || []).filter((row) => String(row.id) !== String(c.id)));
      setArchivos((prev) =>
        (prev || []).filter((row) => String(row.consulta_id) !== String(c.id)),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo eliminar la historia clínica.",
      );
    }
  }

  const emptyMessage =
    consultas.length === 0
      ? "Todavía no hay historias clínicas. Creá la primera con +."
      : vistaFecha === "hoy"
        ? "No hay historias clínicas en este día."
        : "No hay resultados con los filtros actuales.";

  return (
    <div className="space-y-5">
      {useMobileShell ? (
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
          Historias clínicas
          <IconFile className="h-5 w-5 text-[#f37021]" />
        </h1>
      ) : (
        <PanelPageHeader
          title="Historias clínicas"
          subtitle="Diagnósticos, evolución y documentación"
        />
      )}
      {readOnly ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Modo solo lectura: podés consultar, pero no crear ni modificar.
        </p>
      ) : null}

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      {useMobileShell ? (
        <HistoriasMobile
          clinicaId={clinicaId}
          consultas={filtrados}
          archivos={archivos}
          loading={loading}
          emptyMessage={emptyMessage}
          readOnly={readOnly}
          busqueda={busqueda}
          onBusqueda={setBusqueda}
          tab={tab}
          tabCounts={tabCounts}
          onTab={setTab}
          vistaFecha={vistaFecha}
          diaActivo={diaActivo}
          fechaLabel={fechaLabel}
          onVistaFecha={setVistaFechaTab}
          onShiftFecha={shiftFecha}
          onPickDay={elegirDia}
          onNueva={() => setNuevoOpen(true)}
          onOpen={openConsulta}
          onDownload={handleDescargarConsulta}
          onDelete={readOnly ? null : handleEliminarConsulta}
        />
      ) : (
      <>
      <div className="flex flex-nowrap items-center gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:gap-3 sm:p-3">
        <div className="flex shrink-0 items-center gap-1">
          {FECHA_TABS.map(({ id, label, Icon }) => {
            const active = vistaFecha === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setVistaFechaTab(id)}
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
            aria-label={vistaFecha === "semana" ? "Semana anterior" : "Día anterior"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            onClick={() => shiftFecha(-1)}
          >
            ←
          </button>
          <p className="min-w-[4.5rem] text-center text-sm font-medium tabular-nums text-slate-700">
            {fechaLabel}
          </p>
          <button
            type="button"
            aria-label={vistaFecha === "semana" ? "Semana siguiente" : "Día siguiente"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            onClick={() => shiftFecha(1)}
          >
            →
          </button>
        </div>

        <label className="relative w-36 shrink-0 sm:w-44">
          <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">
            <IconSearch className="h-4 w-4" />
          </span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar…"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#f37021]/50 focus:ring-4 focus:ring-[#f37021]/10"
          />
        </label>

        {readOnly ? null : (
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f37021] text-white shadow-sm transition hover:bg-[#d85a12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f37021]"
            aria-label="Nueva historia clínica"
            title="Nueva historia clínica"
            onClick={() => setNuevoOpen(true)}
          >
            <IconPlus className="h-5 w-5" />
          </button>
        )}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div
          className="-mx-1 flex gap-0.5 overflow-x-auto border-b border-slate-100 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Filtro de historiales"
        >
          {HIST_TABS.map((item) => {
            const active = tab === item.id;
            const count = tabCounts[item.id] || 0;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] shrink-0 px-3 py-2.5 text-sm font-medium transition sm:px-4 ${
                  active
                    ? "border-b-2 border-[#f37021] text-[#f37021]"
                    : "border-b-2 border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {item.label}
                <span
                  className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Cargando historiales…</p>
          ) : filtrados.length === 0 ? (
            <PanelEmpty message={emptyMessage} />
          ) : (
            <div className="-mx-4 sm:-mx-5">
              <ConsultaHistorialTable
                consultas={filtrados}
                archivos={archivos}
                clinicaId={clinicaId}
                scrollClassName={LISTA_SCROLL_CLASS}
                onOpen={openConsulta}
                onDownload={handleDescargarConsulta}
                onDelete={readOnly ? null : handleEliminarConsulta}
              />
            </div>
          )}
        </div>
      </section>
      </>
      )}

      <PanelModal
        open={nuevoOpen}
        size="lg"
        title="Nueva historia clínica"
        onClose={() => setNuevoOpen(false)}
      >
        <ConsultaForm
          clinicaId={clinicaId}
          pacientes={pacientes}
          clientes={clientes}
          vets={vets}
          embedded
          hideTitle
          onPacientesChange={setPacientes}
          onClientesChange={setClientes}
          onSaved={async (saved, meta) => {
            setNuevoOpen(false);
            mergeConsultaEnLista(saved);
            if (saved?.id) {
              setSelectedId(saved.id);
              setAvisoDetalle(meta || null);
            }
            void loadConsultas();
          }}
          onCancel={() => setNuevoOpen(false)}
        />
      </PanelModal>

      <PanelModal
        open={Boolean(selectedId)}
        size="xl"
        title={selected?.clinica_pacientes?.nombre || "Historia clínica"}
        onClose={closeDetalle}
      >
        {selectedId ? (
          <DetalleConsulta
            key={`${selectedId}-${detalleKey}`}
            clinicaId={clinicaId}
            consultaId={selectedId}
            vets={vets}
            hideBack
            readOnly={readOnly}
            onBack={closeDetalle}
            startEditing={readOnly ? false : startEditingDetalle}
            aviso={avisoDetalle}
            onOpenPaciente={onOpenPaciente}
            onDeleted={(deleted) => {
              const id = deleted?.id || selectedId;
              setConsultas((prev) =>
                (prev || []).filter((row) => String(row.id) !== String(id)),
              );
              setArchivos((prev) =>
                (prev || []).filter((row) => String(row.consulta_id) !== String(id)),
              );
              closeDetalle();
              void loadConsultas();
            }}
            onChanged={async (saved) => {
              setStartEditingDetalle(false);
              if (saved?.id) mergeConsultaEnLista(saved);
              void loadConsultas();
            }}
          />
        ) : null}
      </PanelModal>

      {hcExportHost}
    </div>
  );
}
function etiquetaMascota(p) {
  const especie = p?.especie ? ` · ${p.especie}` : "";
  const raza = p?.raza ? ` · ${p.raza}` : "";
  return `${p.nombre || "Mascota"}${especie}${raza}`;
}

const EMPTY_LIST = [];

export function detalleEliminarHistoria(consulta) {
  const mascota =
    consulta?.clinica_pacientes?.nombre ||
    consulta?.mascota_nombre ||
    "la mascota";
  const motivo = String(consulta?.motivo || "").trim();
  return motivo
    ? `la historia clínica “${motivo}” de ${mascota}`
    : `la historia clínica de ${mascota}`;
}

export function mensajeDocumentosConsulta(meta) {
  if (meta?.docsError) {
    const estado = meta.finalizada ? "firmada" : "guardada";
    return `Historia clínica ${estado}, pero no se pudieron descargar los documentos: ${meta.docsError}`;
  }
  if (meta?.cerrada) {
    return meta.generados
      ? "Consulta cerrada. Se actualizaron y descargaron los documentos modificados."
      : "Consulta cerrada.";
  }
  if (meta?.finalizada) {
    return meta.generados
      ? "Historia clínica firmada y documentos descargados."
      : "Historia clínica firmada.";
  }
  if (meta?.generados) {
    return meta.yaCerrada
      ? "Cambios guardados y documentos actualizados."
      : "Borrador guardado y documentos descargados.";
  }
  return "";
}

export function ConsultaForm({
  clinicaId,
  pacientes = EMPTY_LIST,
  clientes = EMPTY_LIST,
  vets,
  onSaved,
  onCancel,
  onPacientesChange,
  onClientesChange,
  initial,
  lockPaciente = false,
  embedded = false,
  hideTitle = false,
}) {
  const pacienteInicial = pacientes.find((p) => p.id === initial?.paciente_id);
  const [clienteId, setClienteId] = useState(
    initial?.cliente_id || pacienteInicial?.cliente_id || "",
  );
  const [pacientesLocal, setPacientesLocal] = useState(pacientes);
  const [clientesLocal, setClientesLocal] = useState(clientes);
  const [form, setForm] = useState({
    paciente_id: initial?.paciente_id || "",
    veterinario_id: initial?.veterinario_id || "",
    motivo: initial?.motivo || "",
    anamnesis: initial?.anamnesis || "",
    examen_fisico: initial?.examen_fisico || "",
    diagnostico: initial?.diagnostico || "",
    tratamiento: initial?.tratamiento || "",
    peso: initial?.peso ?? "",
    temperatura: initial?.temperatura ?? "",
    tllc: initial?.tllc ?? "",
    fc: initial?.fc ?? "",
    fr: initial?.fr ?? "",
    observaciones: initial?.observaciones || "",
    incluir_diagnostico_receta: Boolean(initial?.incluir_diagnostico_receta),
    incluir_uso_veterinario_receta: Boolean(initial?.incluir_uso_veterinario_receta),
    agregar_pedido_estudio: Boolean(initial?.agregar_pedido_estudio),
  });
  const [medItems, setMedItems] = useState(() => parseHcMedicacion(initial?.medicacion));
  const [pedidoItems, setPedidoItems] = useState(() => {
    const parsed = parsePedidosEstudio(initial);
    return parsed.length ? parsed : [emptyPedidoEstudioItem()];
  });
  const [saving, setSaving] = useState(false);
  const [accion, setAccion] = useState("guardar");
  const { generarDocumentos, cerrarConDocumentos, recetaHost, recetaBusyId } =
    useRecetaConsulta(clinicaId);
  const puedeCerrar = Boolean(initial?.cerrada && initial?.pendiente_cierre);
  const [error, setError] = useState("");
  const [showNuevoCliente, setShowNuevoCliente] = useState(false);
  const [showNuevaMascota, setShowNuevaMascota] = useState(false);
  const [petForm, setPetForm] = useState(() => emptyPetFormConCabecera(clinicaId));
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

  function clearFoto() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setFoto(null);
    setPreview(null);
  }

  function handlePhoto(event) {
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
    prepareMascotaPhotoFile(file)
      .then((prepared) => {
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        const url = URL.createObjectURL(prepared);
        previewRef.current = url;
        setFoto(prepared);
        setPreview(url);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
        event.target.value = "";
      });
  }

  useEffect(() => {
    setPetForm((f) =>
      f.clinica_cabecera_id === clinicaId ? f : { ...f, clinica_cabecera_id: clinicaId || "" },
    );
  }, [clinicaId]);

  useEffect(() => {
    setPacientesLocal(pacientes);
  }, [pacientes]);

  useEffect(() => {
    setClientesLocal(clientes);
  }, [clientes]);

  const clientesOpts = useMemo(() => {
    if (clientesLocal?.length) {
      return [...clientesLocal].sort((a, b) =>
        String(a.nombre_completo || "").localeCompare(String(b.nombre_completo || ""), "es"),
      );
    }
    const map = new Map();
    for (const p of pacientesLocal || []) {
      const id = p.cliente_id || p.clinica_clientes?.id;
      if (!id || map.has(id)) continue;
      map.set(id, {
        id,
        nombre_completo:
          p.clinica_clientes?.nombre_completo || p.cliente_nombre || "Cliente sin nombre",
      });
    }
    return [...map.values()].sort((a, b) =>
      String(a.nombre_completo).localeCompare(String(b.nombre_completo), "es"),
    );
  }, [clientesLocal, pacientesLocal]);

  const mascotasDelCliente = useMemo(() => {
    if (!clienteId) return [];
    return (pacientesLocal || []).filter(
      (p) => (p.cliente_id || p.clinica_clientes?.id) === clienteId,
    );
  }, [pacientesLocal, clienteId]);

  function handleClienteMascotaCreado({ cliente, paciente }) {
    const nextClientes = [cliente, ...clientesLocal.filter((c) => c.id !== cliente.id)];
    setClientesLocal(nextClientes);
    onClientesChange?.(nextClientes);
    const nextPacientes = [paciente, ...pacientesLocal.filter((p) => p.id !== paciente.id)];
    setPacientesLocal(nextPacientes);
    onPacientesChange?.(nextPacientes);
    setClienteId(cliente.id);
    setForm((f) => ({ ...f, paciente_id: paciente.id }));
    setShowNuevoCliente(false);
    setShowNuevaMascota(false);
    setError("");
  }

  async function handleCrearMascota(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!clienteId) {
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
        cliente_id: clienteId,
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
      setForm((f) => ({ ...f, paciente_id: creado.id }));
      setShowNuevaMascota(false);
      setPetForm(emptyPetFormConCabecera(clinicaId));
      clearFoto();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la mascota.");
    } finally {
      setSavingPet(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (showNuevoCliente) {
      setError("Guardá el cliente nuevo (o cancelá) antes de continuar.");
      return;
    }
    if (showNuevaMascota) {
      setError("Guardá la nueva mascota (o cancelá) antes de continuar.");
      return;
    }
    if (!clienteId) {
      setError("Elegí el cliente.");
      return;
    }
    if (!form.paciente_id) {
      setError("Elegí una mascota del cliente (o creá una nueva).");
      return;
    }
    if (form.agregar_pedido_estudio) {
      const pedidosOk = pedidoItems.filter((p) => String(p.texto || "").trim());
      if (!pedidosOk.length) {
        setError("Redactá al menos un pedido de estudio.");
        return;
      }
    }
    if (saving) return;
    const action = event.nativeEvent?.submitter?.dataset?.action || "guardar";
    const quiereFinalizar = action === "firmar" && !initial?.cerrada;
    const quiereCerrar = action === "cerrar" && puedeCerrar;
    setAccion(action);
    if (quiereFinalizar) {
      const vet = (vets || []).find((v) => v.id === form.veterinario_id);
      if (!form.veterinario_id || !vet) {
        setError("Elegí el veterinario para firmar la historia clínica.");
        return;
      }
      if (!vet.firma_digital) {
        setError(
          "Ese veterinario no tiene firma digital. Cargala en Configuración → Veterinarios.",
        );
        return;
      }
    }
    if (
      !(await confirmGuardar(
        quiereCerrar
          ? "la consulta y cerrarla"
          : quiereFinalizar
            ? "la consulta (guardar y firmar)"
            : initial?.id
              ? "los cambios de la historia clínica"
              : "la nueva historia clínica",
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (quiereFinalizar) await verificarCierreConsultaDisponible();
      const paciente = pacientesLocal.find((p) => p.id === form.paciente_id);
      const medicacionTexto = serializeHcMedicacion(medItems);
      const payload = {
        ...form,
        veterinario_id: form.veterinario_id || null,
        medicacion: medicacionTexto,
        incluir_diagnostico_receta: Boolean(form.incluir_diagnostico_receta),
        incluir_uso_veterinario_receta: Boolean(form.incluir_uso_veterinario_receta),
        ...serializePedidosEstudio(form.agregar_pedido_estudio ? pedidoItems : []),
        cliente_id: paciente?.cliente_id || clienteId || null,
      };
      let saved = null;
      if (initial?.id) {
        saved = await actualizarConsulta(
          initial.id,
          {
            motivo: payload.motivo?.trim() || null,
            anamnesis: payload.anamnesis?.trim() || null,
            examen_fisico: payload.examen_fisico?.trim() || null,
            diagnostico: payload.diagnostico?.trim() || null,
            tratamiento: payload.tratamiento?.trim() || null,
            medicacion: payload.medicacion?.trim() || null,
            peso: payload.peso === "" || payload.peso == null ? null : Number(payload.peso),
            temperatura:
              payload.temperatura === "" || payload.temperatura == null
                ? null
                : Number(payload.temperatura),
            tllc: String(payload.tllc || "").trim() || null,
            fc:
              payload.fc === "" || payload.fc == null ? null : Number(payload.fc),
            fr:
              payload.fr === "" || payload.fr == null ? null : Number(payload.fr),
            observaciones: payload.observaciones?.trim() || null,
            veterinario_id: payload.veterinario_id || null,
            incluir_diagnostico_receta: Boolean(payload.incluir_diagnostico_receta),
            incluir_uso_veterinario_receta: Boolean(payload.incluir_uso_veterinario_receta),
            agregar_pedido_estudio: Boolean(payload.agregar_pedido_estudio),
            pedido_estudio_texto: payload.pedido_estudio_texto || null,
            incluir_diagnostico_pedido_estudio: Boolean(
              payload.incluir_diagnostico_pedido_estudio,
            ),
          },
          { clinicaId },
        );
      } else {
        saved = await crearConsulta(clinicaId, payload);
        // También deja cada medicamento en la ficha (tratamiento activo).
        // Mapeo alineado al formulario de tratamiento (titulo + detalle + fechas),
        // sin etiquetas "Tiempo" de la receta (ahí es duración/frecuencia).
        const itemsOk = parseHcMedicacion(medicacionTexto).filter((i) => i.medicamento);
        if (itemsOk.length && form.paciente_id) {
          const hoy = new Date().toISOString().slice(0, 10);
          for (const item of itemsOk) {
            try {
              const detalle = [item.dosis, item.tiempo, item.indicaciones]
                .map((part) => String(part || "").trim())
                .filter(Boolean)
                .join(" · ");
              await crearTratamiento(clinicaId, {
                paciente_id: form.paciente_id,
                titulo: item.medicamento,
                detalle: detalle || null,
                fecha_inicio: hoy,
                fecha_fin: item.fecha_fin || null,
                de_por_vida: false,
                horarios: [],
              });
            } catch {
              // La HC ya se guardó; la ficha puede completarse después.
            }
          }
        }
      }

      let meta = { finalizada: false };
      if (quiereFinalizar && saved?.id && !saved.cerrada) {
        const vet = (vets || []).find((v) => v.id === form.veterinario_id);
        const firmadoPor = `${vet.nombre}${
          vet.matricula ? ` · Mat. ${vet.matricula}` : ""
        }`;
        saved = await cerrarConsulta(saved.id, {
          firmadoPor,
          firmaImagen: vet.firma_digital,
          clinicaId,
        });
        meta = { finalizada: true, generados: 0 };
        try {
          const result = await generarDocumentos(saved);
          if (result) {
            saved = result.consulta;
            meta.generados = result.generados;
          }
        } catch (err) {
          meta.docsError =
            err instanceof Error ? err.message : "No se pudieron generar los documentos.";
        }
      } else if (quiereCerrar && saved?.id) {
        const result = await cerrarConDocumentos(saved);
        if (result) {
          saved = result.consulta;
          meta = { cerrada: true, generados: result.generados };
        }
      } else if (saved?.id) {
        meta.docsRevisados = true;
        meta.yaCerrada = consultaCerrada(saved);
        try {
          const result = await generarDocumentos(saved, initial?.id ? initial : null);
          if (result) {
            saved = result.consulta;
            meta.generados = result.generados;
          }
        } catch (err) {
          meta.docsError =
            err instanceof Error ? err.message : "No se pudieron generar los documentos.";
        }
      }
      await onSaved?.(saved, meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={embedded ? "space-y-3" : `${cardClass} space-y-3`}
    >
      {hideTitle && !initial?.cerrada ? null : (
        <div className="flex items-center gap-1.5">
          {hideTitle ? null : (
            <h3 className="font-semibold text-aguara-ink">
              {initial?.id
                ? consultaPendienteCompletar(initial)
                  ? "Completar historia clínica"
                  : "Editar historia clínica"
                : "Nueva historia clínica"}
            </h3>
          )}
          {initial?.cerrada ? (
            <HelpHint
              text={
                puedeCerrar
                  ? "Historia firmada: al guardar o cerrar la consulta se actualizan la receta y los pedidos de estudio que hayan cambiado."
                  : "Consulta cerrada: al guardar se actualizan la receta y los pedidos de estudio que hayan cambiado."
              }
            />
          ) : null}
        </div>
      )}
      {initial?.id ? (
        <p className="text-sm text-stone-500">
          Última modificación:{" "}
          {formatDateTime(
            initial.actualizado_en || initial.cerrado_en || initial.creado_en || initial.fecha,
          )}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Field label="Cliente" id="hc-cliente">
            <ClienteSearchField
              id="hc-cliente"
              clientes={clientesOpts}
              value={clienteId}
              required={!showNuevoCliente}
              disabled={Boolean(initial?.id) || lockPaciente || showNuevoCliente}
              onChange={(next) => {
                setClienteId(next);
                setShowNuevaMascota(false);
                setShowNuevoCliente(false);
                setForm((f) => {
                  const sigueValido = (pacientesLocal || []).some(
                    (p) =>
                      p.id === f.paciente_id &&
                      (p.cliente_id || p.clinica_clientes?.id) === next,
                  );
                  return { ...f, paciente_id: sigueValido ? f.paciente_id : "" };
                });
              }}
            />
          </Field>
          {!initial?.id && !lockPaciente ? (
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
          <Field label="Mascota" id="hc-pac">
            <OptionCombobox
              id="hc-pac"
              required={!showNuevaMascota && !showNuevoCliente}
              disabled={
                Boolean(initial?.id) ||
                lockPaciente ||
                !clienteId ||
                showNuevaMascota ||
                showNuevoCliente
              }
              className={fieldClass}
              value={form.paciente_id}
              onChange={(e) => setForm((f) => ({ ...f, paciente_id: e.target.value }))}
            >
              <option value="">
                {!clienteId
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
          </Field>
          {!initial?.id && !lockPaciente ? (
            <button
              type="button"
              className="text-sm font-medium text-aguara-orange hover:underline disabled:opacity-50"
              disabled={!clienteId || showNuevoCliente}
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
        <Field
          label="Veterinario"
          id="hc-vet"
          help={
            !initial?.cerrada
              ? "El mismo veterinario firma al finalizar la historia clínica."
              : undefined
          }
        >
          <OptionCombobox
            id="hc-vet"
            className={fieldClass}
            value={form.veterinario_id}
            onChange={(e) => setForm((f) => ({ ...f, veterinario_id: e.target.value }))}
          >
            <option value="">Seleccionar…</option>
            {vets.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
                {v.matricula ? ` · Mat. ${v.matricula}` : ""}
                {!v.firma_digital ? " (sin firma)" : ""}
              </option>
            ))}
          </OptionCombobox>
          {!initial?.cerrada &&
          form.veterinario_id &&
          !(vets || []).find((v) => v.id === form.veterinario_id)?.firma_digital ? (
            <p className="mt-1 text-xs text-amber-800">
              Ese veterinario no tiene firma digital. Cargala en Configuración → Veterinarios.
            </p>
          ) : null}
        </Field>

        {showNuevoCliente ? (
          <RegistrarClienteMascotaPanel
            clinicaId={clinicaId}
            fotoInputId="hc-nuevo-cliente"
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
              fotoInputId="hc-nueva-mascota"
              showTitle={false}
              clinicas={clinicasCabecera}
              preview={preview}
              onPhoto={handlePhoto}
            />
            <button
              type="button"
              disabled={savingPet || !clienteId}
              className={secondaryBtnClass}
              onClick={handleCrearMascota}
            >
              {savingPet ? "Creando mascota…" : "Guardar mascota y continuar"}
            </button>
          </div>
        ) : null}

        <Field label="Motivo" id="hc-mot" className="sm:col-span-2">
          <input
            id="hc-mot"
            className={fieldClass}
            value={form.motivo}
            onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))}
          />
        </Field>
        <Field label="Anamnesis" id="hc-ana" className="sm:col-span-2">
          <textarea
            id="hc-ana"
            rows={2}
            className={fieldClass}
            value={form.anamnesis}
            onChange={(e) => setForm((f) => ({ ...f, anamnesis: e.target.value }))}
          />
        </Field>
        <Field label="Examen físico" id="hc-ex" className="sm:col-span-2">
          <textarea
            id="hc-ex"
            rows={2}
            className={fieldClass}
            value={form.examen_fisico}
            onChange={(e) => setForm((f) => ({ ...f, examen_fisico: e.target.value }))}
          />
        </Field>
        <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3">
          <Field label="TLLC" id="hc-tllc">
            <input
              id="hc-tllc"
              className={fieldClass}
              value={form.tllc}
              onChange={(e) => setForm((f) => ({ ...f, tllc: e.target.value }))}
              placeholder="Ej. <2 s"
            />
          </Field>
          <Field label="FC" id="hc-fc">
            <input
              id="hc-fc"
              type="number"
              step="1"
              className={fieldClass}
              value={form.fc}
              onChange={(e) => setForm((f) => ({ ...f, fc: e.target.value }))}
              placeholder="lpm"
            />
          </Field>
          <Field label="FR" id="hc-fr">
            <input
              id="hc-fr"
              type="number"
              step="1"
              className={fieldClass}
              value={form.fr}
              onChange={(e) => setForm((f) => ({ ...f, fr: e.target.value }))}
              placeholder="rpm"
            />
          </Field>
        </div>
        <Field label="Diagnóstico" id="hc-dx" className="sm:col-span-2">
          <textarea
            id="hc-dx"
            rows={2}
            className={fieldClass}
            value={form.diagnostico}
            onChange={(e) => setForm((f) => ({ ...f, diagnostico: e.target.value }))}
          />
          <label className="mt-2 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={Boolean(form.incluir_diagnostico_receta)}
              onChange={(e) =>
                setForm((f) => ({ ...f, incluir_diagnostico_receta: e.target.checked }))
              }
            />
            <span>Incluir diagnóstico en la receta</span>
          </label>
          <label className="mt-2 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={Boolean(form.incluir_uso_veterinario_receta)}
              onChange={(e) =>
                setForm((f) => ({ ...f, incluir_uso_veterinario_receta: e.target.checked }))
              }
            />
            <span>Incluir leyenda “USO VETERINARIO”</span>
          </label>
          <label className="mt-3 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={Boolean(form.agregar_pedido_estudio)}
              onChange={(e) => {
                const on = e.target.checked;
                setForm((f) => ({ ...f, agregar_pedido_estudio: on }));
                if (on) {
                  setPedidoItems((rows) =>
                    rows.length ? rows : [emptyPedidoEstudioItem()],
                  );
                }
              }}
            />
            <span className="inline-flex items-center gap-1.5">
              Agregar pedido de estudio
              {form.agregar_pedido_estudio ? (
                <HelpHint text="Cada pedido se guarda por separado. El documento usa el mismo encabezado que la receta; la firma y la fecha se agregan al generar el pedido (consulta firmada)." />
              ) : null}
            </span>
          </label>
          {form.agregar_pedido_estudio ? (
            <div className="mt-3 space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              {pedidoItems.map((item, idx) => (
                <div
                  key={`pedido-${idx}`}
                  className="space-y-3 rounded-lg border border-stone-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-stone-800">
                      Pedido {pedidoItems.length > 1 ? idx + 1 : ""}
                    </p>
                    {pedidoItems.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs text-stone-500 underline hover:text-stone-800"
                        onClick={() =>
                          setPedidoItems((rows) => rows.filter((_, i) => i !== idx))
                        }
                      >
                        Quitar
                      </button>
                    ) : null}
                  </div>
                  <Field label="Texto del pedido" id={`hc-pedido-texto-${idx}`}>
                    <textarea
                      id={`hc-pedido-texto-${idx}`}
                      rows={3}
                      className={fieldClass}
                      placeholder="Ej. Solicito radiografía de tórax L-L y V-D"
                      value={item.texto}
                      onChange={(e) => {
                        const value = e.target.value;
                        setPedidoItems((rows) =>
                          rows.map((row, i) =>
                            i === idx ? { ...row, texto: value } : row,
                          ),
                        );
                      }}
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-sm text-stone-700">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={Boolean(item.incluir_diagnostico)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPedidoItems((rows) =>
                          rows.map((row, i) =>
                            i === idx
                              ? { ...row, incluir_diagnostico: checked }
                              : row,
                          ),
                        );
                      }}
                    />
                    <span>Incluir diagnóstico en este pedido</span>
                  </label>
                </div>
              ))}
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() =>
                  setPedidoItems((rows) => [...rows, emptyPedidoEstudioItem()])
                }
              >
                + Otro pedido de estudio
              </button>
            </div>
          ) : null}
        </Field>
        <Field label="Tratamiento" id="hc-tx">
          <textarea
            id="hc-tx"
            rows={2}
            className={fieldClass}
            value={form.tratamiento}
            onChange={(e) => setForm((f) => ({ ...f, tratamiento: e.target.value }))}
          />
        </Field>
        <div className="sm:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-stone-800">Medicación</p>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => setMedItems((rows) => [...rows, emptyHcMedItem()])}
            >
              + Medicamento
            </button>
          </div>
          <div className="space-y-3">
            {medItems.map((item, index) => (
              <div
                key={`med-${index}`}
                className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-stone-500">Medicamento {index + 1}</p>
                  <button
                    type="button"
                    className="text-xs text-stone-500 underline disabled:opacity-40"
                    disabled={medItems.length <= 1}
                    onClick={() =>
                      setMedItems((rows) =>
                        rows.length <= 1 ? [emptyHcMedItem()] : rows.filter((_, i) => i !== index),
                      )
                    }
                  >
                    Quitar
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Field label="Medicamento" id={`hc-med-nombre-${index}`}>
                      <input
                        id={`hc-med-nombre-${index}`}
                        className={fieldClass}
                        value={item.medicamento}
                        onChange={(e) =>
                          setMedItems((rows) =>
                            rows.map((r, i) =>
                              i === index ? { ...r, medicamento: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Ej. Prednisolona 20 mg"
                      />
                    </Field>
                  </div>
                  <Field label="Dosis" id={`hc-med-dosis-${index}`}>
                    <input
                      id={`hc-med-dosis-${index}`}
                      className={fieldClass}
                      value={item.dosis}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, dosis: e.target.value } : r)),
                        )
                      }
                      placeholder="Ej. 1 comprimido"
                    />
                  </Field>
                  <Field label="Duración / frecuencia" id={`hc-med-tiempo-${index}`}>
                    <input
                      id={`hc-med-tiempo-${index}`}
                      className={fieldClass}
                      value={item.tiempo}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, tiempo: e.target.value } : r)),
                        )
                      }
                      placeholder="Ej. 1 vez al día por 10 días"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Indicaciones" id={`hc-med-ind-${index}`}>
                      <input
                        id={`hc-med-ind-${index}`}
                        className={fieldClass}
                        value={item.indicaciones}
                        onChange={(e) =>
                          setMedItems((rows) =>
                            rows.map((r, i) =>
                              i === index ? { ...r, indicaciones: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="Ej. con comida"
                      />
                    </Field>
                  </div>
                  <Field label="Fecha de fin" id={`hc-med-fin-${index}`}>
                    <input
                      id={`hc-med-fin-${index}`}
                      type="date"
                      className={fieldClass}
                      value={item.fecha_fin || ""}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) =>
                            i === index ? { ...r, fecha_fin: e.target.value } : r,
                          ),
                        )
                      }
                    />
                  </Field>
                </div>
              </div>
            ))}
          </div>
        </div>
        <Field label="Peso (kg)" id="hc-peso">
          <input
            id="hc-peso"
            type="number"
            step="0.1"
            className={fieldClass}
            value={form.peso}
            onChange={(e) => setForm((f) => ({ ...f, peso: e.target.value }))}
          />
        </Field>
        <Field label="Temperatura (°C)" id="hc-temp">
          <input
            id="hc-temp"
            type="number"
            step="0.1"
            className={fieldClass}
            value={form.temperatura}
            onChange={(e) => setForm((f) => ({ ...f, temperatura: e.target.value }))}
          />
        </Field>
        <Field label="Observaciones" id="hc-obs" className="sm:col-span-2">
          <textarea
            id="hc-obs"
            rows={2}
            className={fieldClass}
            value={form.observaciones}
            onChange={(e) => setForm((f) => ({ ...f, observaciones: e.target.value }))}
          />
        </Field>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {showNuevoCliente ? (
        <p className="text-sm text-amber-800">
          Guardá el cliente y la mascota para poder continuar con la historia clínica.
        </p>
      ) : null}
      {showNuevaMascota ? (
        <p className="text-sm text-amber-800">
          Guardá la nueva mascota para poder continuar con la historia clínica.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          data-action="guardar"
          disabled={saving || showNuevaMascota || showNuevoCliente || !form.paciente_id}
          className={consultaCerrada(initial) ? primaryBtnClass : secondaryBtnClass}
        >
          {saving && accion === "guardar"
            ? recetaBusyId
              ? "Descargando documentos…"
              : "Guardando…"
            : initial?.cerrada
              ? "Guardar cambios"
              : "Guardar borrador"}
        </button>
        {!initial?.cerrada ? (
          <button
            type="submit"
            data-action="firmar"
            disabled={saving || showNuevaMascota || showNuevoCliente || !form.paciente_id}
            className={primaryBtnClass}
            title="Guarda y firma la historia clínica y descarga la receta y los pedidos de estudio."
          >
            {saving && accion === "firmar"
              ? recetaBusyId
                ? "Descargando documentos…"
                : "Firmando…"
              : "Firmar"}
          </button>
        ) : null}
        {puedeCerrar ? (
          <button
            type="submit"
            data-action="cerrar"
            disabled={saving || !form.paciente_id}
            className={primaryBtnClass}
            title="Cierra la consulta y actualiza la receta y los pedidos de estudio que hayan cambiado."
          >
            {saving && accion === "cerrar" ? "Cerrando consulta…" : "Cerrar consulta"}
          </button>
        ) : null}
        <button type="button" className={secondaryBtnClass} onClick={onCancel}>
          Cancelar
        </button>
      </div>
      {recetaHost}
    </form>
  );
}

export function DetalleConsulta({
  clinicaId,
  consultaId,
  vets,
  onBack,
  onChanged,
  onDeleted,
  hideBack = false,
  aviso = null,
  startEditing = false,
  onOpenPaciente,
  readOnly = false,
}) {
  const [consulta, setConsulta] = useState(null);
  const [paciente, setPaciente] = useState(null);
  const [clienteTutor, setClienteTutor] = useState(null);
  const [editing, setEditing] = useState(startEditing === "auto" ? false : Boolean(startEditing));
  const autoEditingRef = useRef(startEditing === "auto");
  const [pacientes, setPacientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [firmaVetId, setFirmaVetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [fichaMsg, setFichaMsg] = useState(() =>
    aviso?.docsError ? "" : mensajeDocumentosConsulta(aviso),
  );
  const [fichaErr, setFichaErr] = useState(() =>
    aviso?.docsError ? mensajeDocumentosConsulta(aviso) : "",
  );
  const { generarDocumentos, cerrarConDocumentos, recetaHost, recetaBusyId } =
    useRecetaConsulta(clinicaId);
  const [busyFicha, setBusyFicha] = useState(false);
  const [openAdd, setOpenAdd] = useState(null); // archivo
  const [archivoForm, setArchivoForm] = useState({ tipo: "estudio", files: [] });
  const [archivosConsulta, setArchivosConsulta] = useState([]);
  const {
    descargarConsulta: descargarHcJpeg,
    hcExportHost,
    hcExportBusy,
  } = useHcJpegExport(clinicaId);
  const [recetaOpen, setRecetaOpen] = useState(false);
  const [editarRecetaOpen, setEditarRecetaOpen] = useState(false);
  const [editarPedidoOpen, setEditarPedidoOpen] = useState(false);
  /** "" | "abrir" | "guardar" | "descargar" */
  const [recetaBusy, setRecetaBusy] = useState("");
  const [recetaError, setRecetaError] = useState("");
  const [recetaClinica, setRecetaClinica] = useState(null);
  const [recetaCliente, setRecetaCliente] = useState(null);
  const [pedidoOpen, setPedidoOpen] = useState(false);
  /** Índice del pedido en parsePedidosEstudio(consulta). */
  const [pedidoActivoIdx, setPedidoActivoIdx] = useState(0);
  /** "" | "abrir" | "guardar" | "descargar" */
  const [pedidoBusy, setPedidoBusy] = useState("");
  const [pedidoError, setPedidoError] = useState("");
  const [pedidoClinica, setPedidoClinica] = useState(null);
  const [pedidoCliente, setPedidoCliente] = useState(null);
  /** Evita doble upload por remount / Strict Mode: keys `${consultaId}:receta|pedido`. */
  const autoSaveLockRef = useRef(new Set());
  const archivoInputRef = useRef(null);
  const recetaRef = useRef(null);
  const pedidoRef = useRef(null);

  function cerrarRecetaModal() {
    setRecetaOpen(false);
    setRecetaError("");
    if (consulta?.id) autoSaveLockRef.current.delete(`${consulta.id}:receta`);
  }

  function cerrarPedidoModal() {
    setPedidoOpen(false);
    setPedidoError("");
    if (consulta?.id) {
      autoSaveLockRef.current.delete(`${consulta.id}:pedido:${pedidoActivoIdx}`);
    }
    setPedidoActivoIdx(0);
  }

  function pedidosDeConsulta() {
    return parsePedidosEstudio(consulta);
  }

  function pedidoActivo() {
    const items = pedidosDeConsulta();
    return items[pedidoActivoIdx] || items[0] || null;
  }

  function nombreMascotaDocumento() {
    return (
      (paciente?.nombre || consulta?.clinica_pacientes?.nombre || "la mascota")
        .replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/gi, "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 60) || "la mascota"
    );
  }

  function nombreArchivoDocumento(prefijo) {
    const mascotaNombre = nombreMascotaDocumento().replace(/\s+/g, "-");
    const ahora = new Date();
    const fecha = formatDate(ahora).replace(/\//g, "-");
    const hora = `${String(ahora.getHours()).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}${String(ahora.getSeconds()).padStart(2, "0")}`;
    return `${prefijo}-${mascotaNombre || "paciente"}-${fecha}-${hora}.jpg`;
  }

  function nombreArchivoReceta() {
    return `Receta de ${nombreMascotaDocumento()}.jpg`;
  }

  function nombreArchivoPedido() {
    return `Pedido de estudio de ${nombreMascotaDocumento()}.jpg`;
  }

  async function waitForDocumentoReady(ref, { timeoutMs = 5000 } = {}) {
    const start = Date.now();
    while (!ref.current) {
      if (Date.now() - start > timeoutMs) {
        throw new Error("El documento no está listo para exportar.");
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const imgs = Array.from(ref.current.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            }),
      ),
    );
    await new Promise((r) => setTimeout(r, 80));
  }

  async function loadArchivosConsulta(pacienteId, consultaKey) {
    if (!pacienteId || !consultaKey) {
      setArchivosConsulta([]);
      return;
    }
    try {
      const rows = await listarArchivos(pacienteId);
      setArchivosConsulta((rows || []).filter((a) => a.consulta_id === consultaKey));
    } catch {
      setArchivosConsulta([]);
    }
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const c = await obtenerConsulta(consultaId);
      setConsulta(c);
      if (autoEditingRef.current) {
        autoEditingRef.current = false;
        const estado = estadoConsultaClinica(c, clinicaId);
        setEditing(Boolean(estado.pendiente && estado.propia));
      }
      setFirmaVetId(c.veterinario_id || "");

      if (c.paciente_id) {
        const clienteIdHint = c.cliente_id || null;
        const [pac, clienteHint, archivosRows] = await Promise.all([
          obtenerPaciente(c.paciente_id),
          clienteIdHint
            ? obtenerCliente(clienteIdHint).catch(() => null)
            : Promise.resolve(null),
          listarArchivos(c.paciente_id).catch(() => []),
        ]);
        setPaciente(pac);
        const clienteId =
          clienteIdHint || pac.cliente_id || pac.clinica_clientes?.id || null;
        if (clienteHint) {
          setClienteTutor(clienteHint);
        } else if (clienteId && String(clienteId) !== String(clienteIdHint || "")) {
          try {
            setClienteTutor(await obtenerCliente(clienteId));
          } catch {
            setClienteTutor(pac.clinica_clientes || null);
          }
        } else {
          setClienteTutor(pac.clinica_clientes || null);
        }
        setArchivosConsulta(
          (archivosRows || []).filter((a) => a.consulta_id === c.id),
        );
      } else {
        setPaciente(null);
        setClienteTutor(null);
        setArchivosConsulta([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la consulta.");
    } finally {
      setLoading(false);
    }
  }

  async function abrirReceta() {
    setRecetaError("");
    if (!formatHcMedicacionLines(consulta.medicacion).length) {
      setRecetaError("La historia no tiene medicación para armar la receta.");
      return false;
    }
    setRecetaBusy("abrir");
    try {
      const clienteId = consulta.cliente_id || paciente?.cliente_id || null;
      const [clinicaData, clienteData] = await Promise.all([
        obtenerClinica(clinicaId),
        clienteId ? obtenerCliente(clienteId) : Promise.resolve(null),
      ]);
      setRecetaClinica(clinicaData);
      setRecetaCliente(clienteData);
      setRecetaOpen(true);
      return true;
    } catch (err) {
      setRecetaError(err instanceof Error ? err.message : "No se pudo preparar la receta.");
      return false;
    } finally {
      setRecetaBusy("");
    }
  }

  async function descargarRecetaJpeg() {
    setRecetaBusy("descargar");
    setRecetaError("");
    try {
      await waitForDocumentoReady(recetaRef);
      const file = await exportRecetaJpeg(recetaRef.current, nombreArchivoReceta());
      descargarBlobLocal(file, file.name);
    } catch (err) {
      setRecetaError(err instanceof Error ? err.message : "No se pudo descargar la receta.");
    } finally {
      setRecetaBusy("");
    }
  }

  async function persistirRecetaJpeg({ skipConfirm = false, closeOnSuccess = true } = {}) {
    if (!paciente?.id || !consulta?.id) {
      setRecetaError("No hay paciente vinculado para guardar la receta.");
      return false;
    }
    if (!skipConfirm && !(await confirmGuardar("la receta"))) return false;
    setRecetaBusy("guardar");
    setRecetaError("");
    try {
      await waitForDocumentoReady(recetaRef);
      const file = await exportRecetaJpeg(recetaRef.current, nombreArchivoReceta());
      await crearArchivosDesdeFiles(clinicaId, {
        paciente_id: paciente.id,
        consulta_id: consulta.id,
        tipo: "receta",
        files: [file],
      });
      await loadArchivosConsulta(paciente.id, consulta.id);
      void onChanged?.(consulta);
      if (closeOnSuccess) cerrarRecetaModal();
      setFichaMsg("Receta guardada por separado en esta historia.");
      return true;
    } catch (err) {
      setRecetaError(err instanceof Error ? err.message : "No se pudo guardar la receta.");
      return false;
    } finally {
      setRecetaBusy("");
    }
  }

  async function abrirPedidoEstudio(index = 0) {
    setPedidoError("");
    const items = pedidosDeConsulta();
    if (!items.length) {
      setPedidoError("La historia no tiene texto de pedido de estudio.");
      return false;
    }
    const idx = Math.min(Math.max(0, Number(index) || 0), items.length - 1);
    setPedidoBusy("abrir");
    try {
      const clienteId = consulta.cliente_id || paciente?.cliente_id || null;
      const [clinicaData, clienteData] = await Promise.all([
        obtenerClinica(clinicaId),
        clienteId ? obtenerCliente(clienteId) : Promise.resolve(null),
      ]);
      setPedidoClinica(clinicaData);
      setPedidoCliente(clienteData);
      setPedidoActivoIdx(idx);
      setPedidoOpen(true);
      return true;
    } catch (err) {
      setPedidoError(
        err instanceof Error ? err.message : "No se pudo preparar el pedido de estudio.",
      );
      return false;
    } finally {
      setPedidoBusy("");
    }
  }

  async function descargarPedidoJpeg() {
    setPedidoBusy("descargar");
    setPedidoError("");
    try {
      await waitForDocumentoReady(pedidoRef);
      const file = await exportRecetaJpeg(pedidoRef.current, nombreArchivoPedido());
      descargarBlobLocal(file, file.name);
    } catch (err) {
      setPedidoError(
        err instanceof Error ? err.message : "No se pudo descargar el pedido de estudio.",
      );
    } finally {
      setPedidoBusy("");
    }
  }

  async function persistirPedidoJpeg({ skipConfirm = false, closeOnSuccess = true } = {}) {
    if (!paciente?.id || !consulta?.id) {
      setPedidoError("No hay paciente vinculado para guardar el pedido de estudio.");
      return false;
    }
    if (!skipConfirm && !(await confirmGuardar("el pedido de estudio"))) return false;
    setPedidoBusy("guardar");
    setPedidoError("");
    try {
      await waitForDocumentoReady(pedidoRef);
      const file = await exportRecetaJpeg(pedidoRef.current, nombreArchivoPedido());
      await crearArchivosDesdeFiles(clinicaId, {
        paciente_id: paciente.id,
        consulta_id: consulta.id,
        tipo: "pedido_estudio",
        files: [file],
      });
      await loadArchivosConsulta(paciente.id, consulta.id);
      void onChanged?.(consulta);
      if (closeOnSuccess) cerrarPedidoModal();
      setFichaMsg("Pedido de estudio guardado por separado en esta historia.");
      return true;
    } catch (err) {
      setPedidoError(
        err instanceof Error ? err.message : "No se pudo guardar el pedido de estudio.",
      );
      return false;
    } finally {
      setPedidoBusy("");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultaId, clinicaId]);

  // Pacientes solo al editar (evita listarPacientes en cada apertura de detalle).
  useEffect(() => {
    if (!editing || pacientes.length) return;
    let cancelled = false;
    listarPacientes(clinicaId)
      .then((rows) => {
        if (!cancelled) setPacientes(rows || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [editing, clinicaId, pacientes.length]);

  function mostrarAviso(meta) {
    const mensaje = mensajeDocumentosConsulta(meta);
    if (!mensaje) return;
    if (meta?.docsError) setFichaErr(mensaje);
    else setFichaMsg(mensaje);
  }

  async function aplicarAccionDocumentos(task) {
    setBusy(true);
    setFichaMsg("");
    setFichaErr("");
    try {
      const { saved, meta } = await task();
      if (saved) setConsulta((prev) => ({ ...prev, ...saved }));
      else await load();
      await loadArchivosConsulta(consulta.paciente_id, consulta.id);
      void onChanged?.(saved || consulta);
      mostrarAviso(meta);
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!recetaOpen || !consulta?.id) return;
    const yaGuardada = (archivosConsulta || []).some(
      (a) => String(a.tipo || "").toLowerCase() === "receta",
    );
    if (yaGuardada) return;
    const lockKey = `${consulta.id}:receta`;
    if (autoSaveLockRef.current.has(lockKey)) return;
    autoSaveLockRef.current.add(lockKey);
    void persistirRecetaJpeg({ skipConfirm: true, closeOnSuccess: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recetaOpen, consulta?.id]);

  useEffect(() => {
    if (!pedidoOpen || !consulta?.id) return;
    const yaGuardados = (archivosConsulta || []).filter((a) =>
      ["pedido_estudio", "estudio"].includes(String(a.tipo || "").toLowerCase()),
    ).length;
    if (yaGuardados > pedidoActivoIdx) return;
    const lockKey = `${consulta.id}:pedido:${pedidoActivoIdx}`;
    if (autoSaveLockRef.current.has(lockKey)) return;
    autoSaveLockRef.current.add(lockKey);
    void persistirPedidoJpeg({ skipConfirm: true, closeOnSuccess: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoOpen, consulta?.id, pedidoActivoIdx]);

  if (loading) return <p className="text-sm text-stone-500">Cargando consulta…</p>;
  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!consulta) return null;

  if (editing) {
    return (
      <ConsultaForm
        clinicaId={clinicaId}
        pacientes={pacientes}
        vets={vets}
        initial={consulta}
        onCancel={() => setEditing(false)}
        onSaved={async (saved, meta) => {
          setEditing(false);
          if (saved) setConsulta((prev) => ({ ...prev, ...saved }));
          else await load();
          void onChanged?.(saved);
          setFichaMsg("");
          setFichaErr("");
          if (meta?.finalizada || meta?.cerrada || meta?.docsRevisados) {
            void loadArchivosConsulta(saved?.paciente_id || consulta.paciente_id, consulta.id);
            mostrarAviso(meta);
          }
        }}
      />
    );
  }

  const nombrePaciente =
    consulta.clinica_pacientes?.nombre || paciente?.nombre || "Paciente";
  const tutor =
    clienteTutor ||
    paciente?.clinica_clientes ||
    null;
  const pesoHeader =
    consulta.peso != null
      ? `${consulta.peso}kg`
      : paciente?.peso != null
        ? `${paciente.peso}kg`
        : "";
  const pacienteMeta = [
    hcFormatEspecie(paciente?.especie),
    hcFormatSexo(paciente?.sexo),
    hcFormatEdadCompact(paciente?.fecha_nacimiento),
    pesoHeader,
  ].filter(Boolean);
  const fotoUrl = paciente?.foto_url || consulta.clinica_pacientes?.foto_url || "";
  const tutorDni = tutor?.dni || "";
  const medicacionTxt = formatHcMedicacionDisplay(consulta.medicacion) || "";
  const propia = consulta.clinica_id === clinicaId;
  const porCompletar = consultaPendienteCompletar(consulta);
  const pacienteDocumento =
    paciente && consulta.peso != null ? { ...paciente, peso: consulta.peso } : paciente;
  const puedeCerrar =
    propia && !readOnly && Boolean(consulta.cerrada && consulta.pendiente_cierre);
  const recetasGuardadas = (archivosConsulta || []).filter(
    (a) => String(a.tipo || "").toLowerCase() === "receta",
  );
  const pedidosGuardados = (archivosConsulta || []).filter((a) =>
    ["pedido_estudio", "estudio"].includes(String(a.tipo || "").toLowerCase()),
  );
  const pedidosConsulta = parsePedidosEstudio(consulta);
  const tieneMedicacion =
    formatHcMedicacionLines(consulta.medicacion).length > 0;
  const mostrarCrearReceta = tieneMedicacion && recetasGuardadas.length === 0;
  const mostrarEditarReceta =
    propia && !readOnly && Boolean(paciente) && (tieneMedicacion || recetasGuardadas.length > 0);
  const mostrarEditarPedido =
    propia &&
    !readOnly &&
    Boolean(paciente) &&
    pedidosConsulta.some((p) => String(p.texto || "").trim());
  const mostrarCrearPedido =
    pedidosConsulta.length > 0 && pedidosGuardados.length < pedidosConsulta.length;
  const pesoParam =
    consulta.peso != null
      ? `${consulta.peso} kg`
      : paciente?.peso != null
        ? `${paciente.peso} kg`
        : null;
  const tempParam =
    consulta.temperatura != null ? `${consulta.temperatura} °C` : null;
  const tempLabel =
    consulta.temperatura == null
      ? "—"
      : Number(consulta.temperatura) >= 37.5 && Number(consulta.temperatura) <= 39.2
        ? `Normal (${tempParam})`
        : tempParam;

  return (
    <div className="space-y-5">
      {hideBack ? null : (
        <button type="button" className={panelSecondaryBtn} onClick={onBack}>
          <IconArrowLeft className="h-4 w-4" /> Volver al listado
        </button>
      )}

      {/* Encabezado HC */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
          <div className="mx-auto shrink-0 sm:mx-0">
            {fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fotoUrl}
                alt=""
                className="size-[4.5rem] rounded-full object-cover ring-2 ring-white shadow-sm sm:size-20"
              />
            ) : (
              <span className="grid size-[4.5rem] place-items-center rounded-full bg-stone-100 text-xl font-semibold text-stone-500 ring-2 ring-white shadow-sm sm:size-20">
                {nombrePaciente?.charAt(0)?.toUpperCase() || "·"}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {nombrePaciente}
                </h2>
                {pacienteMeta.length ? (
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-slate-500">
                    {pacienteMeta.map((part, idx) => (
                      <span key={`${part}-${idx}`} className="inline-flex items-center gap-1.5">
                        {idx > 0 ? (
                          <span className="text-[#f37021]" aria-hidden>
                            •
                          </span>
                        ) : null}
                        {part}
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {consultaCerrada(consulta) ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f37021]/25 bg-[#fff4eb] px-3 py-1 text-xs font-semibold text-[#f37021]">
                    <span className="grid size-4 place-items-center rounded-full border border-[#f37021]">
                      <HcIconCheck className="h-2.5 w-2.5" />
                    </span>
                    Cerrada
                  </span>
                ) : !propia ? (
                  <span className="inline-flex rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                    Solo lectura
                  </span>
                ) : (
                  <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                    Borrador
                  </span>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    setFichaErr("");
                    try {
                      await descargarHcJpeg(consulta);
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error
                          ? err.message
                          : "No se pudo descargar la historia clínica.",
                      );
                    }
                  }}
                  disabled={hcExportBusy || !consulta?.id}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419] disabled:opacity-50"
                  aria-label="Descargar historia clínica"
                  title="Descargar historia clínica"
                >
                  <IconDownload className="h-4 w-4" />
                </button>
                {propia && !readOnly ? (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419]"
                    aria-label={porCompletar ? "Completar historia" : "Editar historia"}
                    title={porCompletar ? "Completar historia" : "Editar historia"}
                  >
                    <IconEdit className="h-4 w-4" />
                  </button>
                ) : null}
                {propia && !readOnly ? (
                  <button
                    type="button"
                    disabled={eliminando}
                    onClick={async () => {
                      if (!(await confirmEliminar(detalleEliminarHistoria(consulta)))) return;
                      setEliminando(true);
                      setFichaErr("");
                      try {
                        await eliminarConsulta(consulta.id, { clinicaId });
                        onDeleted?.(consulta);
                        onBack?.();
                      } catch (err) {
                        setFichaErr(
                          err instanceof Error
                            ? err.message
                            : "No se pudo eliminar la historia clínica.",
                        );
                      } finally {
                        setEliminando(false);
                      }
                    }}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    aria-label="Eliminar historia clínica"
                    title="Eliminar historia clínica"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4 border-t border-stone-100 pt-3">
              <div className="flex flex-col gap-2.5 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2">
                <div className="inline-flex min-w-0 items-center gap-2 text-slate-600">
                  <IconUser className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    Tutor:{" "}
                    <span className="font-semibold text-slate-900">
                      {tutor?.nombre_completo || "—"}
                    </span>
                  </span>
                </div>
                <div className="inline-flex min-w-0 items-center gap-2 text-slate-600">
                  <HcIconDni className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    DNI:{" "}
                    <span className="font-medium text-slate-800">{tutorDni || "—"}</span>
                  </span>
                </div>
              </div>
              {propia && porCompletar ? (
                <p className="mt-2 text-xs text-amber-800">
                  Completá los datos y usá <strong>Finalizar y firmar</strong> cuando esté lista.
                </p>
              ) : !propia ? (
                <p className="mt-2 text-xs text-slate-500">
                  Historia de otra clínica ({consulta.clinicas?.nombre || "—"}).
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className={hideBack ? "space-y-5" : `${cardClass} space-y-5`}>
        {/* Motivo, anamnesis, examen */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">
            Motivo, anamnesis y examen físico
          </h3>
          <HcTextBlock label="Motivo de consulta" value={consulta.motivo} />
          <HcTextBlock label="Anamnesis" value={consulta.anamnesis} />
          <HcTextBlock label="Examen físico" value={consulta.examen_fisico} />
          {consulta.observaciones ? (
            <HcTextBlock label="Observaciones" value={consulta.observaciones} />
          ) : null}
        </section>

        {/* Parámetros */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">Parámetros</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <HcParam label="Temperatura" value={tempLabel} />
            <HcParam label="Peso" value={pesoParam} />
            <HcParam
              label="TLLC"
              value={consulta.tllc != null && String(consulta.tllc).trim() ? consulta.tllc : null}
            />
            <HcParam
              label="FC"
              value={consulta.fc != null ? `${consulta.fc} lpm` : null}
            />
            <HcParam
              label="FR"
              value={consulta.fr != null ? `${consulta.fr} rpm` : null}
            />
          </div>
        </section>

        {/* Diagnóstico / tratamiento / medicación */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">Diagnóstico</h3>
          <HcTextBlock
            label="Diagnóstico"
            value={consulta.diagnostico || null}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <HcTextBlock label="Tratamiento" value={consulta.tratamiento} />
            <HcTextBlock
              label="Medicación"
              value={medicacionTxt}
              tone="orange"
            />
          </div>
        </section>

        {/* Acciones de esta historia */}
        {paciente && propia ? (
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={`${panelSecondaryBtn} ${
                  openAdd === "archivo" ? "border-[#f37021] text-[#f37021]" : ""
                }`}
                onClick={() => setOpenAdd((v) => (v === "archivo" ? null : "archivo"))}
              >
                Archivo <span aria-hidden>+</span>
              </button>
              {typeof onOpenPaciente === "function" ? (
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  onClick={() => onOpenPaciente(paciente.id)}
                >
                  Ir a ficha
                </button>
              ) : null}
            </div>
            {fichaMsg ? <p className="text-sm text-emerald-700">{fichaMsg}</p> : null}
            {fichaErr ? <p className="text-sm text-red-700">{fichaErr}</p> : null}

            {openAdd === "archivo" ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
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
                        consulta_id: consulta.id,
                        tipo: archivoForm.tipo,
                        files,
                      });
                      setArchivoForm({ tipo: "estudio", files: [] });
                      if (archivoInputRef.current) archivoInputRef.current.value = "";
                      await loadArchivosConsulta(paciente.id, consulta.id);
                      setFichaMsg(
                        files.length === 1
                          ? "Archivo adjunto a esta historia clínica."
                          : `${files.length} archivos adjuntos a esta historia clínica.`,
                      );
                      setOpenAdd(null);
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error ? err.message : "No se pudo adjuntar el archivo.",
                      );
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                >
                  <OptionCombobox
                    className={fieldClass}
                    value={archivoForm.tipo}
                    onChange={(e) =>
                      setArchivoForm((v) => ({ ...v, tipo: e.target.value }))
                    }
                  >
                    <option value="estudio">Estudio</option>
                    <option value="foto">Foto</option>
                    <option value="lab">Laboratorio</option>
                    <option value="receta">Receta</option>
                    <option value="otro">Otro</option>
                  </OptionCombobox>
                  <label className="block text-xs text-slate-500">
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
                    <ul className="space-y-1 text-xs text-slate-600">
                      {archivoForm.files.map((f) => (
                        <li key={`${f.name}-${f.size}-${f.lastModified}`}>
                          {f.name} · {(f.size / 1024).toFixed(0)} KB
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <button type="submit" className={panelPrimaryBtn} disabled={busyFicha}>
                    {archivoForm.files?.length > 1 ? "Adjuntar archivos" : "Adjuntar"}
                  </button>
                </form>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Pie firma / cerrar */}
        {consulta.cerrada ? (
          <div className="flex flex-col gap-4 rounded-xl border border-emerald-100 bg-emerald-50/90 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2 text-sm text-emerald-900">
              <p>
                Firmada · {consulta.firmado_por || "—"} ·{" "}
                {formatDateTime(consulta.cerrado_en)}
              </p>
              {consulta.firma_imagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={consulta.firma_imagen}
                  alt="Firma digital"
                  className="h-16 w-40 rounded-lg border border-emerald-200 bg-white object-contain"
                />
              ) : null}
              {recetaError && !recetaOpen ? (
                <p className="text-sm text-red-700" role="alert">
                  {recetaError}
                </p>
              ) : null}
              {pedidoError && !pedidoOpen ? (
                <p className="text-sm text-red-700" role="alert">
                  {pedidoError}
                </p>
              ) : null}
              {propia &&
              paciente &&
              !formatHcMedicacionLines(consulta.medicacion).length ? (
                <p className="text-xs text-amber-800">
                  Agregá medicación en la historia para poder generar la receta.
                </p>
              ) : null}
              {recetasGuardadas.length || pedidosGuardados.length ? (
                <p className="text-xs text-emerald-800">
                  {recetasGuardadas.length
                    ? `${recetasGuardadas.length} receta${recetasGuardadas.length === 1 ? "" : "s"} guardada${recetasGuardadas.length === 1 ? "" : "s"}`
                    : null}
                  {recetasGuardadas.length && pedidosGuardados.length ? " · " : null}
                  {pedidosGuardados.length
                    ? `${pedidosGuardados.length} pedido${pedidosGuardados.length === 1 ? "" : "s"} de estudio`
                    : null}
                  
                </p>
              ) : null}
            </div>
            {propia && paciente && (mostrarCrearReceta || mostrarCrearPedido || mostrarEditarReceta || mostrarEditarPedido || puedeCerrar) ? (
              <div className="flex flex-wrap items-center gap-2">
                {mostrarEditarReceta ? (
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-emerald-800 transition hover:bg-white hover:text-[#f37021] disabled:opacity-50"
                    disabled={Boolean(recetaBusy) || Boolean(pedidoBusy)}
                    title="Editar receta"
                    onClick={() => setEditarRecetaOpen(true)}
                  >
                    <IconFileEdit />
                    Editar receta
                  </button>
                ) : null}
                {mostrarEditarPedido ? (
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-emerald-800 transition hover:bg-white hover:text-[#f37021] disabled:opacity-50"
                    disabled={Boolean(recetaBusy) || Boolean(pedidoBusy)}
                    title="Editar estudio"
                    onClick={() => setEditarPedidoOpen(true)}
                  >
                    <IconFileEdit />
                    Editar estudio
                  </button>
                ) : null}
                {mostrarCrearReceta ? (
                  <button
                    type="button"
                    className={panelPrimaryBtn}
                    disabled={Boolean(recetaBusy) || Boolean(pedidoBusy)}
                    onClick={abrirReceta}
                  >
                    {recetaBusy === "abrir"
                      ? "Preparando…"
                      : recetasGuardadas.length
                        ? "Crear otra receta"
                        : "Crear receta"}
                  </button>
                ) : null}
                {mostrarCrearPedido
                  ? pedidosConsulta.map((pedido, idx) => (
                      <button
                        key={`crear-pedido-${idx}`}
                        type="button"
                        className={panelSecondaryBtn}
                        disabled={Boolean(recetaBusy) || Boolean(pedidoBusy)}
                        onClick={() => abrirPedidoEstudio(idx)}
                        title={pedido.texto}
                      >
                        {pedidoBusy === "abrir" && pedidoActivoIdx === idx
                          ? "Preparando…"
                          : pedidosConsulta.length > 1
                            ? `Crear pedido ${idx + 1}`
                            : pedidosGuardados.length
                              ? "Crear otro pedido de estudio"
                              : "Crear pedido de estudio"}
                      </button>
                    ))
                  : null}
                {puedeCerrar ? (
                  <button
                    type="button"
                    className={panelPrimaryBtn}
                    disabled={busy || Boolean(recetaBusy) || Boolean(pedidoBusy)}
                    onClick={async () => {
                      if (!(await confirmGuardar("la consulta y cerrarla"))) return;
                      await aplicarAccionDocumentos(async () => {
                        const result = await cerrarConDocumentos(consulta);
                        return {
                          saved: result?.consulta,
                          meta: { cerrada: true, generados: result?.generados || 0 },
                        };
                      });
                    }}
                  >
                    {busy ? "Cerrando consulta…" : "Cerrar consulta"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : propia ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <Field label="Veterinario que firma" id="hc-firma-vet">
              <OptionCombobox
                id="hc-firma-vet"
                className={fieldClass}
                value={firmaVetId}
                onChange={(e) => setFirmaVetId(e.target.value)}
              >
                <option value="">Seleccionar veterinario…</option>
                {vets.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                    {v.matricula ? ` · Mat. ${v.matricula}` : ""}
                  </option>
                ))}
              </OptionCombobox>
            </Field>
            {firmaVetId ? (
              (() => {
                const vet = vets.find((v) => v.id === firmaVetId);
                if (!vet?.firma_digital) {
                  return (
                    <p className="text-sm text-amber-800">
                      Ese veterinario no tiene firma digital. Registrate en Configuración →
                      Veterinarios.
                    </p>
                  );
                }
                return (
                  <div className="flex flex-wrap items-end gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={vet.firma_digital}
                      alt={`Firma de ${vet.nombre}`}
                      className="h-16 w-40 rounded-lg border border-slate-200 bg-white object-contain"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      className={panelPrimaryBtn}
                      onClick={async () => {
                        if (!(await confirmGuardar("la consulta (firmar)"))) return;
                        await aplicarAccionDocumentos(async () => {
                          const firmadoPor = `${vet.nombre}${
                            vet.matricula ? ` · Mat. ${vet.matricula}` : ""
                          }`;
                          let saved = await cerrarConsulta(consulta.id, {
                            firmadoPor,
                            firmaImagen: vet.firma_digital,
                            clinicaId,
                          });
                          const meta = { finalizada: true, generados: 0 };
                          try {
                            const result = await generarDocumentos(saved);
                            if (result) {
                              saved = result.consulta;
                              meta.generados = result.generados;
                            }
                          } catch (err) {
                            meta.docsError =
                              err instanceof Error
                                ? err.message
                                : "No se pudieron generar los documentos.";
                          }
                          return { saved, meta };
                        });
                      }}
                    >
                      {busy ? (recetaBusyId ? "Descargando documentos…" : "Firmando…") : "Firmar"}
                    </button>
                  </div>
                );
              })()
            ) : null}
          </div>
        ) : null}

        {archivosConsulta.length ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Archivos de esta historia</h3>
            <ul className="space-y-1.5 text-sm">
              {archivosConsulta.map((a) => {
                const tipo = String(a.tipo || "").toLowerCase();
                const mascotaNombre =
                  paciente?.nombre || consulta?.clinica_pacientes?.nombre || "";
                const nombreLimpio = String(a.nombre || "")
                  .replace(/\.(jpe?g|png|webp|pdf)$/i, "")
                  .trim();
                const etiqueta =
                  tipo === "pedido_estudio" || tipo === "estudio"
                    ? /^pedido de estudio/i.test(nombreLimpio)
                      ? nombreLimpio
                      : `Pedido de estudio de ${mascotaNombre || "la mascota"}`
                    : tipo === "receta"
                      ? /^receta de /i.test(nombreLimpio)
                        ? nombreLimpio
                        : `Receta de ${mascotaNombre || "la mascota"}`
                      : nombreLimpio || "Archivo";
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-2">
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#f37021] hover:underline"
                    >
                      {etiqueta}
                    </a>
                    <span className="text-xs text-slate-400">{formatDateTime(a.creado_en)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>

      {recetaOpen ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-2 sm:p-8">
          <div className="w-full min-w-0 max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div>
                <p className="text-sm font-medium text-[#f37021]">Vista previa</p>
                <h3 className="text-lg font-semibold text-slate-900">Receta</h3>
                {recetaBusy === "guardar" ? (
                  <p className="text-xs text-slate-500">Guardando receta en esta historia…</p>
                ) : recetasGuardadas.length ? (
                  <p className="text-xs text-emerald-700">Receta guardada en esta historia.</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={Boolean(recetaBusy)}
                  onClick={cerrarRecetaModal}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={Boolean(recetaBusy)}
                  onClick={descargarRecetaJpeg}
                >
                  {recetaBusy === "descargar" ? "Descargando…" : "Descargar"}
                </button>
              </div>
            </div>
            {recetaError ? (
              <div className="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-5">
                <p className="text-sm text-red-700" role="alert">
                  {recetaError}
                </p>
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={Boolean(recetaBusy)}
                  onClick={() =>
                    persistirRecetaJpeg({ skipConfirm: true, closeOnSuccess: false })
                  }
                >
                  Reintentar
                </button>
              </div>
            ) : null}
            <div className="bg-slate-100 p-2 sm:p-6">
              <DocumentoPreviewFit>
                <RecetaDocumento
                  ref={recetaRef}
                  clinica={recetaClinica}
                  paciente={pacienteDocumento}
                  cliente={recetaCliente}
                  medicacion={consulta.medicacion}
                  diagnostico={
                    consulta.incluir_diagnostico_receta ? consulta.diagnostico : ""
                  }
                  firmaImagen={consulta.firma_imagen}
                  firmadoPor={consulta.firmado_por}
                  fechaHoy={formatDate(new Date())}
                  config={{
                    ...recetaConfigDeClinica(recetaClinica),
                    leyenda_uso_veterinario: Boolean(
                      consulta.incluir_uso_veterinario_receta,
                    ),
                  }}
                />
              </DocumentoPreviewFit>
            </div>
          </div>
        </div>
      ) : null}

      {pedidoOpen ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-2 sm:p-8">
          <div className="w-full min-w-0 max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div>
                <p className="text-sm font-medium text-[#f37021]">Vista previa</p>
                <h3 className="text-lg font-semibold text-slate-900">
                  Pedido de estudio
                  {pedidosDeConsulta().length > 1 ? ` ${pedidoActivoIdx + 1}` : ""}
                </h3>
                {pedidoBusy === "guardar" ? (
                  <p className="text-xs text-slate-500">
                    Guardando pedido de estudio en esta historia…
                  </p>
                ) : pedidosGuardados.length > pedidoActivoIdx ? (
                  <p className="text-xs text-emerald-700">
                    Pedido de estudio guardado en esta historia.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={Boolean(pedidoBusy)}
                  onClick={cerrarPedidoModal}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={Boolean(pedidoBusy)}
                  onClick={descargarPedidoJpeg}
                >
                  {pedidoBusy === "descargar" ? "Descargando…" : "Descargar"}
                </button>
              </div>
            </div>
            {pedidoError ? (
              <div className="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-5">
                <p className="text-sm text-red-700" role="alert">
                  {pedidoError}
                </p>
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={Boolean(pedidoBusy)}
                  onClick={() =>
                    persistirPedidoJpeg({ skipConfirm: true, closeOnSuccess: false })
                  }
                >
                  Reintentar
                </button>
              </div>
            ) : null}
            <div className="bg-slate-100 p-2 sm:p-6">
              <DocumentoPreviewFit>
                <PedidoEstudioDocumento
                  ref={pedidoRef}
                  clinica={pedidoClinica}
                  paciente={pacienteDocumento}
                  cliente={pedidoCliente}
                  texto={pedidoActivo()?.texto || ""}
                  diagnostico={
                    pedidoActivo()?.incluir_diagnostico ? consulta.diagnostico : ""
                  }
                  firmaImagen={consulta.firma_imagen}
                  firmadoPor={consulta.firmado_por}
                  fechaHoy={formatDate(new Date())}
                  config={recetaConfigDeClinica(pedidoClinica)}
                />
              </DocumentoPreviewFit>
            </div>
          </div>
        </div>
      ) : null}
      {editarPedidoOpen ? (
        <EditarPedidoEstudioModal
          clinicaId={clinicaId}
          consulta={consulta}
          onClose={() => setEditarPedidoOpen(false)}
          onSaved={(saved, generados) => {
            setConsulta((prev) => ({ ...prev, ...saved }));
            if (generados != null) {
              void loadArchivosConsulta(consulta.paciente_id, consulta.id);
              setFichaErr("");
              setFichaMsg(
                generados
                  ? "Pedido de estudio actualizado y descargado."
                  : "Pedido de estudio guardado.",
              );
            }
            void onChanged?.(saved);
          }}
        />
      ) : null}
      {editarRecetaOpen ? (
        <EditarRecetaModal
          clinicaId={clinicaId}
          consulta={consulta}
          onClose={() => setEditarRecetaOpen(false)}
          onSaved={(saved, archivo) => {
            setConsulta((prev) => ({ ...prev, ...saved }));
            if (archivo?.id) {
              setArchivosConsulta((prev) => [
                archivo,
                ...(prev || []).filter((row) => String(row.id) !== String(archivo.id)),
              ]);
              setFichaMsg("Receta actualizada y descargada.");
            }
            void onChanged?.(saved);
          }}
        />
      ) : null}
      {hcExportHost}
      {recetaHost}
    </div>
  );
}

function hcFormatEspecie(especie) {
  const s = String(especie || "").trim().toLowerCase();
  if (s === "perro" || s === "canino") return "Canino";
  if (s === "gato" || s === "felino") return "Felino";
  if (s.startsWith("ave")) return String(especie || "").trim();
  return String(especie || "").trim();
}

function hcFormatSexo(sexo) {
  const s = String(sexo || "").trim().toLowerCase();
  if (s === "hembra") return "Hembra";
  if (s === "macho") return "Macho";
  return String(sexo || "").trim();
}

/** Edad compacta para el header: "3a 11m". */
function hcFormatEdadCompact(fechaNacimiento) {
  const birth = parseAppDate(fechaNacimiento);
  if (!birth) return "";
  const now = new Date();
  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return "";
  if (years === 0) {
    if (months <= 0) return "<1m";
    return `${months}m`;
  }
  if (months === 0) return `${years}a`;
  return `${years}a ${months}m`;
}

function HcIconDni({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="9" cy="12" r="2" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M13.5 10.5h5M13.5 13.5h3.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HcIconCheck({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M5 12.5 10 17.5 19 7.5"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HcParam({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{value || "—"}</p>
    </div>
  );
}

function HcTextBlock({ label, value, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 bg-slate-50",
    orange: "border-orange-100 bg-[#fff4eb]",
    blue: "border-sky-100 bg-sky-50",
  };
  return (
    <div className={`rounded-xl border px-3 py-3 shadow-sm ${tones[tone] || tones.slate}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">{value || "—"}</p>
    </div>
  );
}
