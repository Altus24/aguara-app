"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { formatDate } from "@/components/clinica/ui";
import { IconFile, IconPlus } from "@/components/clinica/v3/icons";
import {
  V3Avatar,
  V3Badge,
  V3Card,
  V3Empty,
  V3Modal,
  V3PageHeader,
  V3Search,
  v3PrimaryBtn,
  v3SecondaryBtn,
} from "@/components/clinica/v3/ui";
import { listarConsultas, listarPacientes } from "@/lib/chapitas/clinicaOps";

function vetNombre(consulta) {
  return consulta.firmado_por || consulta.clinica_veterinarios?.nombre || "—";
}

export default function HistorialesSectionV3({ clinicaId }) {
  const [search, setSearch] = useState("");
  const [pacientes, setPacientes] = useState([]);
  const [pacientesLoading, setPacientesLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [consultas, setConsultas] = useState([]);
  const [consultasLoading, setConsultasLoading] = useState(false);
  const [nuevoOpen, setNuevoOpen] = useState(false);

  const loadPacientes = useCallback(async () => {
    setPacientesLoading(true);
    setError("");
    try {
      const rows = await listarPacientes(clinicaId, search);
      setPacientes(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar las mascotas.");
    } finally {
      setPacientesLoading(false);
    }
  }, [clinicaId, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPacientes();
    }, search ? 280 : 0);
    return () => clearTimeout(timer);
  }, [loadPacientes, search]);

  const selected = useMemo(
    () => pacientes.find((p) => p.id === selectedId) || null,
    [pacientes, selectedId],
  );

  useEffect(() => {
    if (!selectedId) {
      setConsultas([]);
      return undefined;
    }
    let cancelled = false;
    async function loadConsultas() {
      setConsultasLoading(true);
      try {
        const rows = await listarConsultas(clinicaId, { pacienteId: selectedId });
        if (!cancelled) setConsultas(rows);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el historial.");
          setConsultas([]);
        }
      } finally {
        if (!cancelled) setConsultasLoading(false);
      }
    }
    loadConsultas();
    return () => {
      cancelled = true;
    };
  }, [clinicaId, selectedId]);

  return (
    <div className="space-y-6">
      <V3PageHeader
        title="Historiales Clínicos"
        subtitle="Consultas y evolución médica por mascota"
        action={
          <button type="button" className={v3PrimaryBtn} onClick={() => setNuevoOpen(true)}>
            <IconPlus />
            Nuevo Registro
          </button>
        }
      />

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
        <V3Card title="Mascotas">
          <V3Search
            value={search}
            onChange={setSearch}
            placeholder="Buscar por nombre, especie o raza…"
          />
          <div className="mt-4 max-h-[min(28rem,60vh)] overflow-y-auto">
            {pacientesLoading ? (
              <p className="py-6 text-center text-sm text-slate-500">Cargando…</p>
            ) : pacientes.length === 0 ? (
              <V3Empty message="No hay mascotas que coincidan con la búsqueda." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {pacientes.map((p) => {
                  const active = p.id === selectedId;
                  const dueño = p.clinica_clientes?.nombre_completo || "Dueño sin nombre";
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(p.id)}
                        className={`flex w-full items-center gap-3 px-2 py-3 text-left transition ${
                          active ? "rounded-lg bg-[#fff4eb]" : "hover:bg-slate-50"
                        }`}
                      >
                        <V3Avatar name={p.nombre} tone={active ? "blue" : "gray"} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">{p.nombre}</p>
                          <p className="truncate text-xs text-slate-500">{dueño}</p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </V3Card>

        <V3Card
          title={
            selected
              ? `Historial Médico: ${selected.nombre}`
              : "Historial Médico"
          }
        >
          <div className="mb-4 flex gap-1 border-b border-slate-200">
            <span className="border-b-2 border-[#f37021] px-3 py-2 text-sm font-medium text-[#f37021]">
              Línea de Tiempo
            </span>
            <span className="cursor-default px-3 py-2 text-sm text-slate-400" title="Próximamente">
              Resumen
            </span>
          </div>

          {!selected ? (
            <V3Empty message="Seleccioná una mascota para ver su historial clínico." />
          ) : consultasLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Cargando consultas…</p>
          ) : consultas.length === 0 ? (
            <V3Empty message={`${selected.nombre} aún no tiene consultas registradas.`} />
          ) : (
            <ul className="relative space-y-4 pl-2">
              <span
                className="absolute bottom-2 left-[1.15rem] top-2 w-px bg-slate-200"
                aria-hidden
              />
              {consultas.map((c) => {
                const motivoDiag = [c.motivo, c.diagnostico].filter(Boolean).join(" · ") || "Consulta";
                const tratamiento = c.tratamiento || c.medicacion || "—";
                return (
                  <li key={c.id} className="relative pl-10">
                    <span
                      className="absolute left-0 top-5 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#fff4eb] text-[#f37021] shadow-sm"
                      aria-hidden
                    >
                      <IconFile className="h-4 w-4" />
                    </span>
                    <article className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {formatDate(c.fecha)}
                        </p>
                        <V3Badge tone="blue">{vetNombre(c)}</V3Badge>
                      </div>
                      <p className="mt-2 text-sm text-slate-800">
                        <span className="font-medium text-slate-600">Motivo / diagnóstico: </span>
                        {motivoDiag}
                      </p>
                      <p className="mt-1 text-sm text-slate-700">
                        <span className="font-medium text-slate-600">Tratamiento: </span>
                        {tratamiento}
                      </p>
                      {c.observaciones ? (
                        <p className="mt-1 text-sm text-slate-600">
                          <span className="font-medium">Observaciones: </span>
                          {c.observaciones}
                        </p>
                      ) : null}
                      <p className="mt-2 text-xs text-slate-500">
                        Veterinario: {vetNombre(c)}
                      </p>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </V3Card>
      </div>

      <V3Modal
        open={nuevoOpen}
        title="Nuevo registro clínico"
        onClose={() => setNuevoOpen(false)}
        footer={
          <>
            <button type="button" className={v3SecondaryBtn} onClick={() => setNuevoOpen(false)}>
              Cerrar
            </button>
            <button
              type="button"
              className={v3PrimaryBtn}
              onClick={() => setNuevoOpen(false)}
            >
              Entendido
            </button>
          </>
        }
      >
        <p className="leading-relaxed text-slate-600">
          Para registrar una consulta nueva usá la sección <strong>Historias</strong> del panel
          clásico o el flujo desde una cita en agenda. Este módulo v3 muestra el historial por
          mascota.
        </p>
        <p className="mt-3 text-sm text-slate-500">
          Podés seleccionar una mascota a la izquierda para revisar visitas anteriores en la línea
          de tiempo.
        </p>
      </V3Modal>
    </div>
  );
}