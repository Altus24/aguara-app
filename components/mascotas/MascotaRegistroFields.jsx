"use client";

import DateCombobox from "@/components/ui/DateCombobox";
import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useState } from "react";

import {
  IncompleteDot,
  incompleteGroupBoxClass,
  isBlankValue,
  withIncompleteFieldClass,
} from "@/components/clinica/ui";
import {
  ESPECIE_AVE,
  ESPECIES_MASCOTA,
  composeEspecie,
  especieDetalleFromValue,
  especieSelectValue,
  esEspecieAve,
} from "@/lib/chapitas/especiesMascota";
import RazaCombobox from "@/components/mascotas/RazaCombobox";
import HelpHint from "@/components/shared/HelpHint";
import { razasParaEspecie } from "@/lib/chapitas/razas";
import { etiquetaClinicaNombreLocalidad } from "@/lib/chapitas/ubicacionesAr";
import { confirmGuardar } from "@/lib/confirmAction";
import { cropFotoPerfil } from "@/lib/cropFotoPerfil";

export { ESPECIES_MASCOTA, ESPECIE_AVE, composeEspecie, especieSelectValue, esEspecieAve };
export const SEXOS_MASCOTA = ["Macho", "Hembra"];
export const TEMPERAMENTOS_MASCOTA = [
  "Agresivo",
  "Asustadizo",
  "Nervioso",
  "Tranquilo",
  "Amigable",
];

/** Lista ordenada del catálogo a partir de string (coma) o array. */
export function parseTemperamentos(value) {
  if (value == null || value === "") return [];
  const raw = Array.isArray(value)
    ? value
    : String(value)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  const set = new Set(raw);
  return TEMPERAMENTOS_MASCOTA.filter((t) => set.has(t));
}

/** Persistir / mostrar: "Tranquilo, Amigable" o "". */
export function serializeTemperamentos(listOrValue) {
  const ordered = parseTemperamentos(listOrValue);
  return ordered.length ? ordered.join(", ") : "";
}

export function toggleTemperamentoValue(current, option) {
  if (!TEMPERAMENTOS_MASCOTA.includes(option)) {
    return serializeTemperamentos(current);
  }
  const set = new Set(parseTemperamentos(current));
  if (set.has(option)) set.delete(option);
  else set.add(option);
  return serializeTemperamentos([...set]);
}

