"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ConsultaForm,
  DetalleConsulta,
} from "@/components/clinica/HistoriasSection";
import { formatDateTime } from "@/components/clinica/ui";
import { IconEye, IconFile, IconPlus } from "@/components/clinica/v3/icons";
import {
  V3Badge,
  V3Empty,
  V3KpiCard,
  V3Modal,
  V3PageHeader,
  V3Search,
  v3PrimaryBtn,
} from "@/components/clinica/v3/ui";
import {
  estadoConsultaUi,
  listarClientes,
  listarConsultas,
  listarPacientes,
  listarVeterinarios,
} from "@/lib/chapitas/clinicaOps";

function vetNombre(consulta) {
  return consulta.firmado_por || consulta.clinica_veterinarios?.nombre || "—";
}

export default function HistorialesSectionV3({
  clinicaId,
  focusConsultaId = null,
  onFocusConsultaConsumed,
}) {
  const [consultas, setConsultas] = useState([]);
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
    return consultas.filter((c) => {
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
    });
  }, [consultas, busqueda, tab, clinicaId]);

  const selected = useMemo(
    () => consultas.find((c) => c.id === selectedId) || null,
    [consultas, selectedId],
  );

  function closeDetalle() {
    setSelectedId(null);
    setAutoOpenDoc(null);
    setStartEditingDetalle(false);
  }

  return (
    <div className="space-y-6">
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

      <div className="grid gap-4 sm:grid-cols-3">
        <V3KpiCard
          tone="blue"
          label="Total consultas"
          value={String(consultas.length)}
          hint="Registros en la clínica"
          icon={<IconFile className="h-5 w-5" />}
        />
        <V3KpiCard
          tone="yellow"
          label="Borradores"
          value={String(borradores.length)}
          hint={
            pendientes.length
              ? `${pendientes.length} pendientes de completar`
              : "Sin firmar"
          }
          icon={<IconFile className="h-5 w-5" />}
        />
        <V3KpiCard
          tone="green"
          label="Firmadas"
          value={String(firmadas.length)}
          hint="Consultas firmadas"
          icon={<IconFile className="h-5 w-5" />}
        />
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[
          { id: "todos", label: "Todos", count: consultas.length },
          { id: "pendientes", label: "Pendientes", count: pendientes.length, badge: "red" },
          { id: "borradores", label: "Borradores", count: borradores.length },
          { id: "firmadas", label: "Firmadas", count: firmadas.length },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 text-sm font-medium transition ${
              tab === item.id
                ? "border-b-2 border-[#f37021] text-[#f37021]"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {item.label}
            {item.count > 0 ? (
              <span
                className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                  item.badge === "red"
                    ? "bg-red-100 text-red-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="w-full max-w-md">
            <V3Search
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por mascota, motivo, veterinario…"
            />
          </div>
        </div>

        {loading ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">Cargando historiales…</p>
        ) : filtrados.length === 0 ? (
          <div className="px-5 py-10">
            <V3Empty
              message={
                consultas.length === 0
                  ? "Todavía no hay consultas. Creá la primera con Nueva consulta."
                  : "No hay resultados con los filtros actuales."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Mascota</th>
                  <th className="px-5 py-3">Motivo</th>
                  <th className="px-5 py-3">Veterinario</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtrados.map((c) => {
                  const estado = estadoConsultaUi(c, clinicaId);
                  const compartida = c.clinica_id && c.clinica_id !== clinicaId;
                  return (
                    <tr key={c.id} className="text-slate-700 hover:bg-slate-50/80">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{formatDateTime(c.fecha)}</p>
                        <p className="text-xs text-slate-400">
                          Mod.{" "}
                          {formatDateTime(
                            c.actualizado_en || c.cerrado_en || c.creado_en || c.fecha,
                          )}
                        </p>
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {c.clinica_pacientes?.nombre || "Paciente"}
                        {compartida ? (
                          <span className="mt-0.5 block text-xs font-normal text-slate-400">
                            {c.clinicas?.nombre || "Otra clínica"}
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[16rem] px-5 py-3">
                        <p className="truncate text-slate-700">{c.motivo || "Consulta"}</p>
                        {c.diagnostico ? (
                          <p className="truncate text-xs text-slate-400">{c.diagnostico}</p>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-slate-700">{vetNombre(c)}</td>
                      <td className="px-5 py-3">
                        <V3Badge tone={estado.tone}>{estado.label}</V3Badge>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            title={estado.pendiente && estado.propia ? "Completar" : "Ver"}
                            aria-label={`${estado.pendiente && estado.propia ? "Completar" : "Ver"} consulta de ${c.clinica_pacientes?.nombre || "paciente"}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                            onClick={() => {
                              setStartEditingDetalle(Boolean(estado.pendiente && estado.propia));
                              setSelectedId(c.id);
                            }}
                          >
                            <IconEye />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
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
        title={
          selected
            ? `Historia clínica · ${selected.clinica_pacientes?.nombre || "Paciente"}`
            : "Historia clínica"
        }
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
