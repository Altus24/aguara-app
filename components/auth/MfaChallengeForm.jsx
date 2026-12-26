"use client";

import { useState } from "react";

import { panelField, panelPrimaryBtn } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";

export default function MfaChallengeForm({ onVerify, onCancel }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await onVerify(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo verificar el código.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-1.5">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Doble autenticación</h2>
        <HelpHint text="Ingresá el código de 6 dígitos de tu app autenticadora." />
      </div>
      <div>
        <label htmlFor="mfa-code" className="mb-1 block text-sm font-medium text-slate-700">
          Código
        </label>
        <input
          id="mfa-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          className={panelField}
        />
      </div>
      {error ? (
        <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={submitting || code.length !== 6} className={`${panelPrimaryBtn} h-10 w-full`}>
        {submitting ? "Verificando…" : "Verificar"}
      </button>
      {onCancel ? (
        <button
          type="button"
          onClick={onCancel}
          className="w-full text-center text-sm text-slate-500 hover:text-slate-800"
        >
          Cancelar
        </button>
      ) : null}
    </form>
  );
}
