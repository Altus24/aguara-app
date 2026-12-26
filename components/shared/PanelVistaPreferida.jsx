"use client";

import { useEffect, useState } from "react";

import { primaryBtnClass, secondaryBtnClass } from "@/components/clinica/ui";
import HelpHint from "@/components/shared/HelpHint";
import { IconEdit } from "@/components/panel/icons";
import { usePanelView } from "@/context/PanelViewContext";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  PANEL_VISTA_AUTO,
  PANEL_VISTAS,
  getPanelVista,
  normalizePanelVista,
} from "@/lib/chapitas/panelViewPrefs";

/**
 * Selector de densidad de vista (móvil / tablet / escritorio).
 * Guarda con confirmación y aplica al panel activo.
 * Compacto por defecto; se expande al editar.
 */
export default function PanelVistaPreferida({
  className = "",
  audience: audienceProp,
  audienceId: audienceIdProp,
}) {
  const {
    vista: vistaCtx,
    setVista,
    audience: audienceCtx,
    audienceId: audienceIdCtx,
    bindAudience,
  } = usePanelView();

  const audience = audienceProp || audienceCtx;
  const audienceId = audienceIdProp || audienceIdCtx || null;

  const [draft, setDraft] = useState(PANEL_VISTA_AUTO);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const ctxMatches =
    audienceCtx === audience &&
    String(audienceIdCtx || "") === String(audienceId || "");
  const currentVista = ctxMatches
    ? normalizePanelVista(vistaCtx)
    : getPanelVista(audience, audienceId);

  useEffect(() => {
    if (!audience) return;
    if (audienceProp && audienceIdProp) {
      bindAudience?.(audienceProp, audienceIdProp);
    }
    setDraft(
      ctxMatches
        ? normalizePanelVista(vistaCtx)
        : getPanelVista(audience, audienceId),
    );
  }, [
    audience,
    audienceId,
    audienceProp,
    audienceIdProp,
    audienceCtx,
    audienceIdCtx,
    vistaCtx,
    bindAudience,
    ctxMatches,
  ]);

  if (!audience) {
    return (
      <div
        className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${className}`.trim()}
      >
        <h3 className="text-base font-semibold text-slate-900">Vista del panel</h3>
        <p className="mt-1 text-sm text-slate-500">Cargando preferencia de vista…</p>
      </div>
    );
  }

  const dirty = normalizePanelVista(draft) !== currentVista;
  const currentOpt =
    PANEL_VISTAS.find((o) => o.id === currentVista) || PANEL_VISTAS[0];

  async function handleGuardar() {
    if (!(await confirmGuardar("la vista del panel"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (audienceProp && audienceIdProp) {
        bindAudience?.(audienceProp, audienceIdProp);
      }
      const saved = setVista(draft, { audience, audienceId });
      setDraft(normalizePanelVista(saved));
      setEditing(false);
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la vista.");
    } finally {
      setSaving(false);
    }
  }

  function handleCancelar() {
    setDraft(currentVista);
    setMessage("");
    setError("");
    setEditing(false);
  }

  function openEdit() {
    setDraft(currentVista);
    setMessage("");
    setError("");
    setEditing(true);
  }

  if (!editing) {
    return (
      <div
        className={`rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5 ${className}`.trim()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
              Vista del panel
              <HelpHint text={currentOpt.desc} label="Ayuda: Vista del panel" />
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
              {currentOpt.label}
            </p>
          </div>
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
            title="Editar vista del panel"
            aria-label="Editar vista del panel"
            onClick={openEdit}
          >
            <IconEdit className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`.trim()}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h3 className="text-base font-semibold text-slate-900">Vista del panel</h3>
          <HelpHint text="Elegí cómo se ve el panel en este dispositivo y guardá los cambios." />
        </div>
        <button
          type="button"
          className={secondaryBtnClass}
          disabled={saving}
          onClick={handleCancelar}
        >
          Cancelar
        </button>
      </div>
      <div
        className="grid gap-2 sm:grid-cols-2"
        role="radiogroup"
        aria-label="Vista preferida del panel"
      >
        {PANEL_VISTAS.map((opt) => {
          const selected = draft === opt.id;
          return (
            <div
              key={opt.id}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-3 transition ${
                selected
                  ? "border-[#f37021] bg-[#fff4eb] shadow-sm"
                  : "border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white"
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setDraft(opt.id);
                  setMessage("");
                  setError("");
                }}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block text-sm font-semibold text-slate-900">{opt.label}</span>
              </button>
              <HelpHint text={opt.desc} label={`Ayuda: ${opt.label}`} />
            </div>
          );
        })}
      </div>

      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <button
          type="button"
          className={primaryBtnClass}
          disabled={saving || !dirty}
          onClick={handleGuardar}
        >
          {saving ? "Guardando…" : dirty ? "Guardar vista" : "Sin cambios"}
        </button>
        <button
          type="button"
          className={secondaryBtnClass}
          disabled={saving}
          onClick={handleCancelar}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
