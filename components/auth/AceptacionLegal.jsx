import Link from "next/link";

import { PRIVACY_PATH, TERMS_PATH } from "@/lib/legal";

const checkClass = "mt-0.5 size-4 shrink-0 accent-[#f37021]";
const linkClass = "font-medium text-[#f37021] underline hover:text-[#d85a12]";

/** Casillas obligatorias de Términos y Privacidad para las altas de tutor. */
export default function AceptacionLegal({
  idPrefix,
  terminos,
  privacidad,
  onTerminosChange,
  onPrivacidadChange,
}) {
  return (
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
          <Link href={TERMS_PATH} target="_blank" className={linkClass}>
            Términos y Condiciones de Uso
          </Link>{" "}
          de Aguará App, y declaro ser mayor de 18 años.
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
          <Link href={PRIVACY_PATH} target="_blank" className={linkClass}>
            Política de Privacidad
          </Link>{" "}
          (Ley 25.326), y presto consentimiento expreso para que los datos de contacto configurados
          como &quot;Públicos&quot; sean visibles al escanear el código QR de mi mascota.
        </span>
      </label>
    </fieldset>
  );
}
