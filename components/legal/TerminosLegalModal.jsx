"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import TerminosDocumento from "@/components/legal/TerminosDocumento";
import { IconX } from "@/components/panel/icons";

const TITULOS = {
  terminos: "Términos y Condiciones de Uso",
  privacidad: "Política de Privacidad",
};

/** Modal de lectura de Términos o Privacidad, sin salir del flujo de alta o del panel. */
export default function TerminosLegalModal({ open, seccion = "terminos", onClose }) {
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key !== "Escape") return;
      // Captura: si este modal está encima de otro, Escape cierra solo el de términos.
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose?.();
    }
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const body = bodyRef.current;
    if (!body) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (seccion === "privacidad") {
        body.querySelector("#privacidad")?.scrollIntoView({ block: "start" });
      } else {
        body.scrollTop = 0;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, seccion]);

  if (!open || typeof document === "undefined") return null;

  const titulo = TITULOS[seccion] || TITULOS.terminos;

  return createPortal(
    <div
      className="fixed inset-0 z-[10020] flex items-center justify-center bg-black/55 p-3 sm:p-6"
      role="presentation"
      onClick={() => onClose?.()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="terminos-legal-modal-title"
        className="relative flex max-h-[min(92vh,56rem)] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-100 px-4 py-3 sm:px-5">
          <h2
            id="terminos-legal-modal-title"
            className="min-w-0 truncate text-base font-semibold text-stone-900"
          >
            {titulo}
          </h2>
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
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <TerminosDocumento compact />
        </div>
        <div className="flex shrink-0 justify-end border-t border-stone-100 px-4 py-3 sm:px-5">
          <button
            type="button"
            className="rounded-md bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
            onClick={() => onClose?.()}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
