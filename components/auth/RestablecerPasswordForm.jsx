"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import PasswordRulesHint from "@/components/auth/PasswordRulesHint";
import HelpHint from "@/components/shared/HelpHint";
import PasswordInput from "@/components/shared/PasswordInput";
import { panelField, panelPrimaryBtn } from "@/components/panel/ui";
import {
  actualizarPasswordSesion,
  sesionVigente,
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
  const [cuentaAdmin, setCuentaAdmin] = useState(null);
  const rol =
    String(searchParams.get("rol") || metadataRol).toLowerCase() === "clinica"
      ? "clinica"
      : "tutor";
  // Con sesión decide la base; sin sesión (enlace vencido) solo queda el ?rol=.
  const esAdmin = cuentaAdmin ?? searchParams.get("rol") === "admin";
  const recuperarHref = esAdmin ? "/admin/recuperar" : `/recuperar?rol=${rol}`;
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
      const session = await sesionVigente(data.session);
      if (session?.user) {
        const { data: isAdmin, error: adminError } = await supabase.rpc("check_is_superadmin");
        if (adminError) throw adminError;
        if (!cancelled) setCuentaAdmin(isAdmin === true);
      }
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
      // El superadmin no es tutor ni clínica: no se vincula ninguna ficha.
      if (!esAdmin) {
        if (rol === "clinica") await vincularClinicaAuth().catch(() => null);
        else await vincularTutorAuth().catch(() => null);
      }
      await cerrarRecuperacion(supabase);
      // Recarga completa para que los paneles no conserven la sesión en memoria.
      window.location.replace(esAdmin ? "/admin/login?password=ok" : `/login?rol=${rol}&password=ok`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la contraseña.");
    } finally {
      setSubmitting(false);
    }
  }

  const tarjeta = (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">Nueva contraseña</h2>
          <HelpHint text={`Elegí una contraseña segura para ${email || "tu cuenta"}.`} />
        </div>
        {email ? (
          <p className="mt-1 text-sm leading-6 text-slate-500">{email}</p>
        ) : null}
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
              <Link href={recuperarHref} className="text-[#f37021] underline">
                Pedir un enlace nuevo
              </Link>
            </p>
          </form>
        )}
      </div>
  );

  // El shell trae las pestañas Tutores/Clínicas, que no aplican al superadmin.
  if (esAdmin) {
    return <section className="mx-auto w-full max-w-md px-4 py-10 sm:py-12">{tarjeta}</section>;
  }

  return (
    <AuthShell rol={rol} onRolChange={() => {}}>
      {tarjeta}
    </AuthShell>
  );
}
