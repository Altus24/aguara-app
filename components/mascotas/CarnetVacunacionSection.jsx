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
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { formatDateTime } from "@/lib/dateFormat";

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

/**
 * Sección minimalista para fotos del carnet de vacunación.
 */
export default function CarnetVacunacionSection({
  items = [],
  busy = false,
  disabled = false,
  disabledHint = "",
  onUpload,
  onDelete,
}) {
  const inputRef = useRef(null);
  const editInputRef = useRef(null);
  const replaceItemRef = useRef(null);
  const [localBusy, setLocalBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [vista, setVista] = useState(null);

  const trabajando = busy || localBusy;
  const puedeSubir = typeof onUpload === "function" && !disabled;
  const puedeEditar = puedeSubir && typeof onDelete === "function";
  const ultimaCarga = items.reduce((best, item) => {
    if (!item?.creado_en) return best;
    if (!best) return item;
    return new Date(item.creado_en) > new Date(best.creado_en) ? item : best;
  }, null);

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

  async function handleReplaceSelected(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    const item = replaceItemRef.current;
    replaceItemRef.current = null;
    if (!files.length || !item) {
      if (editInputRef.current) editInputRef.current.value = "";
      return;
    }
    const file = files[0];
    if (
      !(await confirmGuardar(
        `reemplazar “${item.nombre || "carnet"}” por “${file.name}”`,
      ))
    ) {
      if (editInputRef.current) editInputRef.current.value = "";
      return;
    }
    setLocalBusy(true);
    setError("");
    setMessage("");
    try {
      await onUpload?.([file]);
      await onDelete?.(item);
      setMessage("Carnet actualizado.");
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
            <IconIdCard className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-medium text-aguara-ink">
              Carnet de vacunación
              <HelpHint text="JPG, PNG, WebP o PDF" />
            </p>
          </div>
        </div>
        {puedeSubir ? (
          <label
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-aguara-orange/25 bg-[#fff4eb] text-aguara-orange hover:bg-[#ffe8d6] ${
              trabajando ? "pointer-events-none opacity-60" : ""
            }`}
            title={trabajando ? "Subiendo…" : "Agregar"}
            aria-label={trabajando ? "Subiendo…" : "Agregar carnet"}
          >
            <IconPlus className="h-4 w-4" />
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
        ) : null}
      </div>
      {puedeEditar ? (
        <input
          ref={editInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          disabled={trabajando}
          onChange={(e) => {
            void handleReplaceSelected(e.target.files);
          }}
        />
      ) : null}
      {disabled && disabledHint ? (
        <p className="text-[11px] text-stone-500">{disabledHint}</p>
      ) : null}

      {items.length ? (
        <ul className="divide-y divide-stone-100 rounded-lg border border-stone-100 bg-white">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-2 px-2.5 py-1.5"
            >
              <p className="min-w-0 flex-1 truncate text-[11px] text-stone-600">
                {item.nombre || "Carnet"}
              </p>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  title="Ver"
                  aria-label={`Ver ${item.nombre || "carnet"}`}
                  onClick={() =>
                    setVista({
                      url: item.url,
                      title: item.nombre || "Carnet",
                    })
                  }
                >
                  <IconEye className="h-3.5 w-3.5" />
                </button>
                {puedeEditar ? (
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                    disabled={trabajando}
                    title="Editar"
                    aria-label={`Editar ${item.nombre || "carnet"}`}
                    onClick={() => {
                      replaceItemRef.current = item;
                      editInputRef.current?.click();
                    }}
                  >
                    <IconEdit className="h-3.5 w-3.5" />
                  </button>
                ) : null}
                {typeof onDelete === "function" ? (
                  <button
                    type="button"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-stone-500 transition hover:bg-red-50 hover:text-red-600"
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
                    <IconTrash className="h-3.5 w-3.5" />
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

      {ultimaCarga?.creado_en || ultimaCarga?.creado_por ? (
        <p className="text-[10px] leading-snug text-stone-400">
          Última modificación
          {ultimaCarga.creado_en ? `: ${formatDateTime(ultimaCarga.creado_en)}` : ""}
          {ultimaCarga.creado_por ? ` · ${ultimaCarga.creado_por}` : ""}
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
