"use client";

import { useRef, useState } from "react";

import { IconEye, IconFile, IconPlus, IconTrash } from "@/components/clinica/v3/icons";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";

export const TIPO_CARNET_VACUNACION = "carnet_vacunacion";

function IconIdCard({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="9" cy="12" r="2.2" />
      <path d="M14 10.5h4M14 13.5h3" strokeLinecap="round" />
    </svg>
  );
}

function esImagenUrl(url) {
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(String(url || ""));
}

/**
 * Sección minimalista para fotos del carnet de vacunación.
 */
export default function CarnetVacunacionSection({
  items = [],
  busy = false,
  onUpload,
  onDelete,
}) {
  const inputRef = useRef(null);
  const [localBusy, setLocalBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const trabajando = busy || localBusy;

  async function handleFilesSelected(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    const label =
      files.length === 1
        ? `la imagen “${files[0].name}” del carnet`
        : `las ${files.length} imágenes del carnet`;
    if (!(await confirmGuardar(label))) {
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setLocalBusy(true);
    setError("");
    setMessage("");
    try {
      await onUpload?.(files);
      setMessage(
        files.length === 1
          ? "Carnet cargado."
          : `${files.length} páginas del carnet cargadas.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir el carnet.");
    } finally {
      setLocalBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2 border-t border-stone-100 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#fff4eb] text-[#f37021]">
            <IconIdCard className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-aguara-ink">Carnet de vacunación</p>
            <p className="text-[11px] text-stone-500">JPG, PNG, WebP o PDF</p>
          </div>
        </div>
        <label
          className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-aguara-orange/25 bg-[#fff4eb] px-2.5 text-[11px] font-medium text-aguara-orange hover:bg-[#ffe8d6] ${
            trabajando ? "pointer-events-none opacity-60" : ""
          }`}
        >
          <IconPlus className="h-3.5 w-3.5" />
          {trabajando ? "Subiendo…" : "Subir"}
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            disabled={trabajando}
            onChange={(e) => {
              void handleFilesSelected(e.target.files);
            }}
          />
        </label>
      </div>

      {items.length ? (
        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-100 bg-white">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 px-3 py-2"
            >
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 overflow-hidden rounded-md border border-stone-200 bg-stone-50"
                title="Ver"
              >
                {esImagenUrl(item.url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt=""
                    className="h-10 w-10 object-cover"
                  />
                ) : (
                  <span className="grid h-10 w-10 place-items-center text-stone-400">
                    <IconFile className="h-4 w-4" />
                  </span>
                )}
              </a>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-stone-800">
                  {item.nombre || "Carnet"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  title="Ver"
                  aria-label={`Ver ${item.nombre || "carnet"}`}
                >
                  <IconEye className="h-4 w-4" />
                </a>
                {typeof onDelete === "function" ? (
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition hover:bg-red-50 hover:text-red-600"
                    disabled={trabajando}
                    title="Quitar"
                    aria-label={`Quitar ${item.nombre || "carnet"}`}
                    onClick={async () => {
                      if (
                        !(await confirmEliminar(
                          `la imagen del carnet “${item.nombre || ""}”`,
                        ))
                      ) {
                        return;
                      }
                      setLocalBusy(true);
                      setError("");
                      try {
                        await onDelete(item);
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
                    <IconTrash className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-1.5 text-xs text-stone-400">
          <IconFile className="h-3.5 w-3.5" />
          Sin carnet cargado
        </p>
      )}

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
    </div>
  );
}
