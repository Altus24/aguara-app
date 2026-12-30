/**
 * Saldo pendiente de un cliente de clínica.
 * Los cargos los genera la base al finalizar un turno (95_clinica_cargos.sql).
 */

import { supabase } from "@/lib/chapitas/supabaseClient";

function errorSaldo(error) {
  if (/clinica_cargos|clinica_saldo_config|schema cache|does not exist/i.test(error?.message || "")) {
    return new Error(
      "Para calcular el saldo, ejecutá supabase/chapitas/95_clinica_cargos.sql en Supabase.",
    );
  }
  return new Error(error?.message || "No se pudo calcular el saldo.");
}

export async function obtenerCargosCliente(clinicaId, clienteId) {
  // Los servicios van sin cache: un precio viejo podría pisar uno ya cargado.
  const [config, cargos, servicios] = await Promise.all([
    supabase.from("clinica_saldo_config").select("activado_en").maybeSingle(),
    supabase
      .from("clinica_cargos")
      .select(
        "id, cita_id, servicio_id, concepto, monto, fecha, clinica_pacientes(nombre), clinica_servicios(id, nombre, precio)",
      )
      .eq("clinica_id", clinicaId)
      .eq("cliente_id", clienteId)
      .order("fecha", { ascending: false }),
    supabase
      .from("clinica_servicios")
      .select("id, nombre, precio, activo")
      .eq("clinica_id", clinicaId)
      .order("nombre"),
  ]);
  const error = config.error || cargos.error || servicios.error;
  if (error) throw errorSaldo(error);
  if (!config.data?.activado_en) throw errorSaldo({ message: "clinica_saldo_config" });

  return {
    activadoEn: config.data.activado_en,
    cargos: cargos.data || [],
    servicios: (servicios.data || []).filter((s) => s.activo !== false),
  };
}

/** Saldo = cargos con precio - pagos registrados desde la activación. */
export function calcularSaldo({ cargos, activadoEn }, pagos) {
  const centavos = (n) => Math.round(Number(n || 0) * 100);
  const desde = new Date(activadoEn).getTime();
  const cargado = cargos.reduce((acc, c) => acc + centavos(c.monto), 0);
  const pagado = (pagos || [])
    .filter((p) => new Date(p.creado_en).getTime() >= desde)
    .filter((p) => String(p.estado || "saldado") !== "pendiente")
    .reduce((acc, p) => acc + centavos(p.monto), 0);

  return {
    saldo: (cargado - pagado) / 100,
    sinPrecio: cargos.filter((c) => c.monto == null),
  };
}

/** El trigger recalcula el cargo con el precio del servicio elegido. */
export async function asignarServicioATurno(citaId, servicioId) {
  const { error } = await supabase
    .from("clinica_citas")
    .update({ servicio_id: servicioId, actualizado_en: new Date().toISOString() })
    .eq("id", citaId)
    .select("id")
    .single();
  if (error) throw new Error(error.message || "No se pudo agregar el servicio al turno.");
}
