"use client";

import { useState } from "react";

import { Field, fieldClass } from "@/components/clinica/ui";
import useRecetaConsulta from "@/components/clinica/useRecetaConsulta";
import { IconPlus, IconTrash } from "@/components/panel/icons";
import { PanelModal, panelPrimaryBtn, panelSecondaryBtn } from "@/components/panel/ui";
import {
  emptyHcMedItem,
  parseHcMedicacion,
  serializeHcMedicacion,
} from "@/lib/chapitas/hcMedicacion";
import { confirmGuardar } from "@/lib/confirmAction";

const CAMPOS = [
  { key: "medicamento", label: "Medicamento", placeholder: "Ej. Prednisolona 20 mg", wide: true },
  { key: "dosis", label: "Dosis", placeholder: "Ej. 1 comprimido" },
  { key: "tiempo", label: "Duración / frecuencia", placeholder: "Ej. 1 vez al día por 10 días" },
  { key: "indicaciones", label: "Indicaciones", placeholder: "Ej. con comida", wide: true },
  { key: "fecha_fin", label: "Fecha de fin", type: "date" },
];

/** Edita la medicación de la receta, reemplaza el archivo guardado y lo descarga. */
export default function EditarRecetaModal({ clinicaId, consulta, onClose, onSaved }) {
  const [items, setItems] = useState(() => parseHcMedicacion(consulta.medicacion));
  const [incluirDx, setIncluirDx] = useState(Boolean(consulta.incluir_diagnostico_receta));
  const [incluirUso, setIncluirUso] = useState(
    Boolean(consulta.incluir_uso_veterinario_receta),
  );
  const [error, setError] = useState("");
  const { actualizarReceta, recetaHost, recetaBusyId } = useRecetaConsulta(clinicaId);
  const saving = Boolean(recetaBusyId);
  const mascota = consulta.clinica_pacientes?.nombre || "la mascota";

  function updateItem(index, key, value) {
    setItems((rows) => rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  }

  function close() {
    if (!saving) onClose?.();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (saving) return;
    const medicacion = serializeHcMedicacion(items);
    if (!medicacion) {
      setError("Agregá al menos un medicamento para armar la receta.");
      return;
    }
    if (!(await confirmGuardar(`los cambios de la receta de ${mascota}`))) return;
    setError("");
    try {
      const result = await actualizarReceta(
        consulta.id,
        {
          medicacion,
          incluir_diagnostico_receta: incluirDx,
          incluir_uso_veterinario_receta: incluirUso,
        },
        { onConsultaSaved: (saved) => onSaved?.(saved, null) },
      );
      if (result) {
        onSaved?.(result.consulta, result.archivo);
        onClose?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la receta.");
    }
  }

  return (
    <>
      <PanelModal
        open
        size="lg"
        title={`Editar receta de ${mascota}`}
        onClose={close}
        footer={
          <>
            <button type="button" className={panelSecondaryBtn} disabled={saving} onClick={close}>
              Cancelar
            </button>
            <button
              type="submit"
              form="editar-receta-form"
              className={panelPrimaryBtn}
              disabled={saving}
            >
              {saving ? "Actualizando…" : "Guardar y descargar"}
            </button>
          </>
        }
      >
        <form id="editar-receta-form" onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-slate-500">
            Los cambios también se guardan en la historia clínica y reemplazan la receta actual.
          </p>
          <div className="space-y-3">
            {items.map((item, index) => (
              <div
                key={`receta-med-${index}`}
                className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Medicamento {index + 1}</p>
                  <button
                    type="button"
                    className="grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    aria-label={`Quitar medicamento ${index + 1}`}
                    title="Quitar medicamento"
                    disabled={items.length <= 1 || saving}
                    onClick={() => setItems((rows) => rows.filter((_, i) => i !== index))}
                  >
                    <IconTrash />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CAMPOS.map((campo) => {
                    const id = `receta-med-${campo.key}-${index}`;
                    return (
                      <Field
                        key={campo.key}
                        label={campo.label}
                        id={id}
                        className={campo.wide ? "sm:col-span-2" : ""}
                      >
                        <input
                          id={id}
                          type={campo.type || "text"}
                          className={`${fieldClass} bg-white`}
                          value={item[campo.key] || ""}
                          placeholder={campo.placeholder}
                          disabled={saving}
                          onChange={(e) => updateItem(index, campo.key, e.target.value)}
                        />
                      </Field>
                    );
                  })}
                </div>
              </div>
            ))}
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={saving}
              onClick={() => setItems((rows) => [...rows, emptyHcMedItem()])}
            >
              <IconPlus />
              Medicamento
            </button>
          </div>
          <div className="space-y-2 text-sm text-slate-700">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 accent-[#f37021]"
                checked={incluirDx}
                disabled={saving}
                onChange={(e) => setIncluirDx(e.target.checked)}
              />
              <span>Incluir diagnóstico en la receta</span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-1 accent-[#f37021]"
                checked={incluirUso}
                disabled={saving}
                onChange={(e) => setIncluirUso(e.target.checked)}
              />
              <span>Incluir leyenda “USO VETERINARIO”</span>
            </label>
          </div>
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </PanelModal>
      {recetaHost}
    </>
  );
}
