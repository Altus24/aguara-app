"use client";

import { useEffect, useMemo, useState } from "react";

import { formatDate, formatTime } from "@/components/clinica/ui";
import { nombreVeterinarioConsulta } from "@/components/hc/ConsultaHistorialTable";
import {
  PanelModal,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import { descargarHistorialConsultasPdf } from "@/lib/chapitas/hcHistorialPdf";

function consultaKey(c, idx) {
  return String(c?.id || `tmp-${idx}`);
}

/**
 * Modal para elegir qué historias clínicas incluir en el PDF del historial.
 */
export default function DescargarHistorialHcModal({
  open,
  onClose,
  consultas = [],
  mascotaNombre = "Mascota",
  tutorNombre = "",
  onError,
  vistaClinica = false,
}) {
  const sorted = useMemo(() => {
    return [...(consultas || [])].sort((a, b) => {
      const da = a?.fecha ? new Date(a.fecha).getTime() : 0;
      const db = b?.fecha ? new Date(b.fecha).getTime() : 0;
      return db - da;
    });
  }, [consultas]);

  const allIds = useMemo(
    () => sorted.map((c, idx) => consultaKey(c, idx)),
    [sorted],
  );

  const [selected, setSelected] = useState(() => new Set(allIds));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected(new Set(allIds));
    setBusy(false);
  }, [open, allIds]);

  const selectedCount = selected.size;
  const allSelected = allIds.length > 0 && selectedCount === allIds.length;

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(allIds));
  }

  async function handleDescargar() {
    if (!selectedCount || busy) return;
    setBusy(true);
    try {
      const elegidas = sorted.filter((c, idx) => selected.has(consultaKey(c, idx)));
      await descargarHistorialConsultasPdf({
        mascotaNombre,
        tutorNombre,
        consultas: elegidas,
      });
      onClose?.();
    } catch (err) {
      onError?.(
        err instanceof Error
          ? err.message
          : "No se pudo generar el PDF del historial.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <PanelModal
      open={open}
      title="Descargar historial clínico"
      help={`Elegí qué historias de ${mascotaNombre} querés incluir en el PDF.`}
      size="md"
      onClose={() => {
        if (busy) return;
        onClose?.();
      }}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            {selectedCount} de {allIds.length} seleccionada
            {selectedCount === 1 ? "" : "s"}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={busy}
              onClick={() => onClose?.()}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={panelPrimaryBtn}
              disabled={busy || !selectedCount}
              onClick={() => void handleDescargar()}
            >
              {busy ? "Generando PDF…" : "Descargar PDF"}
            </button>
          </div>
        </div>
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
          <input
            type="checkbox"
            className="size-4 rounded border-slate-300 text-[#F26419] focus:ring-[#F26419]"
            checked={allSelected}
            onChange={toggleAll}
            disabled={!allIds.length || busy}
          />
          Seleccionar todas
        </label>
        <button
          type="button"
          className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-[#F26419] hover:underline disabled:opacity-50"
          disabled={!allIds.length || busy || selectedCount === 0}
          onClick={() => setSelected(new Set())}
        >
          Limpiar
        </button>
      </div>

      {!sorted.length ? (
        <p className="py-6 text-center text-sm text-slate-500">
          No hay consultas para descargar.
        </p>
      ) : (
        <ul className="max-h-[min(24rem,50vh)] space-y-1 overflow-y-auto overscroll-contain pr-1">
          {sorted.map((c, idx) => {
            const id = consultaKey(c, idx);
            const checked = selected.has(id);
            const fecha = formatDate(c.fecha, "");
            const hora = formatTime(c.fecha, "");
            const clinica = c.clinicas?.nombre || null;
            const vet = nombreVeterinarioConsulta(c);
            return (
              <li key={id}>
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2.5 transition ${
                    checked ? "bg-[#FFF1E8]/70" : "hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 rounded border-slate-300 text-[#F26419] focus:ring-[#F26419]"
                    checked={checked}
                    disabled={busy}
                    onChange={() => toggleOne(id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900">
                      {fecha || "Sin fecha"}
                      {hora ? (
                        <span className="ml-1.5 font-normal text-slate-500">
                          {hora}
                        </span>
                      ) : null}
                      {c.cerrada && !(vistaClinica && c.pendiente_cierre) ? (
                        <span className="ml-2 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {vistaClinica ? "Cerrada" : "Firmada"}
                        </span>
                      ) : (
                        <span className="ml-2 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          Borrador
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-600">
                      {c.motivo || "Sin motivo"}
                      {clinica ? ` · ${clinica}` : ""}
                      {vet && vet !== "—" ? ` · ${vet}` : ""}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </PanelModal>
  );
}