/** Checkboxes de temperamento (multi-selección). */
export function TemperamentoCheckboxes({
  idPrefix = "temperamento",
  value,
  onChange,
  required = false,
  className = "",
  labelClassName = "flex items-center gap-2 text-sm text-stone-700",
  showIncomplete = false,
  label = "Temperamento",
}) {
  const selected = parseTemperamentos(value);
  const blank = selected.length === 0;

  return (
    <fieldset className={className}>
      <legend className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700">
        {showIncomplete ? <IncompleteDot show={blank} /> : null}
        {label}
        {required ? " *" : ""}
      </legend>
      <div
        className={
          showIncomplete && blank
            ? `${incompleteGroupBoxClass} flex flex-wrap gap-x-4 gap-y-2 p-3`
            : "flex flex-wrap gap-x-4 gap-y-2"
        }
      >
        {TEMPERAMENTOS_MASCOTA.map((t) => {
          const inputId = `${idPrefix}-${t.toLowerCase()}`;
          return (
            <label key={t} htmlFor={inputId} className={labelClassName}>
              <input
                id={inputId}
                type="checkbox"
                checked={selected.includes(t)}
                onChange={() => onChange(toggleTemperamentoValue(value, t))}
                className="accent-[#f37021]"
              />
              {t}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export const EMPTY_PET_FORM = {
  nombre_mascota: "",
  especie: "Canino",
  especie_detalle: "",
  raza: "",
  sexo: "Macho",
  castrado: "",
  temperamento: "",
  color: "",
  fecha_nacimiento: "",
  peso: "",
  nro_chip: "",
  enfermedad: "",
  medicacion: "",
  datos_adicionales: "",
  clinica_cabecera_id: "",
  clinica_ref_nombre: "",
  clinica_ref_direccion: "",
  clinica_ref_telefono: "",
};

/** Formulario vacío con clínica de cabecera preseleccionada (alta desde clínica). */
export function emptyPetFormConCabecera(clinicaId) {
  return {
    ...EMPTY_PET_FORM,
    clinica_cabecera_id: clinicaId || "",
  };
}

export const CLINICA_AGREGAR_VALUE = "__agregar__";

const defaultFieldClass =
  "w-full rounded-md border border-gray-300 px-3 py-2 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500";

/**
 * Campos de mascota alineados al formulario de activación de identificador.
 */
export default function MascotaRegistroFields({
  form,
  onChange,
  fotoInputId = "foto",
  preview = null,
  onPhoto,
  fieldClass = defaultFieldClass,
  showTitle = true,
  nombreKey = "nombre_mascota",
  clinicas = null,
  onGuardarClinicaRef = null,
}) {
  const [clinicaRefMsg, setClinicaRefMsg] = useState("");
  const [guardandoClinicaRef, setGuardandoClinicaRef] = useState(false);
  const [showClinicaRefModal, setShowClinicaRefModal] = useState(false);
  const [draftRef, setDraftRef] = useState({
    nombre: "",
    direccion: "",
    telefono: "",
  });

  function set(name, value) {
    onChange(name, value);
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) {
      onPhoto?.(event);
      return;
    }
    try {
      const cropped = await cropFotoPerfil(file);
      if (!cropped) return;
      const transfer = new DataTransfer();
      transfer.items.add(cropped);
      onPhoto?.({
        target: { files: transfer.files, value: "" },
      });
    } catch (err) {
      // Dejamos que el padre muestre el error si revalida el tipo;
      // si el crop falla, reenviamos el archivo original vía input simulado.
      console.error(err);
      const transfer = new DataTransfer();
      transfer.items.add(file);
      onPhoto?.({
        target: { files: transfer.files, value: "" },
      });
    }
  }

  const nombre = form[nombreKey] ?? form.nombre_mascota ?? "";
  const especieSelect = especieSelectValue(form.especie);
  const especieEnCatalogo = ESPECIES_MASCOTA.includes(especieSelect);
  const especieDetalle =
    form.especie_detalle != null && String(form.especie_detalle).length
      ? form.especie_detalle
      : especieDetalleFromValue(form.especie);
  const mostrarAveDetalle = esEspecieAve(especieSelect);
  const razaActual = form.raza || "";
  const tieneClinicaRef = Boolean(String(form.clinica_ref_nombre || "").trim());
  const clinicasValidas = Array.isArray(clinicas)
    ? clinicas.filter((c) => c?.id && String(c.nombre || "").trim())
    : [];
  const cabeceraEnLista = clinicasValidas.some(
    (c) => String(c.id) === String(form.clinica_cabecera_id || ""),
  );
  // Vacío = “Sin clínica de cabecera”. Si el id apunta a una borrada, no lo mostramos fantasma.
  const clinicaSelectValue = cabeceraEnLista
    ? form.clinica_cabecera_id
    : tieneClinicaRef
      ? CLINICA_AGREGAR_VALUE
      : "";

  // Si el id guardado ya no está en la lista, limpiamos (queda “Sin clínica de cabecera”).
  // No forzamos la primera clínica: vacío es una opción válida.
  useEffect(() => {
    if (!Array.isArray(clinicas)) return;
    if (tieneClinicaRef) return;
    if (!form.clinica_cabecera_id) return;
    if (cabeceraEnLista) return;
    onChange("clinica_cabecera_id", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicasValidas.map((c) => c.id).join("|"), form.clinica_cabecera_id, tieneClinicaRef]);

  function openClinicaRefModal() {
    setDraftRef({
      nombre: form.clinica_ref_nombre || "",
      direccion: form.clinica_ref_direccion || "",
      telefono: form.clinica_ref_telefono || "",
    });
    setClinicaRefMsg("");
    setShowClinicaRefModal(true);
  }

  function handleClinicaSelectChange(value) {
    if (value === CLINICA_AGREGAR_VALUE) {
      set("clinica_cabecera_id", "");
      openClinicaRefModal();
      return;
    }
    setShowClinicaRefModal(false);
    set("clinica_cabecera_id", value);
    // Lista o “Sin clínica de cabecera”: limpia la clínica de referencia manual.
    set("clinica_ref_nombre", "");
    set("clinica_ref_direccion", "");
    set("clinica_ref_telefono", "");
    setClinicaRefMsg("");
  }

  async function handleGuardarClinicaRef() {
    const nombreClinica = String(draftRef.nombre || "").trim();
    if (!nombreClinica) {
      setClinicaRefMsg("Indicá al menos el nombre de la clínica.");
      return;
    }
    if (!(await confirmGuardar(`la clínica de referencia “${nombreClinica}”`))) return;
    setGuardandoClinicaRef(true);
    setClinicaRefMsg("");
    const payload = {
      clinica_ref_nombre: nombreClinica,
      clinica_ref_direccion: String(draftRef.direccion || "").trim(),
      clinica_ref_telefono: String(draftRef.telefono || "").trim(),
    };
    try {
      set("clinica_cabecera_id", "");
      set("clinica_ref_nombre", payload.clinica_ref_nombre);
      set("clinica_ref_direccion", payload.clinica_ref_direccion);
      set("clinica_ref_telefono", payload.clinica_ref_telefono);
      if (typeof onGuardarClinicaRef === "function") {
        await onGuardarClinicaRef(payload);
      }
      setClinicaRefMsg("Clínica de referencia guardada.");
      setShowClinicaRefModal(false);
    } catch (err) {
      setClinicaRefMsg(
        err instanceof Error ? err.message : "No se pudo guardar la clínica.",
      );
    } finally {
      setGuardandoClinicaRef(false);
    }
  }

  return (
    <div className="space-y-4">
      {showTitle ? (
        <h3 className="border-b border-stone-200 pb-2 text-base font-semibold text-stone-900">
          Datos del animal
        </h3>
      ) : null}

      <div>
        <label
          htmlFor={`${fotoInputId}-nombre`}
          className="mb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700"
        >
          <IncompleteDot show={isBlankValue(nombre)} />
          Nombre *
        </label>
        <input
          id={`${fotoInputId}-nombre`}
          type="text"
          required
          value={nombre}
          onChange={(e) => set(nombreKey, e.target.value)}
          className={withIncompleteFieldClass(fieldClass, isBlankValue(nombre))}
        />
      </div>

      <div>
        <label htmlFor={fotoInputId} className="mb-1 block text-sm font-medium text-gray-700">
          Foto
        </label>
        <input
          id={fotoInputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => void handlePhotoChange(event)}
          className={`${fieldClass} py-2 file:mr-3 file:rounded-full file:border-0 file:bg-orange-50 file:px-3 file:py-1 file:text-sm file:font-medium file:text-orange-800`}
        />
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Vista previa" className="mt-3 size-24 rounded-full object-cover" />
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${fotoInputId}-especie`} className="mb-1 block text-sm font-medium text-gray-700">
            Especie *
          </label>
          <OptionCombobox
            id={`${fotoInputId}-especie`}
            value={especieEnCatalogo ? especieSelect : form.especie || especieSelect}
            placeholder="Buscar especie…"
            onChange={(e) => {
              const next = e.target.value;
              set("especie", next);
              if (next !== ESPECIE_AVE) set("especie_detalle", "");
              const nextRazas = razasParaEspecie(next);
              if (razaActual && !nextRazas.includes(razaActual)) {
                set("raza", "");
              }
            }}
            className={fieldClass}
          >
            {ESPECIES_MASCOTA.map((especie) => (
              <option key={especie} value={especie}>
                {especie}
              </option>
            ))}
            {!especieEnCatalogo && form.especie ? (
              <option value={form.especie}>{form.especie}</option>
            ) : null}
          </OptionCombobox>
          {mostrarAveDetalle ? (
            <input
              id={`${fotoInputId}-especie-detalle`}
              className={`${withIncompleteFieldClass(fieldClass, isBlankValue(especieDetalle))} mt-2`}
              value={especieDetalle}
              onChange={(e) => {
                const detalle = e.target.value;
                set("especie_detalle", detalle);
                set("especie", composeEspecie(ESPECIE_AVE, detalle));
              }}
              placeholder="¿Qué ave? Ej.: loro, canario…"
              required
              aria-label="Especificar ave"
            />
          ) : null}
        </div>
        <div>
          <label htmlFor={`${fotoInputId}-raza`} className="mb-1 block text-sm font-medium text-gray-700">
            Raza
          </label>
          <RazaCombobox
            id={`${fotoInputId}-raza`}
            value={razaActual}
            especie={especieSelect}
            onChange={(next) => set("raza", next)}
            fieldClass={fieldClass}
            emptyOptionLabel="Seleccionar…"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${fotoInputId}-sexo`} className="mb-1 block text-sm font-medium text-gray-700">
            Sexo *
          </label>
          <OptionCombobox
            id={`${fotoInputId}-sexo`}
            value={form.sexo || "Macho"}
            placeholder="Buscar sexo…"
            onChange={(e) => set("sexo", e.target.value)}
            className={fieldClass}
          >
            {SEXOS_MASCOTA.map((sexo) => (
              <option key={sexo} value={sexo}>
                {sexo}
              </option>
            ))}
          </OptionCombobox>
        </div>
        <div>
          <label
            htmlFor={`${fotoInputId}-castrado`}
            className="mb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700"
          >
            <IncompleteDot show={isBlankValue(form.castrado)} />
            Castrado *
          </label>
          <OptionCombobox
            id={`${fotoInputId}-castrado`}
            value={form.castrado || ""}
            placeholder="Buscar…"
            onChange={(e) => set("castrado", e.target.value)}
            required
            className={withIncompleteFieldClass(fieldClass, isBlankValue(form.castrado))}
          >
            <option value="">Elegí una opción</option>
            <option value="si">Sí</option>
            <option value="no">No</option>
            <option value="ns">No lo sé</option>
          </OptionCombobox>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TemperamentoCheckboxes
          idPrefix={`${fotoInputId}-temperamento`}
          value={form.temperamento}
          onChange={(next) => set("temperamento", next)}
          required
          showIncomplete
        />
        <div>
          <label htmlFor={`${fotoInputId}-color`} className="mb-1 block text-sm font-medium text-gray-700">
            Color
          </label>
          <input
            id={`${fotoInputId}-color`}
            type="text"
            value={form.color || ""}
            onChange={(e) => set("color", e.target.value)}
            placeholder="Ej. negro, atigrado, blanco y marrón"
            className={fieldClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${fotoInputId}-fecha_nacimiento`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Fecha de nacimiento
          </label>
          <DateCombobox
            id={`${fotoInputId}-fecha_nacimiento`}
            value={form.fecha_nacimiento || ""}
            onChange={(e) => set("fecha_nacimiento", e.target.value)}
            className={fieldClass}
            disableFuture
            placeholder="Elegí una fecha"
          />
        </div>
        <div>
          <label htmlFor={`${fotoInputId}-peso`} className="mb-1 block text-sm font-medium text-gray-700">
            Peso (kg)
          </label>
          <input
            id={`${fotoInputId}-peso`}
            type="number"
            step="0.1"
            min="0"
            value={form.peso || ""}
            onChange={(e) => set("peso", e.target.value)}
            className={fieldClass}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${fotoInputId}-nro_chip`} className="mb-1 block text-sm font-medium text-gray-700">
          N° de chip
        </label>
        <input
          id={`${fotoInputId}-nro_chip`}
          type="text"
          value={form.nro_chip || ""}
          onChange={(e) => set("nro_chip", e.target.value)}
          className={fieldClass}
        />
      </div>

      <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3">
        <p className="flex items-center gap-1.5 text-sm font-medium text-stone-800">
          Clínica de cabecera{" "}
          <span className="font-normal text-stone-500">(opcional)</span>
          <HelpHint text="Podés dejarla sin clínica de cabecera, elegir una de la lista o usar “Agregar clínica” para una de referencia." />
        </p>

        <div>
          <label
            htmlFor={`${fotoInputId}-clinica_cabecera`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Clínica
          </label>
          <OptionCombobox
            id={`${fotoInputId}-clinica_cabecera`}
            value={clinicaSelectValue}
            placeholder="Buscar clínica…"
            onChange={(e) => handleClinicaSelectChange(e.target.value)}
            className={fieldClass}
          >
            <option value="">Sin clínica de cabecera</option>
            {clinicasValidas.map((c) => (
              <option key={c.id} value={c.id}>
                {etiquetaClinicaNombreLocalidad(c)}
              </option>
            ))}
            <option value={CLINICA_AGREGAR_VALUE}>Agregar clínica</option>
          </OptionCombobox>
        </div>

        {tieneClinicaRef && !form.clinica_cabecera_id ? (
          <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700">
            <p className="font-medium">{form.clinica_ref_nombre}</p>
            {form.clinica_ref_direccion ? (
              <p className="text-stone-500">{form.clinica_ref_direccion}</p>
            ) : null}
            {form.clinica_ref_telefono ? (
              <p className="text-stone-500">Tel. {form.clinica_ref_telefono}</p>
            ) : null}
            <button
              type="button"
              className="mt-2 text-sm font-medium text-orange-700 hover:underline"
              onClick={openClinicaRefModal}
            >
              Editar clínica de referencia
            </button>
          </div>
        ) : null}

        {clinicaRefMsg && !showClinicaRefModal ? (
          <p
            className={`text-sm ${
              /guardada/i.test(clinicaRefMsg) ? "text-emerald-700" : "text-amber-700"
            }`}
          >
            {clinicaRefMsg}
          </p>
        ) : null}
      </div>

      {showClinicaRefModal ? (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${fotoInputId}-clinica-ref-title`}
          onClick={() => setShowClinicaRefModal(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-1.5">
              <h2
                id={`${fotoInputId}-clinica-ref-title`}
                className="text-lg font-semibold text-stone-900"
              >
                Clínica de referencia
              </h2>
              <HelpHint text="Aunque no esté en Aguará, queda como referencia de la mascota." />
            </div>
            <div>
              <label
                htmlFor={`${fotoInputId}-clinica_ref_nombre`}
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Nombre de la clínica
              </label>
              <input
                id={`${fotoInputId}-clinica_ref_nombre`}
                type="text"
                autoFocus
                value={draftRef.nombre}
                onChange={(e) => {
                  setDraftRef((d) => ({ ...d, nombre: e.target.value }));
                  setClinicaRefMsg("");
                }}
                className={fieldClass}
                placeholder="Ej. Veterinaria San Martín"
              />
            </div>
            <div>
              <label
                htmlFor={`${fotoInputId}-clinica_ref_direccion`}
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Dirección
              </label>
              <input
                id={`${fotoInputId}-clinica_ref_direccion`}
                type="text"
                value={draftRef.direccion}
                onChange={(e) => {
                  setDraftRef((d) => ({ ...d, direccion: e.target.value }));
                  setClinicaRefMsg("");
                }}
                className={fieldClass}
                placeholder="Calle, número, localidad"
              />
            </div>
            <div>
              <label
                htmlFor={`${fotoInputId}-clinica_ref_telefono`}
                className="mb-1 block text-sm font-medium text-gray-700"
              >
                Teléfono de contacto
              </label>
              <input
                id={`${fotoInputId}-clinica_ref_telefono`}
                type="tel"
                value={draftRef.telefono}
                onChange={(e) => {
                  setDraftRef((d) => ({ ...d, telefono: e.target.value }));
                  setClinicaRefMsg("");
                }}
                className={fieldClass}
                placeholder="Ej. 261 555-1234"
              />
            </div>
            {clinicaRefMsg ? (
              <p
                className={`text-sm ${
                  /guardada/i.test(clinicaRefMsg)
                    ? "text-emerald-700"
                    : "text-amber-700"
                }`}
              >
                {clinicaRefMsg}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                onClick={() => setShowClinicaRefModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={guardandoClinicaRef}
                onClick={handleGuardarClinicaRef}
                className="rounded-md bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {guardandoClinicaRef ? "Guardando…" : "Guardar clínica"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor={`${fotoInputId}-enfermedad`} className="mb-1 block text-sm font-medium text-gray-700">
          ¿Posee alguna enfermedad? ¿Cuál?
        </label>
        <textarea
          id={`${fotoInputId}-enfermedad`}
          rows={2}
          value={form.enfermedad || ""}
          onChange={(e) => set("enfermedad", e.target.value)}
          className={fieldClass}
        />
      </div>

      <div>
        <label htmlFor={`${fotoInputId}-medicacion`} className="mb-1 block text-sm font-medium text-gray-700">
          ¿Toma alguna medicación?
        </label>
        <textarea
          id={`${fotoInputId}-medicacion`}
          rows={2}
          value={form.medicacion || ""}
          onChange={(e) => set("medicacion", e.target.value)}
          className={fieldClass}
        />
      </div>

      <div>
        <label
          htmlFor={`${fotoInputId}-datos_adicionales`}
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Otros datos
        </label>
        <textarea
          id={`${fotoInputId}-datos_adicionales`}
          rows={4}
          value={form.datos_adicionales || ""}
          onChange={(e) => set("datos_adicionales", e.target.value)}
          className={fieldClass}
        />
      </div>
    </div>
  );
}

export function validateMascotaRegistroForm(form, { nombreKey = "nombre_mascota" } = {}) {
  const nombre = String(form[nombreKey] ?? form.nombre_mascota ?? "").trim();
  if (
    !nombre ||
    !form.sexo ||
    form.castrado === "" ||
    !parseTemperamentos(form.temperamento).length
  ) {
    return "Completá los campos obligatorios de la mascota.";
  }
  if (esEspecieAve(form.especie)) {
    const detalle =
      String(form.especie_detalle || "").trim() ||
      especieDetalleFromValue(form.especie);
    if (!detalle) return "Indicá qué ave es.";
  }
  return "";
}

/** Valor de especie listo para persistir (compone Ave + detalle). */
export function especieParaGuardar(form) {
  const select = especieSelectValue(form?.especie);
  const detalle =
    String(form?.especie_detalle || "").trim() ||
    especieDetalleFromValue(form?.especie);
  return composeEspecie(select, detalle);
}
