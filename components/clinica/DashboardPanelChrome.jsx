"use client";

import { useState } from "react";

import { panelLabel } from "@/lib/chapitas/dashboardPrefs";

/** Controles de un panel visible: subir / bajar / ocultar */
export function DashboardPanelChrome({
  id,
  children,
  canUp,
  canDown,
  onMoveUp,
  onMoveDown,
  onHide,
  className = "",
}) {
  return (
    <div className={`relative ${className}`.trim()}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-400">
          {panelLabel(id)}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 disabled:opacity-40"
            aria-label="Subir panel"
            title="Subir"
            disabled={!canUp}
            onClick={onMoveUp}
          >
            ↑
          </button>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 disabled:opacity-40"
            aria-label="Bajar panel"
            title="Bajar"
            disabled={!canDown}
            onClick={onMoveDown}
          >
            ↓
          </button>
          <button
            type="button"
            className="inline-flex h-8 items-center justify-center rounded-lg border border-stone-200 bg-white px-2 text-xs font-medium text-stone-600 hover:border-stone-300"
            onClick={onHide}
            title="Ocultar panel"
          >
            Ocultar
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}

/** Barra con pestaña Ocultos para restaurar paneles */
export function DashboardOcultosTab({ hiddenIds, onShow, onReset }) {
  const [open, setOpen] = useState(false);
  const count = hiddenIds.length;

  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/80 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-stone-700 shadow-sm ring-1 ring-stone-200"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          Ocultos
          <span className="rounded-full bg-stone-200 px-1.5 py-0.5 text-[11px] font-semibold text-stone-700">
            {count}
          </span>
        </button>
        {onReset ? (
          <button
            type="button"
            className="text-xs font-medium text-aguara-orange hover:underline"
            onClick={onReset}
          >
            Restaurar todo
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-3 space-y-2">
          {count === 0 ? (
            <p className="text-sm text-stone-500">No hay paneles ocultos.</p>
          ) : (
            hiddenIds.map((id) => (
              <div
                key={id}
                className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2"
              >
                <span className="text-sm text-aguara-ink">{panelLabel(id)}</span>
                <button
                  type="button"
                  className="rounded-full bg-aguara-orange px-3 py-1 text-xs font-medium text-white"
                  onClick={() => onShow(id)}
                >
                  Mostrar
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
