"use client";

import { PASSWORD_HINT, passwordChecks } from "@/lib/chapitas/authPassword";
import HelpHint from "@/components/shared/HelpHint";

export default function PasswordRulesHint({ password, email }) {
  const checks = passwordChecks(password, email);
  const items = [
    { ok: checks.length, label: "8 caracteres o más" },
    { ok: checks.upper && checks.lower, label: "Mayúscula y minúscula" },
    { ok: checks.number, label: "Al menos un número" },
    { ok: checks.distinctFromEmail, label: "Distinta del email" },
  ];

  return (
    <div className="mt-1.5 space-y-1">
      <div className="flex items-center gap-1.5">
        <p className="text-xs font-medium text-slate-600">Requisitos</p>
        <HelpHint text={PASSWORD_HINT} label="Ayuda: Contraseña" />
      </div>
      {password ? (
        <ul className="grid gap-0.5 text-xs sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.label} className={item.ok ? "text-emerald-700" : "text-slate-500"}>
              {item.ok ? "✓" : "·"} {item.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
