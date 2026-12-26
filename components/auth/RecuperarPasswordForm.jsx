"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import { panelField, panelPrimaryBtn } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";
import { estadoCuentaParaRecuperar, pedirResetPassword } from "@/lib/chapitas/authAguara";

const NOMBRE_ROL = { tutor: "tutor", clinica: "clínica" };

export default function RecuperarPasswordForm() {
  const searchParams = useSearchParams();
  const initialRol =
    String(searchParams.get("rol") || "").toLowerCase() === "clinica" ? "clinica" : "tutor";
  const [rol, setRol] = useState(initialRol);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  // Estado de la cuenta consultada: define qué aviso o alternativa se muestra.
  const [estado, setEstado] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const otroRol = rol === "clinica" ? "tutor" : "clinica";
  const sent = estado === "ok" || estado === "sin_password";

  useEffect(() => {
    setRol(initialRol);
  }, [initialRol]);

  function limpiarResultado() {
    setError("");
    setEstado("");
  }

  // Next oculta la página al navegar en vez de desmontarla: se vacía al salir.
  useLayoutEffect(() => {
    return () => {
      setEmail("");
      setError("");
      setEstado("");
    };
  }, []);

  function changeRol(next) {
    setRol(next);
    limpiarResultado();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    limpiarResultado();
    setSubmitting(true);
    try {
      const emailNorm = email.trim().toLowerCase();
      const cuenta = await estadoCuentaParaRecuperar(emailNorm, rol);
      if (cuenta === "no_registrado") {
        setError(`No encontramos una cuenta de ${NOMBRE_ROL[rol]} con ese email.`);
        return;
      }
      if (cuenta === "otro_rol") {
        setError(
          `Ese email está registrado como ${NOMBRE_ROL[otroRol]}, no como ${NOMBRE_ROL[rol]}.`,
        );
        setEstado(cuenta);
        return;
      }
      // "sin_password" también envía: puede haber una contraseña creada y todavía sin vincular.
      await pedirResetPassword(emailNorm, rol);
      setEstado(cuenta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el email.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      rol={rol}
      onRolChange={changeRol}
      footer={
        <p className="text-sm text-slate-500">
          <Link href={`/login?rol=${rol}`} className="font-medium text-[#f37021] hover:text-[#d85a12]">
            Volver al ingreso
          </Link>
        </p>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            Restablecer contraseña de {NOMBRE_ROL[rol]}
          </h2>
          <HelpHint text="Te enviamos un enlace al email de la cuenta. Si todavía usás el ingreso temporal, también podés crear la contraseña desde el panel." />
        </div>
        {sent ? (
          <p className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {estado === "sin_password"
              ? `Tu cuenta de ${NOMBRE_ROL[rol]} todavía no tiene una contraseña propia vinculada. Ingresá usando tu email como contraseña y creá una desde el panel. Si ya habías creado una, revisá tu correo: te enviamos el enlace.`
              : "Te enviamos el enlace. Llega en unos minutos; revisá también spam."}
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="reset-email" className="mb-1 block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  limpiarResultado();
                }}
                className={panelField}
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            {estado === "otro_rol" ? (
              <button
                type="button"
                onClick={() => changeRol(otroRol)}
                className="text-sm font-medium text-[#f37021] underline hover:text-[#d85a12]"
              >
                Restablecer como {NOMBRE_ROL[otroRol]}
              </button>
            ) : null}
            <button type="submit" disabled={submitting} className={`${panelPrimaryBtn} h-10 w-full`}>
              {submitting ? "Enviando…" : "Enviar enlace"}
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
