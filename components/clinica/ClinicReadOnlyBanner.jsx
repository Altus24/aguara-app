"use client";

/** Aviso compacto cuando la clínica está en solo lectura. */
export default function ClinicReadOnlyBanner({ show }) {
  if (!show) return null;
  return (
    <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      Modo solo lectura: podés consultar, pero no crear ni modificar.
    </p>
  );
}
