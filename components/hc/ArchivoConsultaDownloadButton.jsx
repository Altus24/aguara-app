"use client";

import { useState } from "react";

import { listarArchivosPorConsultaIds } from "@/lib/chapitas/clinicaOps";
import { descargarUrlComoArchivo } from "@/lib/chapitas/downloadFile";

/** Las recetas y pedidos se reemplazan al editar la historia: usar siempre la versión vigente. */
async function archivoVigente(archivo) {
  if (!archivo.id || !archivo.consulta_id) return archivo;
  try {
    const rows = await listarArchivosPorConsultaIds([archivo.consulta_id]);
    return rows.find((row) => String(row.id) === String(archivo.id)) || archivo;
  } catch {
    return archivo;
  }
}

const defaultClass =
  "grid size-8 place-items-center rounded-lg text-[11px] font-normal tracking-wide text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419] disabled:opacity-50";

/**
 * R / E: descarga el archivo individual al hacer click (no solo abrir pestaña).
 */
export default function ArchivoConsultaDownloadButton({
  archivo,
  label,
  title,
  ariaLabel,
  className = defaultClass,
}) {
  const [busy, setBusy] = useState(false);

  async function handleClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!archivo?.url || busy) return;
    setBusy(true);
    const vigente = await archivoVigente(archivo);
    try {
      await descargarUrlComoArchivo(
        vigente.url,
        vigente.nombre || `${String(label || "archivo").toLowerCase()}.jpg`,
      );
    } catch (err) {
      console.error("No se pudo forzar la descarga; abriendo en pestaña:", err);
      window.open(vigente.url, "_blank", "noopener,noreferrer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy || !archivo?.url}
      className={className}
      aria-label={ariaLabel || title || `Descargar ${label}`}
      title={title || `Descargar ${label}`}
    >
      {busy ? "…" : label}
    </button>
  );
}
