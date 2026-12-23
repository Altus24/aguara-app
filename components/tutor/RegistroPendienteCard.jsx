"use client";

import { useEffect, useState } from "react";

import AceptacionLegal from "@/components/auth/AceptacionLegal";
import { Field, fieldClass, primaryBtnClass } from "@/components/tutor/ui";
import { registrarAceptacionLegal } from "@/lib/chapitas/aceptacionLegal";
import { emptyTutorPerfilForm, tutorTieneDireccion } from "@/lib/chapitas/tutorPerfilPrefs";
import { actualizarTutor, obtenerTutor } from "@/lib/chapitas/tutorPortal";
import { confirmGuardar } from "@/lib/confirmAction";

function textoPlazo(dias) {
  return dias === 1 ? "Te queda 1 día" : `Te quedan ${dias} días`;
}

/**
 * Cierra el alta de un tutor que no aceptó los términos (ficha creada por una clínica):
 * pide los datos que faltan y la aceptación. Se usa en un modal de Perfil (dentro del plazo)
 * y como pantalla de bloqueo (plazo vencido).
 */
export default function RegistroPendienteCard({
  tutorId,
  bloqueado = false,
  diasRestantes = 0,
  enModal = false,
  onCompletado,
}) {
  const [perfil, setPerfil] = useState(null);
  const [form, setForm] = useState(null);
  const [terminos, setTerminos] = useState(false);
  const [privacidad, setPrivacidad] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const row = await obtenerTutor(tutorId);
        if (cancelled) return;
        setPerfil(row);
        setForm(emptyTutorPerfilForm(row));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar tus datos.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tutorId]);

  // Se decide con lo guardado, no con lo tipeado: el campo no desaparece al completarlo.
  const faltaDireccion = Boolean(perfil) && !tutorTieneDireccion(perfil);
  const faltaDni = Boolean(perfil) && !String(perfil.dni || "").trim();

  function campo(key) {
    return {
      id: `reg-pend-${key}`,
      className: fieldClass,
      value: form[key],
      onChange: (event) => {
        const { value } = event.target;
        setForm((prev) => ({ ...prev, [key]: value }));
      },
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (form.nombre_completo.trim().length < 2) {
      setError("Ingresá tu nombre y apellido.");
      return;
    }
    if (form.telefono.replace(/\D/g, "").length < 6) {
      setError("Ingresá un teléfono válido.");
      return;
    }
    if (
      faltaDireccion &&
      [form.calle, form.localidad, form.provincia].some((v) => !v.trim())
    ) {
      setError("Completá calle, localidad y provincia.");
      return;
    }
    if (!(await confirmGuardar("tus datos y la aceptación de los Términos y Privacidad"))) return;
    setSaving(true);
    try {
      // `direccion` de texto (cargada por la clínica) se conserva si no se pidió la nueva.
      const actualizado = await actualizarTutor(tutorId, {
        ...form,
        direccion: perfil.direccion || "",
      });
      await registrarAceptacionLegal(tutorId);
      onCompletado?.(actualizado);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar el registro.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={
        enModal
          ? "space-y-4"
          : "mb-4 space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5"
      }
    >
      <div>
        {enModal ? null : (
          <h3 className="text-sm font-semibold text-amber-950">Completá tu registro</h3>
        )}
        <p className="mt-1 text-sm text-amber-900/80">
          {bloqueado
            ? "Se venció el plazo. Para seguir usando el portal, completá tus datos y aceptá los Términos y la Política de Privacidad."
            : `Falta que aceptes los Términos y la Política de Privacidad. ${textoPlazo(diasRestantes)}; después el portal se bloquea hasta que lo completes.`}
        </p>
      </div>

      {form ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre y apellido" id="reg-pend-nombre_completo">
            <input required {...campo("nombre_completo")} />
          </Field>
          <Field label="Teléfono" id="reg-pend-telefono">
            <input required type="tel" {...campo("telefono")} />
          </Field>
          {faltaDireccion ? (
            <>
              <Field label="Calle" id="reg-pend-calle">
                <input required {...campo("calle")} />
              </Field>
              <Field label="Numeración (opcional)" id="reg-pend-numeracion">
                <input {...campo("numeracion")} />
              </Field>
              <Field label="Localidad" id="reg-pend-localidad">
                <input required {...campo("localidad")} />
              </Field>
              <Field label="Provincia" id="reg-pend-provincia">
                <input required {...campo("provincia")} />
              </Field>
            </>
          ) : null}
          {faltaDni ? (
            <Field label="DNI (opcional)" id="reg-pend-dni">
              <input inputMode="numeric" autoComplete="off" {...campo("dni")} />
            </Field>
          ) : null}
        </div>
      ) : !error ? (
        <p className="text-sm text-amber-900/80">Cargando tus datos…</p>
      ) : null}

      <AceptacionLegal
        idPrefix="reg-pend"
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

      <button type="submit" disabled={saving || !form} className={primaryBtnClass}>
        {saving ? "Guardando…" : "Completar registro"}
      </button>
    </form>
  );
}
