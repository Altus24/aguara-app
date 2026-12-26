"use client";

import { useEffect, useState } from "react";

import HelpHint from "@/components/shared/HelpHint";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  confirmarAltaTotp,
  desactivarTotp,
  getAuthSession,
  iniciarAltaTotp,
  listarFactoresTotp,
} from "@/lib/chapitas/authAguara";

export default function MfaSettingsPanel({ compact = false, email = "" }) {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [factors, setFactors] = useState([]);
  const [enroll, setEnroll] = useState(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const session = await getAuthSession();
    const sessionMail = String(session?.user?.email || "")
      .trim()
      .toLowerCase();
    const expected = String(email || "")
      .trim()
      .toLowerCase();
    const sameAccount = Boolean(session?.user) && (!expected || sessionMail === expected);
    setHasSession(sameAccount);
    if (!sameAccount) {
      setFactors([]);
      return;
    }
    const list = await listarFactoresTotp();
    setFactors(list);
  }

  useEffect(() => {
    refresh()
      .catch((err) => setError(err instanceof Error ? err.message : "No se pudo leer el 2FA."))
      .finally(() => setReady(true));
  }, [email]);

  async function startEnroll() {
    setError("");
    setMessage("");
    if (!(await confirmGuardar("la activación del doble factor"))) return;
    setBusy(true);
    try {
      const data = await iniciarAltaTotp();
      setEnroll(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar el 2FA.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmEnroll(event) {
    event.preventDefault();
    if (!enroll?.id) return;
    setError("");
    setBusy(true);
    try {
      await confirmarAltaTotp(enroll.id, code);
      setEnroll(null);
      setCode("");
      setMessage("Doble factor activado. Lo vas a necesitar en el próximo ingreso.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo confirmar el código.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    const factor = factors[0];
    if (!factor) return;
    if (!(await confirmEliminar("el doble factor de esta cuenta"))) return;
    setBusy(true);
    setError("");
    try {
      await desactivarTotp(factor.id);
      setMessage("Doble factor desactivado.");
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo desactivar. Si perdiste el teléfono, contactá a Aguará.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <p className="text-sm text-slate-500">Cargando seguridad…</p>;
  }

  return (
    <div className={compact ? "space-y-3" : "space-y-3 rounded-xl border border-slate-200 bg-white p-4"}>
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold text-slate-900">Doble autenticación</h3>
        <span className="text-xs font-normal text-slate-500">(opcional)</span>
        <HelpHint text="Usá una app como Google Authenticator o Authy. Si perdés el teléfono, hay que contactar a Aguará para recuperar el acceso." />
      </div>

      {!hasSession ? (
        <p className="text-sm text-amber-800">
          Primero creá una contraseña segura o vinculá Google. El 2FA no está disponible en el ingreso
          temporal.
        </p>
      ) : factors.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-emerald-700">Está activo en esta cuenta.</p>
          <button
            type="button"
            disabled={busy}
            onClick={disable}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            Desactivar
          </button>
        </div>
      ) : enroll ? (
        <form onSubmit={confirmEnroll} className="space-y-3">
          {enroll.totp?.qr_code ? (
            // El QR de Supabase ya viene como SVG/data URL.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={enroll.totp.qr_code}
              alt="Código QR para la app autenticadora"
              className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-2"
            />
          ) : null}
          {enroll.totp?.secret ? (
            <p className="break-all text-xs text-slate-500">
              Si no podés escanear, cargá esta clave: <span className="font-mono">{enroll.totp.secret}</span>
            </p>
          ) : null}
          <input
            id="mfa-enroll-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Código de 6 dígitos"
          />
          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Confirmar código
          </button>
        </form>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={startEnroll}
          className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Activar doble factor
        </button>
      )}

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
    </div>
  );
}
