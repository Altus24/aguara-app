"use client";

import { useState } from "react";

import AceptacionLegal from "@/components/auth/AceptacionLegal";
import { primaryBtnClass } from "@/components/clinica/ui";
import { registrarAceptacionLegalClinica } from "@/lib/chapitas/aceptacionLegal";
import { confirmGuardar } from "@/lib/confirmAction";
import { MENSAJE_ACEPTACION_REQUERIDA } from "@/lib/legal";

/** Completa la aceptación legal de una clínica ya registrada. */
export default function RegistroLegalClinica({ clinicaId, onCompletado }) {
  const [terminos, setTerminos] = useState(false);
  const [privacidad, setPrivacidad] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!terminos || !privacidad) {
      setError(MENSAJE_ACEPTACION_REQUERIDA);
      return;
    }
    if (!(await confirmGuardar("la aceptación de los Términos y Privacidad"))) return;
    setSaving(true);
    try {
      await registrarAceptacionLegalClinica(clinicaId);
      onCompletado?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar el registro.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm text-stone-600">
        Para seguir usando el panel, la clínica tiene que aceptar los Términos y la Política de
        Privacidad.
      </p>
      <AceptacionLegal
        idPrefix="reg-legal-clinica"
        audience="clinica"
        terminos={terminos}
        privacidad={privacidad}
        onTerminosChange={setTerminos}
        onPrivacidadChange={setPrivacidad}
      />
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={saving} className={primaryBtnClass}>
        {saving ? "Guardando…" : "Aceptar y continuar"}
      </button>
    </form>
  );
}
