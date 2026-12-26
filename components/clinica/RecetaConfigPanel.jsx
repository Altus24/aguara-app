"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useMemo, useState } from "react";

import RecetaDocumento from "@/components/clinica/RecetaDocumento";
import HelpHint from "@/components/shared/HelpHint";
import {
  Field,
  cardClass,
  fieldClass,
  formatDate,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { IconEdit } from "@/components/panel/icons";
import ReadField from "@/components/shared/ReadField";
import { confirmGuardar } from "@/lib/confirmAction";
import { actualizarClinica } from "@/lib/chapitas/clinicas";
import {
  RECETA_CONFIG_DEFAULTS,
  normalizeRecetaConfig,
  serializeRecetaConfig,
} from "@/lib/chapitas/recetaConfig";

const LOGO_OPTIONS = [
  { value: 80, label: "Chico" },
  { value: 110, label: "Mediano" },
  { value: 140, label: "Grande" },
  { value: 180, label: "Muy grande" },
];

const PREVIEW_PACIENTE = {
  nombre: "Toby",
  especie: "Canino",
  fecha_nacimiento: "2022-08-15",
  sexo: "Macho",
  raza: "Mestizo",
  peso: 12.5,
};

const PREVIEW_CLIENTE = {
  nombre_completo: "Francisco Baldo",
  direccion: "Las Acacias 367, Luján",
  dni: "30111222",
};

const PREVIEW_MEDICACION = JSON.stringify([
  {
    medicamento: "Prednisolona",
    dosis: "20 mg",
    tiempo: "1 comprimido, cada 24 h por 5 días",
    indicaciones: "Luego dar la mitad por 5 días más",
  },
]);

const PREVIEW_DIAGNOSTICO = "Otitis externa aguda";

function siNo(value) {
  return value ? "Sí" : "No";
}

export default function RecetaConfigPanel({ clinica, onSaved }) {
  const savedConfig = useMemo(
    () => normalizeRecetaConfig(clinica?.receta_config),
    [clinica?.receta_config],
  );
  const [form, setForm] = useState(() => savedConfig);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setForm(savedConfig);
    setMessage("");
    setError("");
    setEditing(false);
  }, [clinica?.id, savedConfig]);

  const displayConfig = editing ? form : savedConfig;
  const logoLabel =
    LOGO_OPTIONS.find((o) => o.value === displayConfig.logo_tamano)?.label ||
    `${displayConfig.logo_tamano}px`;

  function setField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function cancelEdit() {
    setForm(savedConfig);
    setError("");
    setMessage("");
    setEditing(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!(await confirmGuardar("la personalización de la receta"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const updated = await actualizarClinica(clinica.id, {
        receta_config: serializeRecetaConfig(form),
      });
      setForm(normalizeRecetaConfig(updated.receta_config));
      onSaved?.(updated);
      setMessage("Personalización de receta guardada.");
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel-split-receta grid gap-5 lg:grid-cols-[minmax(220px,280px)_minmax(0,1fr)] lg:items-start">
      {!editing ? (
        <div className={`panel-split-receta__form ${cardClass} space-y-4 lg:sticky lg:top-4`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3 className="min-w-0 font-semibold text-aguara-ink">Personalización de receta</h3>
                <HelpHint text="Configuración actual. Tocá el lápiz para cambiarla." />
              </div>
              <button
                type="button"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                title="Editar personalización"
                aria-label="Editar personalización de receta"
                onClick={() => setEditing(true)}
              >
                <IconEdit className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid gap-4">
            <ReadField label="Color de acento">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-6 w-6 rounded border border-stone-200"
                  style={{ background: displayConfig.color_acento }}
                />
                <span className="text-sm text-aguara-ink">{displayConfig.color_acento}</span>
              </div>
            </ReadField>
            <ReadField label="Tamaño del logo" value={logoLabel} />
            <ReadField label="Mostrar logo" value={siNo(displayConfig.mostrar_logo)} />
            <ReadField label="Mostrar teléfono" value={siNo(displayConfig.mostrar_telefono)} />
            <ReadField
              label="Mostrar nombre"
              value={siNo(displayConfig.mostrar_nombre_clinica)}
            />
            <ReadField
              label="Mostrar dirección"
              value={siNo(displayConfig.mostrar_direccion)}
            />
            <ReadField
              label="Marca de agua"
              value={siNo(displayConfig.mostrar_marca_agua)}
            />
            <ReadField
              label="Diagnóstico"
              value={siNo(displayConfig.mostrar_diagnostico)}
            />
            <ReadField
              label="USO VETERINARIO"
              value={siNo(displayConfig.leyenda_uso_veterinario)}
            />
            <ReadField
              label="Etiqueta bajo la firma"
              value={displayConfig.etiqueta_profesional}
            />
            <ReadField label="Texto de pie" value={displayConfig.texto_pie} />
          </div>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className={`panel-split-receta__form ${cardClass} space-y-4 lg:sticky lg:top-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <h3 className="font-semibold text-aguara-ink">Editar personalización</h3>
            <HelpHint text="La vista previa se actualiza al instante. El logo y el teléfono salen del perfil de la clínica." />
          </div>
          <button type="button" className={secondaryBtnClass} onClick={cancelEdit} disabled={saving}>
            Cancelar
          </button>
        </div>

        <div className="grid gap-4">
          <Field label="Color de acento" id="receta-color">
            <div className="flex items-center gap-2">
              <input
                id="receta-color"
                type="color"
                className="h-10 w-14 cursor-pointer rounded border border-stone-200 bg-white p-1"
                value={form.color_acento}
                onChange={(e) => setField("color_acento", e.target.value)}
              />
              <input
                type="text"
                className={fieldClass}
                value={form.color_acento}
                onChange={(e) => setField("color_acento", e.target.value)}
                placeholder="#2f6fed"
              />
            </div>
          </Field>

          <Field label="Tamaño del logo" id="receta-logo-size">
            <OptionCombobox
              id="receta-logo-size"
              className={fieldClass}
              value={form.logo_tamano}
              disabled={!form.mostrar_logo}
              onChange={(e) => setField("logo_tamano", Number(e.target.value))}
            >
              {LOGO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.value}px)
                </option>
              ))}
            </OptionCombobox>
          </Field>

          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.mostrar_logo}
              onChange={(e) => setField("mostrar_logo", e.target.checked)}
            />
            Mostrar logo
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.mostrar_telefono}
              onChange={(e) => setField("mostrar_telefono", e.target.checked)}
            />
            Mostrar teléfono
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.mostrar_nombre_clinica}
              onChange={(e) => setField("mostrar_nombre_clinica", e.target.checked)}
            />
            Mostrar nombre de la clínica
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.mostrar_direccion}
              onChange={(e) => setField("mostrar_direccion", e.target.checked)}
            />
            Mostrar dirección / cobertura
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.mostrar_marca_agua}
              onChange={(e) => setField("mostrar_marca_agua", e.target.checked)}
              disabled={!clinica?.logo_url}
            />
            Logo como marca de agua
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.mostrar_diagnostico}
              onChange={(e) => setField("mostrar_diagnostico", e.target.checked)}
            />
            Incluir diagnóstico en la receta
          </label>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={form.leyenda_uso_veterinario}
              onChange={(e) => setField("leyenda_uso_veterinario", e.target.checked)}
            />
            Incluir leyenda “USO VETERINARIO”
          </label>

          <Field label="Etiqueta bajo la firma" id="receta-etiqueta">
            <input
              id="receta-etiqueta"
              className={fieldClass}
              value={form.etiqueta_profesional}
              onChange={(e) => setField("etiqueta_profesional", e.target.value)}
              placeholder="Veterinaria"
            />
          </Field>

          <Field label="Texto de pie (opcional)" id="receta-pie">
            <textarea
              id="receta-pie"
              rows={2}
              className={fieldClass}
              value={form.texto_pie}
              onChange={(e) => setField("texto_pie", e.target.value)}
              placeholder="Ej.: Receta válida por 30 días. Conservar fuera del alcance de niños."
              maxLength={280}
            />
            <p className="mt-1 text-xs text-stone-400">{form.texto_pie.length}/280</p>
          </Field>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className={primaryBtnClass}>
            {saving ? "Guardando…" : "Guardar personalización"}
          </button>
          <button
            type="button"
            className={secondaryBtnClass}
            disabled={saving}
            onClick={() => {
              setForm({ ...RECETA_CONFIG_DEFAULTS });
              setMessage("");
              setError("");
            }}
          >
            Restaurar valores por defecto
          </button>
          <button type="button" className={secondaryBtnClass} onClick={cancelEdit} disabled={saving}>
            Cancelar
          </button>
        </div>

        {error ? (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {!clinica?.logo_url ? (
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-stone-800">Marca de agua</p>
            <HelpHint text="Para la marca de agua, cargá un logo en Configuración → Perfil." />
          </div>
        ) : null}
      </form>
      )}

      <div className={`${cardClass} min-w-0`}>
        <div className="flex items-center gap-1.5">
          <h3 className="font-semibold text-aguara-ink">
            {editing ? "Vista previa en tiempo real" : "Vista previa"}
          </h3>
          <HelpHint
            text={
              editing
                ? "Ejemplo con datos ficticios. Guardá para aplicar los cambios a las recetas reales."
                : "Así se ven las recetas con la configuración guardada."
            }
          />
        </div>
        <div className="receta-preview-frame mt-4 overflow-x-auto rounded-xl bg-stone-100 p-2 sm:p-4">
          <div className="receta-preview-stage mx-auto">
            <div className="receta-preview-doc shadow-md">
              <RecetaDocumento
                clinica={{ ...clinica, receta_config: displayConfig }}
                paciente={PREVIEW_PACIENTE}
                cliente={PREVIEW_CLIENTE}
                medicacion={PREVIEW_MEDICACION}
                diagnostico={
                  displayConfig.mostrar_diagnostico ? PREVIEW_DIAGNOSTICO : ""
                }
                firmaImagen={null}
                firmadoPor="Lucia · Mat. 7656"
                fechaHoy={formatDate(new Date())}
                config={displayConfig}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
