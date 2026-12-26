"use client";

import { useEffect, useMemo, useState } from "react";

import {
  cargarEstadoSetupClinica,
  cargarHorariosSetupClinica,
  tabsIncompletasClinica,
  tareasSetupClinica,
} from "@/lib/chapitas/setupTareas";

const SIN_DATOS = { horarios: 0, serviciosActivos: 0, veterinarios: 0 };
/** Mientras no llegó el conteo, no marcar esas pestañas como incompletas. */
const SIN_MARCAR_OPERATIVO = { horarios: 1, serviciosActivos: 1, veterinarios: 1 };

export function useClinicaSetupStatus(
  clinica,
  { legalPendiente = false, needsAuthUpgrade = false, refreshKey = 0 } = {},
) {
  const [estado, setEstado] = useState(null);
  const [horariosListos, setHorariosListos] = useState(false);

  useEffect(() => {
    const id = clinica?.id;
    if (!id) {
      setEstado(null);
      setHorariosListos(false);
      return undefined;
    }
    let cancelled = false;
    cargarHorariosSetupClinica(id).then((horarios) => {
      if (cancelled) return;
      setEstado((prev) => ({
        horarios,
        serviciosActivos: prev?.serviciosActivos ?? null,
        veterinarios: prev?.veterinarios ?? null,
      }));
      setHorariosListos(true);
    });
    cargarEstadoSetupClinica(id).then((next) => {
      if (!cancelled) {
        setEstado(next);
        setHorariosListos(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    clinica?.id,
    refreshKey,
    clinica?.nombre,
    clinica?.telefono,
    clinica?.direccion,
    clinica?.ciudad,
    clinica?.sin_local_comercial,
    clinica?.zonas_cobertura,
  ]);

  return useMemo(() => {
    const operativoListo =
      estado?.serviciosActivos != null && estado?.veterinarios != null;
    const setupListo = horariosListos && operativoListo;
    const counts = estado || SIN_DATOS;
    const paraTabs = {
      horarios: horariosListos ? counts.horarios : SIN_MARCAR_OPERATIVO.horarios,
      serviciosActivos: operativoListo
        ? counts.serviciosActivos
        : SIN_MARCAR_OPERATIVO.serviciosActivos,
      veterinarios: operativoListo ? counts.veterinarios : SIN_MARCAR_OPERATIVO.veterinarios,
    };
    const tabsIncompletas = tabsIncompletasClinica(clinica, paraTabs, {
      legalPendiente,
      needsAuthUpgrade,
    });
    const tareas = setupListo
      ? tareasSetupClinica(counts, { legalPendiente, needsAuthUpgrade })
      : [];
    return {
      loading: Boolean(clinica?.id) && !setupListo,
      counts,
      tabsIncompletas,
      tareas,
      incompleto: tabsIncompletas.size > 0 || tareas.some((t) => !t.hecha),
    };
  }, [clinica, estado, horariosListos, legalPendiente, needsAuthUpgrade]);
}
