"use client";

import { useEffect, useState } from "react";

import { primaryBtnClass, secondaryBtnClass } from "@/components/clinica/ui";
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
        className={`rounded-2xl border border-stone-200 bg-white p-4 shadow-sm ${className}`.trim()}
      >
        <h3 className="text-sm font-semibold text-aguara-ink">Vista del panel</h3>
        <p className="mt-1 text-sm text-stone-500">Cargando preferencia de vista…</p>
      </div>
    );
  }

  const dirty = normalizePanelVista(draft) !== currentVista;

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
      setMessage("Vista guardada. Ya se aplica en este dispositivo.");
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
  }

  return (
    <div
      className={`rounded-2xl border border-stone-200 bg-white p-4 shadow-sm ${className}`.trim()}
    >
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-aguara-ink">Vista del panel</h3>
        <p className="mt-1 text-sm text-stone-500">
          Elegí cómo se ve el panel en este dispositivo y guardá los cambios.
        </p>
      </div>
      <div
        className="grid gap-2 sm:grid-cols-2"
        role="radiogroup"
        aria-label="Vista preferida del panel"
      >
        {PANEL_VISTAS.map((opt) => {
          const selected = draft === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                setDraft(opt.id);
                setMessage("");
                setError("");
              }}
              className={`rounded-xl border px-3 py-3 text-left transition ${
                selected
                  ? "border-aguara-orange bg-aguara-cream/60 shadow-sm"
                  : "border-stone-200 bg-stone-50/50 hover:border-stone-300 hover:bg-white"
              }`}
            >
              <span className="block text-sm font-semibold text-aguara-ink">{opt.label}</span>
              <span className="mt-0.5 block text-xs leading-5 text-stone-500">{opt.desc}</span>
            </button>
          );
        })}
      </div>

      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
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
          disabled={saving || !dirty}
          onClick={handleCancelar}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
