"use client";

import { useState } from "react";

import { Field, fieldClass } from "@/components/clinica/ui";
import useRecetaConsulta from "@/components/clinica/useRecetaConsulta";
import { IconPlus, IconTrash } from "@/components/panel/icons";
import { PanelModal, panelPrimaryBtn, panelSecondaryBtn } from "@/components/panel/ui";
import {
  emptyPedidoEstudioItem,
  parsePedidosEstudio,
  serializePedidosEstudio,
} from "@/lib/chapitas/pedidoEstudio";
import { confirmGuardar } from "@/lib/confirmAction";

/** Edita los pedidos de estudio, reemplaza los archivos modificados y los descarga. */
export default function EditarPedidoEstudioModal({ clinicaId, consulta, onClose, onSaved }) {
  const [items, setItems] = useState(() => {
    const parsed = parsePedidosEstudio(consulta);
    return parsed.length ? parsed : [emptyPedidoEstudioItem()];
  });
  const [error, setError] = useState("");
  const { actualizarPedidos, recetaHost, recetaBusyId } = useRecetaConsulta(clinicaId);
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
    const cambios = serializePedidosEstudio(items);
    if (!cambios.agregar_pedido_estudio) {
      setError("Redactá al menos un pedido de estudio.");
      return;
    }
    if (!(await confirmGuardar(`los cambios del pedido de estudio de ${mascota}`))) return;
    setError("");
    try {
      const result = await actualizarPedidos(consulta.id, cambios, {
        onConsultaSaved: (saved) => onSaved?.(saved, null),
      });
      if (result) {
        onSaved?.(result.consulta, result.generados);
        onClose?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el pedido de estudio.");
    }
  }

  return (
    <>
      <PanelModal
        open
        size="lg"
        title={`Editar estudio de ${mascota}`}
        onClose={close}
        footer={
          <>
            <button type="button" className={panelSecondaryBtn} disabled={saving} onClick={close}>
              Cancelar
            </button>
            <button
              type="submit"
              form="editar-pedido-form"
              className={panelPrimaryBtn}
              disabled={saving}
            >
              {saving ? "Actualizando…" : "Guardar y descargar"}
            </button>
          </>
        }
      >
        <form id="editar-pedido-form" onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs text-slate-500">
            Los cambios también se guardan en la historia clínica y reemplazan el pedido de
            estudio actual.
          </p>
          <div className="space-y-3">
            {items.map((item, index) => (
              <div
                key={`pedido-${index}`}
                className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500">Pedido {index + 1}</p>
                  <button
                    type="button"
                    className="grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                    aria-label={`Quitar pedido ${index + 1}`}
                    title="Quitar pedido"
                    disabled={items.length <= 1 || saving}
                    onClick={() => setItems((rows) => rows.filter((_, i) => i !== index))}
                  >
                    <IconTrash />
                  </button>
                </div>
                <Field label="Texto del pedido" id={`pedido-texto-${index}`}>
                  <textarea
                    id={`pedido-texto-${index}`}
                    rows={3}
                    className={`${fieldClass} bg-white`}
                    placeholder="Ej. Solicito radiografía de tórax L-L y V-D"
                    value={item.texto}
                    disabled={saving}
                    onChange={(e) => updateItem(index, "texto", e.target.value)}
                  />
                </Field>
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[#f37021]"
                    checked={Boolean(item.incluir_diagnostico)}
                    disabled={saving}
                    onChange={(e) => updateItem(index, "incluir_diagnostico", e.target.checked)}
                  />
                  <span>Incluir diagnóstico en este pedido</span>
                </label>
              </div>
            ))}
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={saving}
              onClick={() => setItems((rows) => [...rows, emptyPedidoEstudioItem()])}
            >
              <IconPlus />
              Pedido de estudio
            </button>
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
