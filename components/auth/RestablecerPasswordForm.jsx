"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import PasswordRulesHint from "@/components/auth/PasswordRulesHint";
import PasswordInput from "@/components/shared/PasswordInput";
import { panelField, panelPrimaryBtn } from "@/components/panel/ui";
import {
  actualizarPasswordSesion,
  sessionEmail,
  vincularClinicaAuth,
  vincularTutorAuth,
} from "@/lib/chapitas/authAguara";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import { cerrarRecuperacion } from "@/lib/chapitas/recoverySession";
import { confirmGuardar } from "@/lib/confirmAction";
import { supabase } from "@/lib/chapitas/supabaseClient";

export default function RestablecerPasswordForm() {
  const searchParams = useSearchParams();
  const [metadataRol, setMetadataRol] = useState("");
  const rol =
    String(searchParams.get("rol") || metadataRol).toLowerCase() === "clinica"
      ? "clinica"
      : "tutor";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const code = searchParams.get("code");
      if (code) {
        await supabase.auth.exchangeCodeForSession(code);
      }
      // getSession directo: getAuthSession no expone la sesión de recuperación.
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!cancelled) {
        setEmail(sessionEmail(session));
        setMetadataRol(session?.user?.user_metadata?.aguara_rol || "");
        setReady(true);
        if (!session?.user) {
          setError("El enlace venció o no es válido. Pedí uno nuevo.");
        }
      }
    }
    boot().catch(() => {
      if (!cancelled) {
        setReady(true);
        setError("El enlace venció o no es válido. Pedí uno nuevo.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    try {
      validarPasswordNueva(password, passwordConfirm, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revisá la contraseña.");
      return;
    }
    if (!(await confirmGuardar("tu nueva contraseña"))) return;
    setSubmitting(true);
    try {
      await actualizarPasswordSesion(password);
      if (rol === "clinica") await vincularClinicaAuth().catch(() => null);
      else await vincularTutorAuth().catch(() => null);
      await cerrarRecuperacion(supabase);
      // Recarga completa para que los paneles no conserven la sesión en memoria.
      window.location.replace(`/login?rol=${rol}&password=ok`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la contraseña.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell rol={rol} onRolChange={() => {}}>
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Nueva contraseña</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Elegí una contraseña segura para {email || "tu cuenta"}.
        </p>
        {!ready ? (
          <p className="mt-4 text-sm text-slate-500">Validando el enlace…</p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="new-pass" className="mb-1 block text-sm font-medium text-slate-700">
                Contraseña
              </label>
              <PasswordInput
                id="new-pass"
                required
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={panelField}
              />
              <PasswordRulesHint password={password} email={email} />
            </div>
            <div>
              <label htmlFor="new-pass2" className="mb-1 block text-sm font-medium text-slate-700">
                Repetí la contraseña
              </label>
              <PasswordInput
                id="new-pass2"
                required
                autoComplete="new-password"
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
                className={panelField}
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={submitting || !email}
              className={`${panelPrimaryBtn} h-10 w-full`}
            >
              {submitting ? "Guardando…" : "Guardar contraseña"}
            </button>
            <p className="text-center text-sm">
              <Link href={`/recuperar?rol=${rol}`} className="text-[#f37021] underline">
                Pedir un enlace nuevo
              </Link>
            </p>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
