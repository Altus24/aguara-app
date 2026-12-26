"use client";

import { useState } from "react";

import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import PasswordRulesHint from "@/components/auth/PasswordRulesHint";
import PasswordInput from "@/components/shared/PasswordInput";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import { confirmGuardar } from "@/lib/confirmAction";

export default function AuthUpgradeForm({
  email,
  rol,
  onUpgradePassword,
  onGoogle,
  className = "",
  onSaved,
}) {
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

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
        onSaved?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la contraseña.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSave} className={className}>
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
}
