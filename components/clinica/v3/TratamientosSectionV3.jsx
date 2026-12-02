"use client";

import { useEffect, useMemo, useState } from "react";

import { formatDate } from "@/components/clinica/ui";
import { IconPill, IconPlus } from "@/components/clinica/v3/icons";
import {
  V3Badge,
  V3Card,
  V3Empty,
  V3KpiCard,
  V3PageHeader,
  v3PrimaryBtn,
} from "@/components/clinica/v3/ui";
import { listarPacientes, listarTratamientosPaciente } from "@/lib/chapitas/clinicaOps";

const HOY = () => new Date().toISOString().slice(0, 10);

function clasificarTratamiento(t, hoy) {
  const fin = t.fecha_fin ? String(t.fecha_fin).slice(0, 10) : null;
  const inicio = t.fecha_inicio ? String(t.fecha_inicio).slice(0, 10) : null;
  const activoFlag = t.activo !== false;

  if (!activoFlag || (fin && fin < hoy)) {
    return "completado";
  }
  if (inicio && inicio > hoy) {
    return "pendiente";
  }
  if (activoFlag && (!fin || fin >= hoy)) {
    return "activo";
  }
  return "completado";
}

export default function TratamientosSectionV3({ clinicaId, onIrHistoriales }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tratamientos, setTratamientos] = useState([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const pacientes = await listarPacientes(clinicaId);
        const slice = pacientes.slice(0, 40);
        const results = await Promise.all(
          slice.map(async (p) => {
            const rows = await listarTratamientosPaciente(p.id);
            const dueño = p.clinica_clientes?.nombre_completo || "—";
            return rows.map((t) => ({
              ...t,
              pacienteNombre: p.nombre,
              pacienteId: p.id,
              duenoNombre: dueño,
            }));
          }),
        );
        if (!cancelled) {
          setTratamientos(results.flat());
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar los tratamientos.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [clinicaId]);

  const hoy = HOY();

  const { activos, pendientes, completados, activosLista } = useMemo(() => {
    const counts = { activo: 0, pendiente: 0, completado: 0 };
    const activosRows = [];
    for (const t of tratamientos) {
      const estado = clasificarTratamiento(t, hoy);
      counts[estado] += 1;
      if (estado === "activo") activosRows.push(t);
    }
    return {
      activos: counts.activo,
      pendientes: counts.pendiente,
      completados: counts.completado,
      activosLista: activosRows.sort((a, b) =>
        String(b.fecha_inicio || "").localeCompare(String(a.fecha_inicio || "")),
      ),
    };
  }, [tratamientos, hoy]);

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando tratamientos…</p>;
  }

  return (
    <div className="space-y-6">
      <V3PageHeader
        title="Gestión de Tratamientos"
        subtitle="Medicación y planes terapéuticos en curso"
        action={
          onIrHistoriales ? (
            <button type="button" className={v3PrimaryBtn} onClick={onIrHistoriales}>
              <IconPlus />
              Gestionar en historiales
            </button>
          ) : null
        }
      />

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <V3KpiCard
          tone="green"
          label="Activos"
          value={String(activos)}
          hint="En curso hoy"
          icon={<IconPill className="h-5 w-5" />}
        />
        <V3KpiCard
          tone="yellow"
          label="Pendientes"
          value={String(pendientes)}
          hint="Por iniciar"
          icon={<IconPill className="h-5 w-5" />}
        />
        <V3KpiCard
          tone="blue"
          label="Completados"
          value={String(completados)}
          hint="Finalizados o dados de baja"
          icon={<IconPill className="h-5 w-5" />}
        />
      </div>

      <V3Card title="Tratamientos activos">
        {activosLista.length === 0 ? (
          <div className="space-y-3">
            <V3Empty message="No hay tratamientos activos en las últimas 40 mascotas consultadas." />
            {onIrHistoriales ? (
              <div className="text-center">
                <button type="button" className={v3PrimaryBtn} onClick={onIrHistoriales}>
                  Abrir historiales para cargar tratamientos
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {activosLista.map((t) => (
              <li
                key={t.id}
                className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <IconPill className="h-5 w-5" />
                  </span>
                  <V3Badge tone="green">Activo</V3Badge>
                </div>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {t.titulo || "Tratamiento"}
                </p>
                <p className="text-sm text-slate-600">{t.pacienteNombre}</p>
                <p className="text-xs text-slate-500">Dueño: {t.duenoNombre}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {t.fecha_inicio ? `Desde ${formatDate(t.fecha_inicio)}` : "Sin fecha de inicio"}
                  {t.fecha_fin ? ` · Hasta ${formatDate(t.fecha_fin)}` : t.de_por_vida ? " · De por vida" : ""}
                </p>
                {t.detalle ? (
                  <p className="mt-2 rounded-lg bg-white/80 px-3 py-2 text-sm text-slate-700">
                    <span className="font-medium text-slate-600">Instrucciones: </span>
                    {t.detalle}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </V3Card>
    </div>
  );
}