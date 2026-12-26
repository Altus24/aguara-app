"use client";

import { useState } from "react";

import TerminosLegalModal from "@/components/legal/TerminosLegalModal";

const checkClass = "mt-0.5 size-4 shrink-0 accent-[#f37021]";
const linkClass =
  "inline bg-transparent p-0 text-left font-medium text-[#f37021] underline hover:text-[#d85a12]";

/** Casillas obligatorias de Términos y Privacidad para las altas de tutor o clínica. */
export default function AceptacionLegal({
  idPrefix,
  terminos,
  privacidad,
  onTerminosChange,
  onPrivacidadChange,
  audience = "tutor",
}) {
  const esClinica = audience === "clinica";
  const [documento, setDocumento] = useState(null);

  function abrirDocumento(event, seccion) {
    event.preventDefault();
    event.stopPropagation();
    setDocumento(seccion);
  }

  return (
    <>
      <fieldset className="space-y-3">
        <legend className="sr-only">Términos y privacidad</legend>
        <label htmlFor={`${idPrefix}-terminos`} className="flex items-start gap-2.5 text-sm leading-6 text-stone-700">
          <input
            id={`${idPrefix}-terminos`}
            type="checkbox"
            required
            checked={terminos}
            onChange={(e) => onTerminosChange(e.target.checked)}
            className={checkClass}
          />
          <span>
            He leído y acepto los{" "}
            <button
              type="button"
              className={linkClass}
              onClick={(event) => abrirDocumento(event, "terminos")}
            >
              Términos y Condiciones de Uso
            </button>{" "}
            {esClinica
              ? "de Aguará App, y declaro estar facultado para registrar y representar a esta clínica."
              : "de Aguará App, y declaro ser mayor de 18 años."}
          </span>
        </label>
        <label htmlFor={`${idPrefix}-privacidad`} className="flex items-start gap-2.5 text-sm leading-6 text-stone-700">
          <input
            id={`${idPrefix}-privacidad`}
            type="checkbox"
            required
            checked={privacidad}
            onChange={(e) => onPrivacidadChange(e.target.checked)}
            className={checkClass}
          />
          <span>
            He leído y acepto la{" "}
            <button
              type="button"
              className={linkClass}
              onClick={(event) => abrirDocumento(event, "privacidad")}
            >
              Política de Privacidad
            </button>{" "}
            {esClinica
              ? "(Ley 25.326), y presto consentimiento para el tratamiento de los datos de la clínica, del director técnico y de los tutores y mascotas que se gestionen en el panel."
              : (
                <>
                  (Ley 25.326), y presto consentimiento expreso para que los datos de contacto
                  configurados como &quot;Públicos&quot; sean visibles al escanear el código QR de mi
                  mascota.
                </>
              )}
          </span>
        </label>
      </fieldset>
      <TerminosLegalModal
        open={Boolean(documento)}
        seccion={documento || "terminos"}
        onClose={() => setDocumento(null)}
      />
    </>
  );
}
