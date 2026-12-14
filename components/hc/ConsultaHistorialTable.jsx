"use client";

import { formatDate, formatTime } from "@/components/clinica/ui";
import { PanelAvatar, PanelBadge } from "@/components/panel/ui";
import { IconDownload, IconEye } from "@/components/panel/icons";
import { archivosConsultaPorTipo } from "@/components/hc/ConsultaHistorialUi";
import { estadoConsultaUi } from "@/lib/chapitas/clinicaOps";

function especieRaza(paciente) {
  const especie = paciente?.especie?.trim() || "";
  const raza = paciente?.raza?.trim() || "";
  if (especie && raza) return `${especie} · ${raza}`;
  return especie || raza || "";
}

export function nombreVeterinarioConsulta(consulta) {
  const desdeRelacion = consulta?.clinica_veterinarios?.nombre?.trim();
  if (desdeRelacion) return desdeRelacion;
  const firmado = String(consulta?.firmado_por || "").trim();
  if (!firmado) return "—";
  return firmado.replace(/\s*·\s*Mat\.\s*.+$/i, "").trim() || "—";
}

function FechaHoraBlock({ value, className = "" }) {
  const fecha = formatDate(value, "");
  const hora = formatTime(value, "");
  if (!fecha && !hora) {
    return <p className={`text-xs text-slate-500 ${className}`}>—</p>;
  }
  return (
    <div className={`leading-tight tabular-nums text-slate-500 ${className}`}>
      {fecha ? <p className="text-xs">{fecha}</p> : null}
      {hora ? <p className="text-[11px] text-slate-400">{hora}</p> : null}
    </div>
  );
}

function MascotaCell({ consulta }) {
  const paciente = consulta.clinica_pacientes;
  const nombre =
    consulta.mascota_nombre || paciente?.nombre || "Paciente";
  const sub = especieRaza(paciente);
  const foto = paciente?.foto_url;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <PanelAvatar name={nombre} tone="orange" src={foto || null} />
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-900">{nombre}</p>
        {sub ? <p className="truncate text-xs text-slate-500">{sub}</p> : null}
        {consulta.fecha ? <FechaHoraBlock value={consulta.fecha} className="mt-0.5" /> : null}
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

const accionIconClass =
  "grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419]";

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
          className={`${accionIconClass} text-[11px] font-normal tracking-wide`}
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
          className={`${accionIconClass} text-[11px] font-normal tracking-wide`}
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
      {typeof onDownload === "function" ? (
        <button
          type="button"
          onClick={() => onDownload(consulta)}
          className={accionIconClass}
          aria-label="Descargar consulta"
          title="Descargar consulta"
        >
          <IconDownload />
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => onOpen?.(consulta)}
        className={accionIconClass}
        aria-label="Ver historia clínica"
        title="Ver historia clínica"
      >
        <IconEye />
      </button>
    </div>
  );
}

/**
 * Tabla de consultas al estilo panel clínica (mascota, vet, motivo/dx, estado, acciones).
 */
export function ConsultaHistorialTable({
  consultas = [],
  archivos = [],
  clinicaId = null,
  emptyText = "Sin consultas.",
  scrollClassName = "max-h-[42rem] overflow-y-auto overscroll-contain",
  onOpen,
  onDownload = null,
  hideMascota = false,
}) {
  if (!consultas.length) {
    return <p className="py-6 text-center text-sm text-slate-500">{emptyText}</p>;
  }

  return (
    <div className={`${scrollClassName} overflow-x-auto`}>
      <table className="min-w-full text-left text-sm">
        <thead className="sticky top-0 z-10 bg-white">
          <tr className="border-b border-slate-100 bg-slate-50/95 text-xs font-medium uppercase tracking-wide text-slate-500">
            <th className="px-4 py-3 sm:px-5">{hideMascota ? "Fecha" : "Mascota"}</th>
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
          {consultas.map((c) => {
            const estado = estadoConsultaUi(c, clinicaId ?? c.clinica_id);
            return (
              <tr key={c.id} className="transition hover:bg-slate-50/80">
                <td className="px-4 py-3 sm:px-5">
                  {hideMascota ? (
                    <FechaHoraBlock value={c.fecha} />
                  ) : (
                    <MascotaCell consulta={c} />
                  )}
                </td>
                <td className="px-3 py-3 font-medium text-slate-900">
                  {nombreVeterinarioConsulta(c)}
                </td>
                <td className="max-w-[22rem] px-3 py-3">
                  <div className="space-y-2">
                    <CampoClinico label="Motivo" value={c.motivo} />
                    <CampoClinico label="Diagnóstico" value={c.diagnostico} />
                  </div>
                </td>
                <td className="px-4 py-3 sm:px-5">
                  <PanelBadge tone={estado.tone}>{estado.label}</PanelBadge>
                </td>
                <td className="px-4 py-3 sm:px-5">
                  <AccionesConsulta
                    consulta={c}
                    archivos={archivos}
                    onOpen={onOpen}
                    onDownload={onDownload}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
