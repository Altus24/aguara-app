import { fechaHoyISO } from "@/lib/chapitas/recordatoriosVentana";

/**
 * Soft-delete: marca inactivos los recordatorios/tratamientos del tutor
 * cuya fecha de fin ya pasó (no toca “de por vida” ni sin fecha).
 *
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {{ tutorId?: string|null }} [opts]
 * @returns {Promise<{ recordatorios: number, tratamientos: number }>}
 */
export async function desactivarRecordatoriosVencidos(supabase, { tutorId = null } = {}) {
  if (!supabase) return { recordatorios: 0, tratamientos: 0 };
  const hoy = fechaHoyISO();

  const recordatorios = await desactivarTabla(supabase, {
    table: "tutor_recordatorios",
    fechaCol: "fecha_proxima",
    hoy,
    tutorId,
  });

  const tratamientos = await desactivarTabla(supabase, {
    table: "tutor_tratamientos",
    fechaCol: "fecha_fin",
    hoy,
    tutorId,
  });

  return { recordatorios, tratamientos };
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase
 * @param {{ table: string, fechaCol: string, hoy: string, tutorId?: string|null }} opts
 */
async function desactivarTabla(supabase, { table, fechaCol, hoy, tutorId }) {
  let query = supabase
    .from(table)
    .update({ activo: false })
    .eq("activo", true)
    .or("de_por_vida.eq.false,de_por_vida.is.null")
    .not(fechaCol, "is", null)
    .lt(fechaCol, hoy);

  if (tutorId) query = query.eq("tutor_id", tutorId);

  const { data, error } = await query.select("id");
  if (error) {
    if (
      /schema cache|does not exist|de_por_vida|tutor_recordatorios|tutor_tratamientos/i.test(
        error.message || "",
      )
    ) {
      return 0;
    }
    console.error(`[desactivarRecordatoriosVencidos] ${table}:`, error.message);
    return 0;
  }
  return Array.isArray(data) ? data.length : 0;
}
