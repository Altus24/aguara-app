"use client";

import { createContext, useContext, useMemo } from "react";

import { resolveClinicaAcceso } from "@/lib/chapitas/clinicaAcceso";

const ClinicAccessContext = createContext(null);

export function ClinicAccessProvider({ clinica, children }) {
  const value = useMemo(() => resolveClinicaAcceso(clinica), [clinica]);
  return (
    <ClinicAccessContext.Provider value={value}>{children}</ClinicAccessContext.Provider>
  );
}

export function useClinicAccess() {
  const ctx = useContext(ClinicAccessContext);
  if (!ctx) {
    return {
      modo: "completo",
      canWrite: true,
      canConfig: true,
      canViewOps: true,
      accesoHasta: null,
      vigente: true,
      diasRestantes: null,
    };
  }
  return ctx;
}
