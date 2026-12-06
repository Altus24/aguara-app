"use client";

import { useEffect, useState } from "react";

import {
  IconCalendar,
  IconClock,
  IconFile,
  IconPaw,
} from "@/components/clinica/v3/icons";
import {
  V3Card,
  V3Empty,
  V3KpiCard,
  V3PageHeader,
} from "@/components/clinica/v3/ui";
import { formatDateTime } from "@/components/tutor/ui";
import {
  enVentanaRecordatorio,
} from "@/lib/chapitas/recordatoriosVentana";
import {
  historialClinicoTutor,
  listarCitasTutor,
  listarMascotasTutorCompletas,
  listarSolicitudesCompartirTutor,
  listarSolicitudesPerfilTutor,
} from "@/lib/chapitas/tutorPortal";

export default function DashboardSectionV3({ tutor, onNavigate }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mascotasCount, setMascotasCount] = useState(0);
  const [citasProximas, setCitasProximas] = useState([]);
  const [recordatoriosCount, setRecordatoriosCount] = useState(0);
  const [solicitudesCount, setSolicitudesCount] = useState(0);
  const [consultasRecientes, setConsultasRecientes] = useState([]);

  useEffect(() => {
    if (!tutor?.id) return undefined;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [mascotasData, citasData, historial, sols, shares] = await Promise.all([
          listarMascotasTutorCompletas(tutor.id, tutor.email),
          listarCitasTutor(tutor.id, tutor.email),
          historialClinicoTutor(tutor.id, tutor.email).catch(() => ({
            consultas: [],
            vacunas: [],
            desparasitaciones: [],
            recordatorios: [],
          })),
          listarSolicitudesPerfilTutor(tutor.id, { soloPendientes: true }).catch(() => []),
          listarSolicitudesCompartirTutor(tutor.id, { soloPendientes: true }).catch(() => []),
        ]);
        if (cancelled) return;

        const recordatorios = [
          ...(historial.vacunas || []).map((v) => ({
            fecha: v.proxima_fecha,
          })),
          ...(historial.desparasitaciones || []).map((d) => ({
            fecha: d.proxima_fecha,
          })),
          ...(historial.recordatorios || []).map((r) => ({
            fecha: r.fecha_proxima,
          })),
        ].filter((r) => enVentanaRecordatorio(r.fecha));

        setMascotasCount((mascotasData.mascotas || []).length);
        setCitasProximas((citasData.proximas || []).slice(0, 5));
        setRecordatoriosCount(recordatorios.length);
        setSolicitudesCount((sols?.length || 0) + (shares?.length || 0));
        setConsultasRecientes((historial.consultas || []).slice(0, 5));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el resumen.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [tutor?.id, tutor?.email]);

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando resumen…</p>;
  }

  if (error) {
    return (
      <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
        {error}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <V3PageHeader
        title={`Hola, ${tutor.nombre_completo?.split(" ")[0] || "tutor"}`}
        subtitle="Resumen de tus mascotas, citas y recordatorios"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" className="text-left" onClick={() => onNavigate?.("mascotas")}>
          <V3KpiCard
            tone="blue"
            label="Mascotas"
            value={String(mascotasCount)}
            hint="Ver fichas"
            icon={<IconPaw className="h-5 w-5" />}
          />
        </button>
        <button type="button" className="text-left" onClick={() => onNavigate?.("agenda")}>
          <V3KpiCard
            tone="green"
            label="Próximas citas"
            value={String(citasProximas.length)}
            hint="Ir a agenda"
            icon={<IconCalendar className="h-5 w-5" />}
          />
        </button>
        <button type="button" className="text-left" onClick={() => onNavigate?.("recordatorios")}>
          <V3KpiCard
            tone="yellow"
            label="Recordatorios"
            value={String(recordatoriosCount)}
            hint="Vacunas y cuidados"
            icon={<IconClock className="h-5 w-5" />}
          />
        </button>
        <button type="button" className="text-left" onClick={() => onNavigate?.("perfil")}>
          <V3KpiCard
            tone="purple"
            label="Solicitudes"
            value={String(solicitudesCount)}
            hint="Permisos y perfil"
            icon={<IconFile className="h-5 w-5" />}
          />
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <V3Card
          title="Próximas citas"
          action={
            <button
              type="button"
              className="text-sm font-medium text-[#f37021] hover:text-[#d85a12]"
              onClick={() => onNavigate?.("agenda")}
            >
              Ver todas
            </button>
          }
        >
          {citasProximas.length ? (
            <ul className="divide-y divide-slate-100">
              {citasProximas.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {c.clinica_pacientes?.nombre || c.mascota_nombre || "Mascota"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {c.clinicas?.nombre || c.clinica_nombre || "Clínica"}
                      {c.clinica_servicios?.nombre ? ` · ${c.clinica_servicios.nombre}` : ""}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs tabular-nums text-slate-500">
                    {formatDateTime(c.inicio || c.fecha)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <V3Empty message="Sin citas próximas. Cuando reserves un turno, aparece acá." />
          )}
        </V3Card>

        <V3Card
          title="Historial reciente"
          action={
            <button
              type="button"
              className="text-sm font-medium text-[#f37021] hover:text-[#d85a12]"
              onClick={() => onNavigate?.("historial")}
            >
              Ver historial
            </button>
          }
        >
          {consultasRecientes.length ? (
            <ul className="divide-y divide-slate-100">
              {consultasRecientes.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {c.clinica_pacientes?.nombre || c.mascota_nombre || "Consulta"}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {c.motivo || c.diagnostico || "Sin detalle"}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs tabular-nums text-slate-500">
                    {formatDateTime(c.fecha || c.creado_en)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <V3Empty message="Sin consultas recientes. El historial clínico de tus mascotas se muestra acá." />
          )}
        </V3Card>
      </div>
    </div>
  );
}
