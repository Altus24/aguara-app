"use client";

import { useState } from "react";

import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import PasswordRulesHint from "@/components/auth/PasswordRulesHint";
import PasswordInput from "@/components/shared/PasswordInput";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import { confirmGuardar } from "@/lib/confirmAction";

const DISMISS_KEY = "aguara_auth_upgrade_dismissed";

export default function AuthUpgradeBanner({
  email,
  rol,
  onUpgradePassword,
  onGoogle,
  required = false,
  onSignOut,
}) {
  const [dismissed, setDismissed] = useState(() => {
    if (required || typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem(`${DISMISS_KEY}_${rol}`) === "1";
    } catch {
      return false;
    }
  });
  const [open, setOpen] = useState(required);
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  if (dismissed && !required) return null;

  function dismiss() {
    try {
      window.sessionStorage.setItem(`${DISMISS_KEY}_${rol}`, "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      validarPasswordNueva(password, passwordConfirm, email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revisá la contraseña.");
      return;
    }
    if (!(await confirmGuardar("tu nueva contraseña de ingreso"))) return;
    setBusy(true);
    try {
      const result = await onUpgradePassword(password, passwordConfirm);
      if (result?.needsEmailConfirm) {
        setMessage("Te enviamos un email para confirmar la cuenta. Después ingresá con la contraseña nueva.");
      } else {
        setMessage("Listo. El ingreso temporal con el email ya no vale para esta cuenta.");
        setOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la contraseña.");
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <form
      onSubmit={handleSave}
      className={
        required
          ? "mt-5 space-y-3"
          : "mt-3 space-y-3 rounded-lg border border-amber-200 bg-white p-3"
      }
    >
      <div>
        <label htmlFor={`upgrade-pass-${rol}`} className="mb-1 block text-sm font-medium text-slate-700">
          Nueva contraseña
        </label>
        <PasswordInput
          id={`upgrade-pass-${rol}`}
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
        <PasswordRulesHint password={password} email={email} />
      </div>
      <div>
        <label htmlFor={`upgrade-pass2-${rol}`} className="mb-1 block text-sm font-medium text-slate-700">
          Repetí la contraseña
        </label>
        <PasswordInput
          id={`upgrade-pass2-${rol}`}
          autoComplete="new-password"
          required
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
      </div>
      <GoogleAuthButton
        disabled={busy}
        onClick={async () => {
          if (!(await confirmGuardar("vincular tu cuenta de Google"))) return;
          await onGoogle();
        }}
        label="Vincular Google"
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "Guardando…" : "Guardar contraseña"}
      </button>
    </form>
  );

  if (required) {
    return (
      <section className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-[#f37021]">Primer ingreso</p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
            Creá tu contraseña
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Ingresaste con tu email como contraseña temporal. Para seguir, elegí una contraseña
            segura o vinculá Google.
          </p>
          {email ? (
            <p className="mt-2 text-sm text-slate-500">
              Cuenta: <span className="font-medium text-slate-700">{email}</span>
            </p>
          ) : null}
          {form}
          {onSignOut ? (
            <button
              type="button"
              className="mt-4 text-sm text-slate-500 underline hover:text-slate-800"
              onClick={onSignOut}
            >
              Cerrar sesión
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-950">Mejorá la seguridad de tu cuenta</p>
          <p className="mt-1 text-sm text-amber-900/80">
            Todavía estás usando el ingreso temporal. Creá una contraseña segura o vinculá Google.
            Podés seguir usando el panel y hacerlo más tarde.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
            onClick={() => setOpen((v) => !v)}
          >
            Crear contraseña
          </button>
          <button
            type="button"
            className="text-sm text-amber-900 underline"
            onClick={dismiss}
          >
            Ahora no
          </button>
        </div>
      </div>

      {open ? form : null}
    </div>
  );
}
