"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ConsultaForm,
  DetalleConsulta,
} from "@/components/clinica/HistoriasSection";
import { formatDate } from "@/components/clinica/ui";
import {
  IconCalendar,
  IconList,
  IconPlus,
  IconSearch,
} from "@/components/clinica/v3/icons";
import {
  V3Empty,
  V3Modal,
  V3PageHeader,
} from "@/components/clinica/v3/ui";
import { ConsultaHistorialTable } from "@/components/hc/ConsultaHistorialTable";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import {
  addDaysISO,
  estadoConsultaUi,
  listarArchivosPorConsultaIds,
  listarClientes,
  listarConsultas,
  listarPacientes,
  listarVeterinarios,
} from "@/lib/chapitas/clinicaOps";
import {
  buildConsultaText,
  downloadTextFile,
} from "@/lib/chapitas/tutorPortal";
import { parseAppDate } from "@/lib/dateFormat";

const HIST_TABS = [
  { id: "todos", label: "Todos" },
  { id: "pendientes", label: "Por completar" },
  { id: "borradores", label: "Borradores" },
  { id: "firmadas", label: "Firmadas" },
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

function slugNombre(nombre) {
  return String(nombre || "mascota")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "mascota";
}

export default function HistorialesSectionV3({
  clinicaId,
  focusConsultaId = null,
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
  /** null | string | string[] */
  const [autoOpenDoc, setAutoOpenDoc] = useState(null);
  const [startEditingDetalle, setStartEditingDetalle] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [c, p, cl, v] = await Promise.all([
        listarConsultas(clinicaId),
        listarPacientes(clinicaId),
        listarClientes(clinicaId),
        listarVeterinarios(clinicaId),
      ]);
      setConsultas(c);
      setPacientes(p);
      setClientes(cl);
      setVets(v);
      const archivosRows = await listarArchivosPorConsultaIds(
        (c || []).map((row) => row.id),
      );
      setArchivos(archivosRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las historias.");
    } finally {
      setLoading(false);
    }
  }, [clinicaId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!focusConsultaId) return;
    let cancelled = false;
    setTab("pendientes");
    setVistaFecha("todos");
    setStartEditingDetalle(true);
    setSelectedId(focusConsultaId);
    const yaEsta = consultas.some((c) => String(c.id) === String(focusConsultaId));
    if (yaEsta) {
      onFocusConsultaConsumed?.();
      return undefined;
    }
    void load().finally(() => {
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

  const pendientes = useMemo(
    () => porFecha.filter((c) => estadoConsultaUi(c, clinicaId).key === "por_completar"),
    [porFecha, clinicaId],
  );
  const borradores = useMemo(
    () => porFecha.filter((c) => estadoConsultaUi(c, clinicaId).key === "borrador"),
    [porFecha, clinicaId],
  );
  const firmadas = useMemo(
    () => porFecha.filter((c) => estadoConsultaUi(c, clinicaId).key === "firmada"),
    [porFecha, clinicaId],
  );

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return [...porFecha]
      .filter((c) => {
        const estado = estadoConsultaUi(c, clinicaId);
        if (tab === "pendientes" && estado.key !== "por_completar") return false;
        if (tab === "borradores" && estado.key !== "borrador") return false;
        if (tab === "firmadas" && estado.key !== "firmada") return false;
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
    pendientes: pendientes.length,
    borradores: borradores.length,
    firmadas: firmadas.length,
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
    setAutoOpenDoc(null);
    setStartEditingDetalle(false);
  }

  usePanelNestedView(isActive && Boolean(selectedId), () => {
    if (!selectedId) return false;
    closeDetalle();
    return true;
  });

  function openConsulta(c) {
    const estado = estadoConsultaUi(c, clinicaId);
    setStartEditingDetalle(Boolean(estado.pendiente && estado.propia));
    setSelectedId(c.id);
  }

  function descargarConsulta(c) {
    const nombre = c.clinica_pacientes?.nombre || "mascota";
    downloadTextFile(
      `consulta-${slugNombre(nombre)}-${String(c.fecha || "").slice(0, 10)}.txt`,
      buildConsultaText(c),
    );
  }

  return (
    <div className="space-y-5">
      <V3PageHeader
        title="Historias clínicas"
        subtitle="Diagnósticos, evolución y documentación"
      />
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
                  className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                    item.id === "pendientes"
                      ? "bg-orange-100 text-orange-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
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
            <V3Empty
              message={
                consultas.length === 0
                  ? "Todavía no hay historias clínicas. Creá la primera con +."
                  : vistaFecha === "hoy"
                    ? "No hay historias clínicas en este día."
                    : "No hay resultados con los filtros actuales."
              }
            />
          ) : (
            <div className="-mx-4 sm:-mx-5">
              <ConsultaHistorialTable
                consultas={filtrados}
                archivos={archivos}
                clinicaId={clinicaId}
                scrollClassName={LISTA_SCROLL_CLASS}
                onOpen={openConsulta}
                onDownload={descargarConsulta}
              />
            </div>
          )}
        </div>
      </section>

      <V3Modal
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
            await load();
            if (saved?.id) {
              setSelectedId(saved.id);
              const docs =
                Array.isArray(meta?.abrirDocs) && meta.abrirDocs.length
                  ? meta.abrirDocs
                  : [
                      meta?.abrirReceta ? "receta" : null,
                      meta?.abrirPedido ? "pedido" : null,
                    ].filter(Boolean);
              if (docs.length) setAutoOpenDoc(docs);
            }
          }}
          onCancel={() => setNuevoOpen(false)}
        />
      </V3Modal>

      <V3Modal
        open={Boolean(selectedId)}
        size="xl"
        title={selected?.clinica_pacientes?.nombre || "Historia clínica"}
        onClose={closeDetalle}
      >
        {selectedId ? (
          <DetalleConsulta
            key={selectedId}
            clinicaId={clinicaId}
            consultaId={selectedId}
            vets={vets}
            hideBack
            onBack={closeDetalle}
            startEditing={startEditingDetalle}
            autoOpenDoc={autoOpenDoc}
            onAutoOpenDocConsumed={() => setAutoOpenDoc(null)}
            onOpenPaciente={onOpenPaciente}
            onChanged={async () => {
              setStartEditingDetalle(false);
              await load();
            }}
          />
        ) : null}
      </V3Modal>
    </div>
  );
}
