import {
  DIAS_PERIODO_PAGO_DEFAULT,
  DIAS_PRUEBA_AL_APROBAR,
  extenderAccesoHasta,
  fechaAccesoDesdeDias,
  resolveClinicaAcceso,
} from "@/lib/chapitas/clinicaAcceso";
import { actualizarClinica, obtenerClinica } from "@/lib/chapitas/clinicas";
import { supabase } from "@/lib/chapitas/supabaseClient";

const PAGO_SELECT =
  "id, clinica_id, monto, moneda, periodo_dias, pagado_en, acceso_desde, acceso_hasta, nota, creado_en";

function missingPagosTable(error) {
  if (!error) return null;
  if (/clinica_suscripcion_pagos|schema cache|does not exist/i.test(error.message || "")) {
    return new Error(
      "Falta la tabla de suscripción. Ejecutá supabase/chapitas/72_clinica_acceso_pagos.sql en Supabase.",
    );
  }
  return null;
}

/**
 * @param {string} clinicaId
 */
export async function listarPagosClinica(clinicaId) {
  if (!clinicaId) return [];
  const { data, error } = await supabase
    .from("clinica_suscripcion_pagos")
    .select(PAGO_SELECT)
    .eq("clinica_id", clinicaId)
    .order("pagado_en", { ascending: false });
  if (error) {
    throw missingPagosTable(error) || new Error(error.message || "No se pudieron listar los pagos.");
  }
  return data || [];
}

/**
 * Lista pagos recientes (admin) con nombre de clínica.
 * @param {{ limit?: number }} [opts]
 */
export async function listarPagosClinicasAdmin({ limit = 100 } = {}) {
  const { data, error } = await supabase
    .from("clinica_suscripcion_pagos")
    .select(
      `${PAGO_SELECT}, clinicas ( id, nombre, email, acceso_hasta, estado_registro )`,
    )
    .order("pagado_en", { ascending: false })
    .limit(Math.min(500, Math.max(1, limit)));
  if (error) {
    throw missingPagosTable(error) || new Error(error.message || "No se pudieron listar los pagos.");
  }
  return (data || []).map((row) => ({
    ...row,
    clinica: row.clinicas || null,
    clinicas: undefined,
  }));
}

/**
 * Registra un pago y extiende el acceso completo de la clínica.
 * @param {string} clinicaId
 * @param {{
 *   monto?: number|string|null,
 *   moneda?: string,
 *   periodo_dias?: number,
 *   pagado_en?: string|Date,
 *   nota?: string,
 * }} [payload]
 */
export async function registrarPagoClinica(clinicaId, payload = {}) {
  const clinica = await obtenerClinica(clinicaId);
  if (!clinica) throw new Error("No se encontró la clínica.");

  const periodo = Math.max(
    1,
    Number(payload.periodo_dias) || DIAS_PERIODO_PAGO_DEFAULT,
  );
  const pagadoEn = payload.pagado_en
    ? new Date(payload.pagado_en)
    : new Date();
  if (!Number.isFinite(pagadoEn.getTime())) {
    throw new Error("Fecha de pago inválida.");
  }

  const accesoDesde = new Date(
    Math.max(pagadoEn.getTime(), Date.now()),
  );
  const accesoHasta = extenderAccesoHasta(clinica.acceso_hasta, periodo);

  const montoRaw = payload.monto;
  const monto =
    montoRaw === "" || montoRaw == null
      ? null
      : Number(String(montoRaw).replace(",", "."));
  if (monto != null && !Number.isFinite(monto)) {
    throw new Error("Monto inválido.");
  }

  const row = {
    clinica_id: clinicaId,
    monto,
    moneda: String(payload.moneda || "ARS").trim() || "ARS",
    periodo_dias: periodo,
    pagado_en: pagadoEn.toISOString(),
    acceso_desde: accesoDesde.toISOString(),
    acceso_hasta: accesoHasta.toISOString(),
    nota: String(payload.nota || "").trim() || null,
  };

  const { data, error } = await supabase
    .from("clinica_suscripcion_pagos")
    .insert(row)
    .select(PAGO_SELECT)
    .single();
  if (error) {
    throw missingPagosTable(error) || new Error(error.message || "No se pudo registrar el pago.");
  }

  const updated = await actualizarClinica(clinicaId, {
    acceso_hasta: accesoHasta.toISOString(),
  });

  return { pago: data, clinica: updated };
}

/**
 * Ajusta el fin de acceso sin registrar pago (permiso manual).
 * @param {string} clinicaId
 * @param {{ acceso_hasta?: string|Date|null, ilimitado?: boolean, dias?: number }} payload
 */
export async function actualizarAccesoClinica(clinicaId, payload = {}) {
  const clinica = await obtenerClinica(clinicaId);
  if (!clinica) throw new Error("No se encontró la clínica.");

  let accesoHasta = null;
  if (payload.ilimitado) {
    accesoHasta = null;
  } else if (payload.dias != null) {
    accesoHasta = extenderAccesoHasta(
      clinica.acceso_hasta,
      Number(payload.dias) || DIAS_PERIODO_PAGO_DEFAULT,
    ).toISOString();
  } else if (payload.acceso_hasta === null || payload.acceso_hasta === "") {
    accesoHasta = null;
  } else if (payload.acceso_hasta != null) {
    const d = new Date(payload.acceso_hasta);
    if (!Number.isFinite(d.getTime())) throw new Error("Fecha de acceso inválida.");
    accesoHasta = d.toISOString();
  } else {
    throw new Error("Indicá una fecha, días o acceso ilimitado.");
  }

  return actualizarClinica(clinicaId, { acceso_hasta: accesoHasta });
}

/**
 * Resumen de acceso + pagos para la pestaña de configuración.
 * @param {object} clinica
 */
export async function resumenAccesoClinica(clinica) {
  const acceso = resolveClinicaAcceso(clinica);
  let pagos = [];
  try {
    pagos = await listarPagosClinica(clinica.id);
  } catch {
    pagos = [];
  }
  return { acceso, pagos };
}

export { DIAS_PERIODO_PAGO_DEFAULT, DIAS_PRUEBA_AL_APROBAR, fechaAccesoDesdeDias };
