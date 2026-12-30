"use client";

import { useState } from "react";

function IconClipboard({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="7" y="4" width="10" height="16" rx="2" />
      <path d="M9 4.5V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v.5" />
      <path d="M9 10h6M9 14h4" />
    </svg>
  );
}

function IconCheck({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.3a1 1 0 0 0-1.4-1.4L9 10.58 7.7 9.3a1 1 0 0 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/**
 * Tarjeta colapsable de tareas de registro / configuración.
 * Se oculta sola cuando no queda nada pendiente.
 */
export default function TareasPendientesCard({
  badge = "Registro",
  titulo = "Tareas pendientes de configuración",
  tareas = [],
  onAccion,
}) {
  const [abierto, setAbierto] = useState(true);
  const total = tareas.length;
  const hechas = tareas.filter((t) => t.hecha).length;
  const pendientes = total - hechas;
  if (!total || pendientes === 0) return null;

  const pct = Math.round((hechas / total) * 100);

  return (
    <section className="h-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#fff1e6] px-2 py-0.5 text-[11px] font-medium text-[#c45a16]">
              <IconClipboard className="h-3 w-3" />
              {badge}
            </span>
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">{titulo}</h2>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#f37021] transition-[width]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="shrink-0 text-[11px] font-medium text-slate-500">{pct}% completo</span>
          </div>
        </div>
        <span
          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition ${
            abierto ? "" : "rotate-180"
          }`}
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="m6 14 6-6 6 6" />
          </svg>
        </span>
      </button>

      {abierto ? (
        <ul className="divide-y divide-slate-100 border-t border-slate-100 px-3">
          {tareas.map((tarea) => (
            <li key={tarea.id} className="flex flex-wrap items-center gap-1.5 py-1.5">
              {tarea.hecha ? (
                <span className="text-emerald-500">
                  <IconCheck className="h-3.5 w-3.5" />
                </span>
              ) : (
                <span className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border-2 border-[#f37021]" />
              )}
              <span
                className={`text-sm ${
                  tarea.hecha ? "text-slate-600" : "font-medium text-slate-800"
                }`}
              >
                {tarea.label}
              </span>
              {!tarea.hecha ? <span className="text-slate-400">→</span> : null}
              {!tarea.hecha ? (
                <button
                  type="button"
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 shadow-sm hover:border-[#f37021]/40 hover:text-[#f37021]"
                  aria-label={`Ir: ${tarea.label}`}
                  onClick={() => onAccion?.(tarea)}
                >
                  Ir
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
