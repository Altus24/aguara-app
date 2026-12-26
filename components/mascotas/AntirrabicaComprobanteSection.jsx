"use client";

import { useRef, useState } from "react";

import {
  IconEdit,
  IconEye,
  IconFile,
  IconPlus,
  IconTrash,
} from "@/components/panel/icons";
import ArchivoVistaModal from "@/components/mascotas/ArchivoVistaModal";
import HelpHint from "@/components/shared/HelpHint";
import {
  formatVacunaImagenUrls,
  parseVacunaImagenUrls,
  uploadVacunaImagenes,
} from "@/lib/chapitas/vacunas";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { formatDateTime } from "@/lib/dateFormat";

/**
 * Sección minimalista (mismo nivel que el carnet) para comprobantes de antirrábica.
 */
export default function AntirrabicaComprobanteSection({
  imagenUrl = null,
  busy = false,
  disabled = false,
  disabledHint = "",
  modificadoEn = null,
  modificadoPor = null,
  onSaveUrls,
}) {
  const inputRef = useRef(null);
  const editInputRef = useRef(null);
  const replaceIndexRef = useRef(null);
  const [localBusy, setLocalBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [vista, setVista] = useState(null);

  const urls = parseVacunaImagenUrls(imagenUrl);
  const trabajando = busy || localBusy;

  async function persist(nextUrls) {
    await onSaveUrls?.(formatVacunaImagenUrls(nextUrls));
  }

  async function handleFilesSelected(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    if (disabled) {
      setError(disabledHint || "Registrá primero la fecha de la antirrábica.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    const label =
      files.length === 1
        ? `la imagen “${files[0].name}” de antirrábica`
        : `las ${files.length} imágenes de antirrábica`;
    if (!(await confirmGuardar(label))) {
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setLocalBusy(true);
    setError("");
    setMessage("");
    try {
      const subidas = await uploadVacunaImagenes(files, { scope: "antirrabica" });
      await persist([...urls, ...subidas]);
      setMessage(
        files.length === 1
          ? "Comprobante cargado."
          : `${files.length} comprobantes cargados.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir el comprobante.");
    } finally {
      setLocalBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleReplaceSelected(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    const idx = replaceIndexRef.current;
    replaceIndexRef.current = null;
    if (!files.length || idx == null || idx < 0 || idx >= urls.length) {
      if (editInputRef.current) editInputRef.current.value = "";
      return;
    }
    if (disabled) {
      setError(disabledHint || "Registrá primero la fecha de la antirrábica.");
      if (editInputRef.current) editInputRef.current.value = "";
      return;
    }
    const file = files[0];
    if (!(await confirmGuardar(`reemplazar la imagen ${idx + 1} por “${file.name}”`))) {
      if (editInputRef.current) editInputRef.current.value = "";
      return;
    }
    setLocalBusy(true);
    setError("");
    setMessage("");
    try {
      const [nueva] = await uploadVacunaImagenes([file], { scope: "antirrabica" });
      const next = [...urls];
      next[idx] = nueva;
      await persist(next);
      setMessage("Comprobante actualizado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar.");
    } finally {
      setLocalBusy(false);
      if (editInputRef.current) editInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2 border-t border-stone-100 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#fff4eb] text-[#f37021]">
            <IconFile className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-medium text-aguara-ink">
              Comprobante antirrábica
              <HelpHint text="JPG, PNG o WebP" />
            </p>
          </div>
        </div>
        <label
          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-aguara-orange/25 bg-[#fff4eb] text-aguara-orange hover:bg-[#ffe8d6] ${
            trabajando || disabled ? "pointer-events-none opacity-60" : ""
          }`}
          title={trabajando ? "Subiendo…" : "Agregar"}
          aria-label={trabajando ? "Subiendo…" : "Agregar comprobante"}
        >
          <IconPlus className="h-4 w-4" />
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={trabajando || disabled}
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
            }}
          />
        </label>
      </div>
      <input
        ref={editInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        disabled={trabajando || disabled}
        onChange={(e) => {
          void handleReplaceSelected(e.target.files);
        }}
      />

      {disabled && disabledHint ? (
        <p className="text-[11px] text-amber-800">{disabledHint}</p>
      ) : null}

      {urls.length ? (
        <ul className="divide-y divide-stone-100 rounded-lg border border-stone-100 bg-white">
          {urls.map((url, idx) => (
            <li key={url} className="flex items-center gap-2 px-2.5 py-1.5">
              <p className="min-w-0 flex-1 truncate text-[11px] text-stone-600">
                Imagen {idx + 1}
              </p>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  title="Ver"
                  aria-label={`Ver imagen ${idx + 1}`}
                  onClick={() => setVista({ url, title: `Imagen ${idx + 1}` })}
                >
                  <IconEye className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  disabled={trabajando || disabled}
                  title="Editar"
                  aria-label={`Editar imagen ${idx + 1}`}
                  onClick={() => {
                    replaceIndexRef.current = idx;
                    editInputRef.current?.click();
                  }}
                >
                  <IconEdit className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition hover:bg-red-50 hover:text-red-600"
                  disabled={trabajando || disabled}
                  title="Quitar"
                  aria-label={`Quitar imagen ${idx + 1}`}
                  onClick={async () => {
                    if (!(await confirmEliminar(`la imagen ${idx + 1} de antirrábica`))) {
                      return;
                    }
                    setLocalBusy(true);
                    setError("");
                    try {
                      await persist(urls.filter((u) => u !== url));
                      setMessage("Imagen eliminada.");
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : "No se pudo eliminar.",
                      );
                    } finally {
                      setLocalBusy(false);
                    }
                  }}
                >
                  <IconTrash className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-stone-400">
          <IconFile className="h-3.5 w-3.5" />
          Sin comprobante
        </p>
      )}

      {modificadoEn || modificadoPor ? (
        <p className="text-[10px] leading-snug text-stone-400">
          Última modificación
          {modificadoEn ? `: ${formatDateTime(modificadoEn)}` : ""}
          {modificadoPor ? ` · ${modificadoPor}` : ""}
        </p>
      ) : null}

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <ArchivoVistaModal
        open={Boolean(vista?.url)}
        url={vista?.url}
        title={vista?.title}
        onClose={() => setVista(null)}
      />
    </div>
  );
}
