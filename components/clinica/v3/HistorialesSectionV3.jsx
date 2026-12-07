"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ConsultaForm,
  DetalleConsulta,
} from "@/components/clinica/HistoriasSection";
import { ConsultaHistorialList } from "@/components/hc/ConsultaHistorialUi";
import { IconPlus } from "@/components/clinica/v3/icons";
import {
  V3Empty,
  V3Modal,
  V3PageHeader,
  V3Search,
  v3PrimaryBtn,
} from "@/components/clinica/v3/ui";
import {
  estadoConsultaUi,
  listarArchivosPorConsultaIds,
  listarClientes,
  listarConsultas,
  listarPacientes,
  listarVeterinarios,
} from "@/lib/chapitas/clinicaOps";

const CONSULTAS_SCROLL_CLASS = "max-h-[22rem] overflow-y-auto overscroll-contain pr-1";

const HIST_TABS = [
  { id: "todos", label: "Todos" },
  { id: "pendientes", label: "Por completar" },
  { id: "borradores", label: "Borradores" },
  { id: "firmadas", label: "Firmadas" },
];

export default function HistorialesSectionV3({
  clinicaId,
  focusConsultaId = null,
  onFocusConsultaConsumed,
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
  const [selectedId, setSelectedId] = useState(null);
  const [nuevoOpen, setNuevoOpen] = useState(false);
  /** null | "receta" | "pedido" */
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
      const archivosRows = await listarArchivosPorConsultaIds((c || []).map((row) => row.id));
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
    setStartEditingDetalle(true);
    setSelectedId(focusConsultaId);
    void load().finally(() => {
      if (!cancelled) onFocusConsultaConsumed?.();
    });
    return () => {
      cancelled = true;
    };
    // Solo reaccionar al id entrante (evitar re-disparos por callbacks inline).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusConsultaId]);

  const borradores = useMemo(
    () => consultas.filter((c) => !c.cerrada),
    [consultas],
  );
  const firmadas = useMemo(() => consultas.filter((c) => c.cerrada), [consultas]);
  const pendientes = useMemo(
    () => borradores.filter((c) => estadoConsultaUi(c, clinicaId).pendiente),
    [borradores, clinicaId],
  );

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return [...consultas]
      .filter((c) => {
        if (tab === "borradores" && c.cerrada) return false;
        if (tab === "pendientes" && !estadoConsultaUi(c, clinicaId).pendiente) return false;
        if (tab === "firmadas" && !c.cerrada) return false;
        if (!q) return true;
        const haystack = [
          c.clinica_pacientes?.nombre,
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
  }, [consultas, busqueda, tab, clinicaId]);

  const selected = useMemo(
    () => consultas.find((c) => c.id === selectedId) || null,
    [consultas, selectedId],
  );

  const tabCounts = {
    todos: consultas.length,
    pendientes: pendientes.length,
    borradores: borradores.length,
    firmadas: firmadas.length,
  };

  function closeDetalle() {
    setSelectedId(null);
    setAutoOpenDoc(null);
    setStartEditingDetalle(false);
  }

  function openConsulta(c) {
    const estado = estadoConsultaUi(c, clinicaId);
    setStartEditingDetalle(Boolean(estado.pendiente && estado.propia));
    setSelectedId(c.id);
  }

  return (
    <div className="space-y-5">
      <V3PageHeader
        title="Historiales clínicos"
        subtitle="Consultas, diagnósticos y evolución médica"
        action={
          <button type="button" className={v3PrimaryBtn} onClick={() => setNuevoOpen(true)}>
            <IconPlus />
            Nueva consulta
          </button>
        }
      />

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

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
                {count > 0 ? (
                  <span
                    className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                      item.id === "pendientes"
                        ? "bg-red-100 text-red-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-4 w-full max-w-md">
          <V3Search
            value={busqueda}
            onChange={setBusqueda}
            placeholder="Buscar por mascota, motivo, veterinario…"
          />
        </div>

        <div className="mt-4">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Cargando historiales…</p>
          ) : filtrados.length === 0 ? (
            <V3Empty
              message={
                consultas.length === 0
                  ? "Todavía no hay consultas. Creá la primera con Nueva consulta."
                  : "No hay resultados con los filtros actuales."
              }
            />
          ) : (
            <div className={CONSULTAS_SCROLL_CLASS}>
              <ConsultaHistorialList
                consultas={filtrados}
                archivos={archivos}
                emptyText="Sin consultas."
                onOpen={openConsulta}
                titlePrefixFor={(c) =>
                  `${c.clinica_pacientes?.nombre || "Paciente"} · `
                }
                metaSuffixFor={(c) => {
                  const estado = estadoConsultaUi(c, clinicaId);
                  const compartida = c.clinica_id && c.clinica_id !== clinicaId;
                  const vet =
                    c.firmado_por || c.clinica_veterinarios?.nombre || null;
                  return (
                    <p className="text-xs text-stone-500">
                      {estado.label}
                      {vet ? ` · ${vet}` : ""}
                      {compartida
                        ? ` · compartida (${c.clinicas?.nombre || "otra clínica"})`
                        : ""}
                    </p>
                  );
                }}
              />
            </div>
          )}
        </div>
      </section>

      <V3Modal
        open={nuevoOpen}
        size="lg"
        title="Nueva consulta"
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
