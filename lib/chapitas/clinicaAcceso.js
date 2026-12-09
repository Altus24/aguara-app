import {
  CLINICA_ESTADO_APROBADA,
  clinicaEstaAprobada,
  clinicaEstaPendiente,
  clinicaEstaRechazada,
} from "@/lib/chapitas/clinicaRegistro";

/** Días de prueba al aprobar el alta. */
export const DIAS_PRUEBA_AL_APROBAR = 30;

/** Período por defecto al registrar un pago. */
export const DIAS_PERIODO_PAGO_DEFAULT = 30;

/**
 * @typedef {'bloqueado' | 'config' | 'completo' | 'lectura'} ClinicaAccesoModo
 */

/**
 * @param {string|Date|null|undefined} value
 * @returns {Date|null}
 */
export function parseAccesoHasta(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
}

/**
 * @param {Date|null|undefined} hasta
 * @param {number} [nowMs]
 */
export function accesoCompletoVigente(hasta, nowMs = Date.now()) {
  // NULL = ilimitado (legado / grant admin).
  if (!hasta) return true;
  return hasta.getTime() > nowMs;
}

/**
 * Resuelve permisos de panel para una clínica.
 * Tutor portal no usa esto.
 *
 * - pendiente → solo configuración (editable)
 * - aprobada + vigente → completo
 * - aprobada + vencido → solo lectura (ver datos, sin crear/gestionar)
 * - rechazada → bloqueado
 *
 * @param {object|null|undefined} clinica
 */
export function resolveClinicaAcceso(clinica) {
  if (!clinica?.id) {
    return {
      modo: /** @type {ClinicaAccesoModo} */ ("bloqueado"),
      canWrite: false,
      canConfig: false,
      canViewOps: false,
      accesoHasta: null,
      vigente: false,
      diasRestantes: null,
    };
  }

  if (clinicaEstaRechazada(clinica)) {
    return {
      modo: /** @type {ClinicaAccesoModo} */ ("bloqueado"),
      canWrite: false,
      canConfig: false,
      canViewOps: false,
      accesoHasta: null,
      vigente: false,
      diasRestantes: null,
    };
  }

  if (clinicaEstaPendiente(clinica)) {
    return {
      modo: /** @type {ClinicaAccesoModo} */ ("config"),
      canWrite: false,
      canConfig: true,
      canViewOps: false,
      accesoHasta: parseAccesoHasta(clinica.acceso_hasta),
      vigente: false,
      diasRestantes: null,
    };
  }

  if (!clinicaEstaAprobada(clinica)) {
    return {
      modo: /** @type {ClinicaAccesoModo} */ ("bloqueado"),
      canWrite: false,
      canConfig: false,
      canViewOps: false,
      accesoHasta: parseAccesoHasta(clinica.acceso_hasta),
      vigente: false,
      diasRestantes: null,
    };
  }

  const accesoHasta = parseAccesoHasta(clinica.acceso_hasta);
  const vigente = accesoCompletoVigente(accesoHasta);
  let diasRestantes = null;
  if (accesoHasta) {
    diasRestantes = Math.max(
      0,
      Math.ceil((accesoHasta.getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
    );
  }

  if (vigente) {
    return {
      modo: /** @type {ClinicaAccesoModo} */ ("completo"),
      canWrite: true,
      canConfig: true,
      canViewOps: true,
      accesoHasta,
      vigente: true,
      diasRestantes: accesoHasta ? diasRestantes : null,
    };
  }

  return {
    modo: /** @type {ClinicaAccesoModo} */ ("lectura"),
    canWrite: false,
    canConfig: false,
    canViewOps: true,
    accesoHasta,
    vigente: false,
    diasRestantes: 0,
  };
}

/**
 * @param {number} [dias]
 * @param {Date} [from]
 */
export function fechaAccesoDesdeDias(dias = DIAS_PRUEBA_AL_APROBAR, from = new Date()) {
  const d = new Date(from.getTime());
  d.setDate(d.getDate() + Number(dias) || DIAS_PRUEBA_AL_APROBAR);
  return d;
}

/**
 * Extiende acceso_hasta desde el máximo entre ahora y la fecha actual.
 * @param {string|Date|null|undefined} accesoHastaActual
 * @param {number} dias
 */
export function extenderAccesoHasta(accesoHastaActual, dias = DIAS_PERIODO_PAGO_DEFAULT) {
  const now = new Date();
  const actual = parseAccesoHasta(accesoHastaActual);
  const base = actual && actual.getTime() > now.getTime() ? actual : now;
  return fechaAccesoDesdeDias(dias, base);
}

export function etiquetaModoAcceso(modo) {
  switch (modo) {
    case "completo":
      return "Acceso completo";
    case "lectura":
      return "Solo lectura";
    case "config":
      return "Solo configuración";
    case "bloqueado":
      return "Bloqueado";
    default:
      return String(modo || "");
  }
}

export { CLINICA_ESTADO_APROBADA };
