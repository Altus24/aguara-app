"use client";

import { useMemo } from "react";

import OptionCombobox from "@/components/ui/OptionCombobox";
import { RAZA_OTRA, esRazaOtra, razasParaEspecie } from "@/lib/chapitas/razas";

/**
 * Selector de raza con búsqueda mientras se escribe.
 * Misma lógica de catálogo + “Otra raza” que los formularios de clínica/tutor.
 */
export default function RazaCombobox({
  id,
  value = "",
  especie,
  options,
  onChange,
  fieldClass =
    "w-full rounded-md border border-gray-300 px-3 py-2 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500",
  placeholder = "Buscar raza…",
  emptyOptionLabel = "Sin especificar",
}) {
  const razas = Array.isArray(options) ? options : razasParaEspecie(especie);

  const razaActual = String(value || "");
  const razaFueraDeLista = Boolean(razaActual) && !razas.includes(razaActual);
  const selectedCatalog =
    esRazaOtra(razaActual) || razaFueraDeLista ? RAZA_OTRA : razaActual;
  const mostrarRazaLibre = selectedCatalog === RAZA_OTRA;

  const comboOptions = useMemo(
    () => [
      { value: "", label: emptyOptionLabel },
      ...razas.map((raza) => ({ value: raza, label: raza })),
    ],
    [razas, emptyOptionLabel],
  );

  return (
    <div>
      <OptionCombobox
        id={id}
        value={selectedCatalog}
        options={comboOptions}
        placeholder={placeholder}
        fieldClass={fieldClass}
        allowClear
        clearLabel="Quitar raza"
        onChange={(e) => onChange?.(e.target.value)}
      />

      {mostrarRazaLibre ? (
        <input
          id={id ? `${id}-otra` : undefined}
          className={`${fieldClass} mt-2`}
          value={esRazaOtra(razaActual) ? "" : razaActual}
          onChange={(e) =>
            onChange?.(e.target.value.trim() ? e.target.value : RAZA_OTRA)
          }
          placeholder="Escribí la raza"
          aria-label="Especificar otra raza"
        />
      ) : null}
    </div>
  );
}
