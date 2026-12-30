"use client";

import { useState } from "react";

import {
  Field,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { PanelModal } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";
import OptionCombobox from "@/components/ui/OptionCombobox";
import { etiquetaConsultaParaTurno } from "@/lib/chapitas/clinicaOps";

const EMPTY_DRAFT = {
  modo: "existente",
  consulta_id: "",
  motivo: "",
  anamnesis: "",
  diagnostico: "",
};

/**
 * Checkbox + modal para vincular una historia clínica a un turno.
 * `onVincular` recibe `{ consultaId }` o `{ nueva }`; si devuelve `false`
 * (p. ej. se canceló la confirmación) el modal queda abierto.
 */
export default function HistoriaClinicaTurnoField({
  id = "cita-hc",
  consultas = [],
  loading = false,
  disabled = false,
  consultaId = "",
  consultaVinculada = null,
  hcNueva = null,
  motivoSugerido = "",
  onVincular,
  onDesvincular,
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const vinculada = Boolean(consultaId || hcNueva);
  const actual =
    consultaVinculada ||
    consultas.find((c) => String(c.id) === String(consultaId)) ||
    null;

  function abrir() {
    setError("");
    setDraft({
      modo: consultas.length && !hcNueva ? "existente" : "nueva",
      consulta_id: consultaId || consultas[0]?.id || "",
      motivo: hcNueva?.motivo || motivoSugerido || "",
      anamnesis: hcNueva?.anamnesis || "",
      diagnostico: hcNueva?.diagnostico || "",
    });
    setOpen(true);
  }

  function cerrar() {
    if (saving) return;
    setOpen(false);
    setError("");
  }

  async function confirmar() {
    let vinculo;
    if (draft.modo === "nueva") {
      const motivo = draft.motivo.trim();
      if (!motivo) {
        setError("Indicá el motivo de la historia clínica.");
        return;
      }
      vinculo = {
        nueva: {
          motivo,
          anamnesis: draft.anamnesis.trim(),
          diagnostico: draft.diagnostico.trim(),
        },
      };
    } else {
      if (!draft.consulta_id) {
        setError("Elegí una historia clínica para vincular.");
        return;
      }
      vinculo = { consultaId: draft.consulta_id };
    }
    setError("");
    setSaving(true);
    try {
      const ok = await onVincular(vinculo);
      if (ok !== false) setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo vincular la historia clínica.");
    } finally {
      setSaving(false);
    }
  }

  function setCampo(campo, value) {
    setDraft((d) => ({ ...d, [campo]: value }));
  }

  const resumen = loading
    ? "Buscando historias clínicas…"
    : hcNueva
      ? `Nueva historia: ${hcNueva.motivo}`
      : actual
        ? etiquetaConsultaParaTurno(actual)
        : consultas.length
          ? "Esta mascota ya tiene historia clínica. Marcá para vincularla al turno."
          : "Esta mascota no tiene historia clínica. Marcá para completar los datos y vincularla.";

  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2 text-sm text-aguara-ink">
        <input
          id={id}
          type="checkbox"
          className="mt-0.5"
          checked={vinculada || open}
          disabled={loading || disabled}
          onChange={(e) => {
            if (!e.target.checked) {
              void onDesvincular();
              return;
            }
            abrir();
          }}
        />
        <span>
          <span className="flex items-center gap-1.5 font-medium">
            Historia clínica vinculada
            <HelpHint text="Según la mascota tenga o no historia, marcá esta opción para vincular una existente o completar una nueva." />
          </span>
          <span className="mt-0.5 block text-xs text-stone-500">{resumen}</span>
        </span>
      </label>
      {vinculada ? (
        <button
          type="button"
          className="mt-1 text-xs font-medium text-aguara-orange hover:underline disabled:opacity-50"
          disabled={loading || disabled}
          onClick={abrir}
        >
          Cambiar historia clínica
        </button>
      ) : null}

      <PanelModal
        open={open}
        title="Vincular historia clínica"
        help="Elegí una historia ya cargada o completá los datos para crear una nueva y vincularla a este turno."
        onClose={cerrar}
        size="md"
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={saving}
              onClick={cerrar}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={primaryBtnClass}
              disabled={saving}
              onClick={() => void confirmar()}
            >
              {saving ? "Vinculando…" : "Vincular"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {consultas.length ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={draft.modo === "existente" ? primaryBtnClass : secondaryBtnClass}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    modo: "existente",
                    consulta_id: d.consulta_id || consultas[0]?.id || "",
                  }))
                }
              >
                Historia existente
              </button>
              <button
                type="button"
                className={draft.modo === "nueva" ? primaryBtnClass : secondaryBtnClass}
                onClick={() => setCampo("modo", "nueva")}
              >
                Crear historia nueva
              </button>
            </div>
          ) : (
            <p className="text-sm text-stone-600">
              Esta mascota todavía no tiene historia clínica. Completá los datos para crearla
              y vincularla al turno.
            </p>
          )}

          {draft.modo === "existente" && consultas.length ? (
            <Field label="Historia clínica" id={`${id}-existente`}>
              <OptionCombobox
                id={`${id}-existente`}
                className={fieldClass}
                value={draft.consulta_id}
                onChange={(e) => setCampo("consulta_id", e.target.value)}
              >
                <option value="">Seleccionar…</option>
                {consultas.map((consulta) => (
                  <option key={consulta.id} value={consulta.id}>
                    {etiquetaConsultaParaTurno(consulta)}
                  </option>
                ))}
              </OptionCombobox>
            </Field>
          ) : (
            <div className="space-y-3">
              <Field label="Motivo *" id={`${id}-motivo`}>
                <input
                  id={`${id}-motivo`}
                  className={fieldClass}
                  value={draft.motivo}
                  onChange={(e) => setCampo("motivo", e.target.value)}
                  placeholder="Control, vacunación, consulta…"
                />
              </Field>
              <Field label="Anamnesis" id={`${id}-ana`}>
                <textarea
                  id={`${id}-ana`}
                  rows={2}
                  className={fieldClass}
                  value={draft.anamnesis}
                  onChange={(e) => setCampo("anamnesis", e.target.value)}
                />
              </Field>
              <Field label="Diagnóstico" id={`${id}-dx`}>
                <textarea
                  id={`${id}-dx`}
                  rows={2}
                  className={fieldClass}
                  value={draft.diagnostico}
                  onChange={(e) => setCampo("diagnostico", e.target.value)}
                />
              </Field>
            </div>
          )}

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </div>
      </PanelModal>
    </div>
  );
}
