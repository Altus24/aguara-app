"use client";

import { useState } from "react";

import AuthUpgradeForm from "@/components/auth/AuthUpgradeForm";
import HelpHint from "@/components/shared/HelpHint";

const DISMISS_KEY = "aguara_auth_upgrade_dismissed";

export function authUpgradeDismissKey(rol) {
  return `${DISMISS_KEY}_${rol}`;
}

function IconShield({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" />
      <path d="M12 8v5" />
      <circle cx="12" cy="16" r="0.8" fill="currentColor" />
    </svg>
  );
}

export default function AuthUpgradeBanner({
  email,
  rol,
  onUpgradePassword,
  onGoogle,
  required = false,
  onSignOut,
  openTick = 0,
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
  const [seenOpenTick, setSeenOpenTick] = useState(openTick);

  if (openTick !== seenOpenTick) {
    setSeenOpenTick(openTick);
    if (openTick) {
      setDismissed(false);
      setOpen(true);
    }
  }

  if (dismissed && !required) return null;

  function dismiss() {
    try {
      window.sessionStorage.setItem(`${DISMISS_KEY}_${rol}`, "1");
    } catch {
      /* ignore */
    }
    setDismissed(true);
  }

  const form = (
    <AuthUpgradeForm
      email={email}
      rol={rol}
      onUpgradePassword={onUpgradePassword}
      onGoogle={onGoogle}
      onSaved={() => setOpen(false)}
      className={
        required
          ? "mt-5 space-y-3"
          : "mt-3 space-y-3 rounded-xl border border-[#f0d7a4] bg-white p-3"
      }
    />
  );

  if (required) {
    return (
      <section className="flex min-h-screen items-center justify-center bg-[#f8fafc] px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-[#f37021]">Primer ingreso</p>
          <div className="mt-2 flex items-center gap-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Creá tu contraseña
            </h1>
            <HelpHint text="Ingresaste con tu email como contraseña temporal. Para seguir, elegí una contraseña segura o vinculá Google." />
          </div>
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
    <div className="h-full rounded-xl border border-[#f0d7a4] bg-[#fff8e8] px-3 py-2.5 shadow-sm">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#fdecc8] text-[#c47b1a]">
          <IconShield className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm leading-5 text-stone-700">
              Estás navegando con ingreso temporal. Protegé tu cuenta ahora.
            </p>
            <button
              type="button"
              aria-label="Cerrar aviso"
              title="Cerrar"
              onClick={dismiss}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-base leading-none text-stone-400 hover:bg-[#fdecc8] hover:text-stone-700"
            >
              ×
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-md bg-[#f37021] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#d85a12]"
              onClick={() => setOpen((v) => !v)}
            >
              Crear contraseña
            </button>
            <button
              type="button"
              className="text-sm font-medium text-stone-500 hover:text-stone-800"
              onClick={dismiss}
            >
              Omitir
            </button>
          </div>
          {open ? form : null}
        </div>
      </div>
    </div>
  );
}
