"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ConsultaForm,
  DetalleConsulta,
} from "@/components/clinica/HistoriasSection";
import { formatDateTime } from "@/components/clinica/ui";
import { IconPlus } from "@/components/clinica/v3/icons";
import {
  V3Avatar,
  V3Badge,
  V3Empty,
  V3Modal,
  V3PageHeader,
  V3Search,
  v3PrimaryBtn,
} from "@/components/clinica/v3/ui";
import {
  archivosConsultaPorTipo,
  IconDescargar,
  IconVer,
} from "@/components/hc/ConsultaHistorialUi";
import {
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

const HIST_TABS = [
  { id: "todos", label: "Todos" },
  { id: "pendientes", label: "Por completar" },
  { id: "borradores", label: "Borradores" },
  { id: "firmadas", label: "Firmadas" },
];

function especieRaza(paciente) {
  const especie = paciente?.especie?.trim() || "";
  const raza = paciente?.raza?.trim() || "";
  if (especie && raza) return `${especie} · ${raza}`;
  return especie || raza || "";
}

/** Nombre de vet sin “· Mat. …” (firmado_por a veces lo incluye). */
function nombreVeterinario(consulta) {
  const desdeRelacion = consulta?.clinica_veterinarios?.nombre?.trim();
  if (desdeRelacion) return desdeRelacion;
  const firmado = String(consulta?.firmado_por || "").trim();
  if (!firmado) return "—";
  return firmado.replace(/\s*·\s*Mat\.\s*.+$/i, "").trim() || "—";
}

function MascotaCell({ consulta }) {
  const paciente = consulta.clinica_pacientes;
  const nombre = paciente?.nombre || "Paciente";
  const sub = especieRaza(paciente);
  const foto = paciente?.foto_url;
  const fecha = formatDateTime(consulta.fecha);

  return (
    <div className="flex min-w-0 items-center gap-3">
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={foto}
          alt=""
          className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
        />
      ) : (
        <V3Avatar name={nombre} tone="orange" />
      )}
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-900">{nombre}</p>
        {sub ? <p className="truncate text-xs text-slate-500">{sub}</p> : null}
        {fecha && fecha !== "—" ? (
          <p className="truncate text-xs tabular-nums text-slate-500">{fecha}</p>
        ) : null}
      </div>
    </div>
  );
}

function CampoClinico({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-slate-900">{value || "—"}</p>
    </div>
  );
}

function slugNombre(nombre) {
  return String(nombre || "mascota")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "mascota";
}

function AccionesConsulta({ consulta, archivos, onOpen, onDownload }) {
  const recetas = archivosConsultaPorTipo(archivos, consulta.id, ["receta"]);
  const estudios = archivosConsultaPorTipo(archivos, consulta.id, [
    "pedido_estudio",
    "estudio",
  ]);

  return (
    <div
      className="flex shrink-0 items-center justify-end gap-0.5 sm:gap-1"
      onClick={(e) => e.stopPropagation()}
    >
      {recetas.map((archivo, idx) => (
        <a
          key={archivo.id || `receta-${idx}`}
          href={archivo.url}
          target="_blank"
          rel="noreferrer"
          download={archivo.nombre || "receta.jpg"}
          className="grid size-8 place-items-center rounded-full bg-[#FFF1E8] text-xs font-bold text-[#F26419] hover:bg-[#ffe4d1]"
          aria-label={
            recetas.length > 1
              ? `Ver o descargar receta ${idx + 1}`
              : "Ver o descargar receta"
          }
          title={recetas.length > 1 ? `Receta ${idx + 1}` : "Receta"}
        >
          {recetas.length > 1 ? `R${idx + 1}` : "R"}
        </a>
      ))}
      {estudios.map((archivo, idx) => (
        <a
          key={archivo.id || `estudio-${idx}`}
          href={archivo.url}
          target="_blank"
          rel="noreferrer"
          download={archivo.nombre || "pedido-estudio.jpg"}
          className="grid size-8 place-items-center rounded-full bg-[#FFF1E8] text-xs font-bold text-[#F26419] hover:bg-[#ffe4d1]"
          aria-label={
            estudios.length > 1
              ? `Ver o descargar pedido de estudio ${idx + 1}`
              : "Ver o descargar pedido de estudio"
          }
          title={
            estudios.length > 1
              ? `Pedido de estudio ${idx + 1}`
              : "Pedido de estudio"
          }
        >
          {estudios.length > 1 ? `E${idx + 1}` : "E"}
        </a>
      ))}
      <button
        type="button"
        onClick={() => onDownload?.(consulta)}
        className="grid size-8 place-items-center rounded-full text-[#F26419] hover:bg-[#FFF1E8]"
        aria-label="Descargar consulta"
        title="Descargar consulta"
      >
        <IconDescargar className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => onOpen?.(consulta)}
        className="grid size-8 place-items-center rounded-full text-[#F26419] hover:bg-[#FFF1E8]"
        aria-label="Ver historia clínica"
        title="Ver historia clínica"
      >
        <IconVer className="h-5 w-5" />
      </button>
    </div>
  );
}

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

  const pendientes = useMemo(
    () => consultas.filter((c) => estadoConsultaUi(c, clinicaId).key === "por_completar"),
    [consultas, clinicaId],
  );
  const borradores = useMemo(
    () => consultas.filter((c) => estadoConsultaUi(c, clinicaId).key === "borrador"),
    [consultas, clinicaId],
  );
  const firmadas = useMemo(
    () => consultas.filter((c) => estadoConsultaUi(c, clinicaId).key === "firmada"),
    [consultas, clinicaId],
  );

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return [...consultas]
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
          <V3Search
            value={busqueda}
            onChange={setBusqueda}
            placeholder="Buscar por mascota, veterinario, motivo o diagnóstico…"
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
            <div className="-mx-4 overflow-x-auto sm:-mx-5">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3 sm:px-5">Mascota</th>
                    <th className="px-3 py-3">Veterinario</th>
                    <th className="px-3 py-3">
                      <span className="sr-only">Motivo y diagnóstico</span>
                    </th>
                    <th className="px-4 py-3 sm:px-5">Estado</th>
                    <th className="px-4 py-3 text-right sm:px-5">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtrados.map((c) => {
                    const estado = estadoConsultaUi(c, clinicaId);
                    return (
                      <tr
                        key={c.id}
                        className="cursor-pointer transition hover:bg-slate-50/80"
                        onClick={() => openConsulta(c)}
                      >
                        <td className="px-4 py-3 sm:px-5">
                          <MascotaCell consulta={c} />
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-900">
                          {nombreVeterinario(c)}
                        </td>
                        <td className="max-w-[22rem] px-3 py-3">
                          <div className="space-y-2">
                            <CampoClinico label="Motivo" value={c.motivo} />
                            <CampoClinico label="Diagnóstico" value={c.diagnostico} />
                          </div>
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          <V3Badge tone={estado.tone}>{estado.label}</V3Badge>
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          <AccionesConsulta
                            consulta={c}
                            archivos={archivos}
                            onOpen={openConsulta}
                            onDownload={descargarConsulta}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
