"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import { panelField, panelPrimaryBtn } from "@/components/panel/ui";
import { pedirResetPassword } from "@/lib/chapitas/authAguara";

export default function RecuperarPasswordForm() {
  const searchParams = useSearchParams();
  const initialRol =
    String(searchParams.get("rol") || "").toLowerCase() === "clinica" ? "clinica" : "tutor";
  const [rol, setRol] = useState(initialRol);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await pedirResetPassword(email.trim().toLowerCase(), rol);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el email.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      rol={rol}
      onRolChange={setRol}
      footer={
        <p className="text-sm text-slate-500">
          <Link href={`/login?rol=${rol}`} className="font-medium text-[#f37021] hover:text-[#d85a12]">
            Volver al ingreso
          </Link>
        </p>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Restablecer contraseña</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Te enviamos un enlace al email de la cuenta. Si todavía usás el ingreso temporal, también
          podés crear la contraseña desde el aviso del panel.
        </p>
        {sent ? (
          <p className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Si ese email tiene cuenta, vas a recibir el enlace en unos minutos. Revisá también spam.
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
                onChange={(event) => setEmail(event.target.value)}
                className={panelField}
              />
            </div>
            {error ? (
              <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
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
