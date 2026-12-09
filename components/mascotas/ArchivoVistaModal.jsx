"use client";

import { useEffect } from "react";

import { IconX } from "@/components/clinica/v3/icons";

function esPdf(url, nombre) {
  const s = `${url || ""} ${nombre || ""}`;
  return /\.pdf(\?|$)/i.test(s) || /application\/pdf/i.test(s);
}

/**
 * Modal liviano para ver imagen o PDF del carnet / comprobante.
 */
export default function ArchivoVistaModal({ open, url, title = "", onClose }) {
  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !url) return null;

  const pdf = esPdf(url, title);

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title || "Vista del archivo"}
      onClick={() => onClose?.()}
    >
      <div
        className="relative flex max-h-[min(92vh,56rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-100 px-3 py-2.5">
          <p className="min-w-0 truncate text-sm font-medium text-stone-800">
            {title || (pdf ? "Documento" : "Imagen")}
          </p>
          <button
            type="button"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
            title="Cerrar"
            aria-label="Cerrar"
            onClick={() => onClose?.()}
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center bg-stone-950/95 p-2 sm:p-4">
          {pdf ? (
            <iframe
              src={url}
              title={title || "PDF"}
              className="h-[min(80vh,48rem)] w-full rounded-md bg-white"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={title || "Vista previa"}
              className="max-h-[min(80vh,48rem)] max-w-full object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
