"use client";

import { useState } from "react";

import { descargarUrlComoArchivo } from "@/lib/chapitas/downloadFile";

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
    try {
      await descargarUrlComoArchivo(
        archivo.url,
        archivo.nombre || `${String(label || "archivo").toLowerCase()}.jpg`,
      );
    } catch (err) {
      console.error("No se pudo forzar la descarga; abriendo en pestaña:", err);
      window.open(archivo.url, "_blank", "noopener,noreferrer");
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
