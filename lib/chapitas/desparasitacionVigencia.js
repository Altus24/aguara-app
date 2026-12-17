import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  DESPARASITACION_VIGENCIA_DIAS,
  vigenciaDesparasitacionDias,
} from "@/lib/chapitas/desparasitaciones";

function esColumnaVigenciaAusente(error) {
  const msg = `${error?.message || ""} ${error?.code || ""}`;
  return (
    /desparasitacion_vigencia_dias/i.test(msg) &&
    /schema cache|does not exist|Could not find|column/i.test(msg)
  );
}

function normalizarDias(value) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const round = Math.round(n);
  if (round < 1 || round > 730) {
    throw new Error("La vigencia debe ser entre 1 y 730 días.");
  }
  return round;
}

/**
 * Lee la vigencia configurada (paciente y/o mascota). No falla si falta la migración 89.
 * @returns {Promise<number>} días efectivos (default 90)
 */
export async function leerVigenciaDesparasitacion({
  pacienteId = null,
  mascotaId = null,
} = {}) {
  let pacienteDias = null;
  let mascotaDias = null;

  if (pacienteId) {
    const { data, error } = await supabase
      .from("clinica_pacientes")
      .select("desparasitacion_vigencia_dias")
      .eq("id", pacienteId)
      .maybeSingle();
    if (error) {
      if (!esColumnaVigenciaAusente(error)) {
        throw new Error(error.message);
      }
    } else {
      pacienteDias = data?.desparasitacion_vigencia_dias ?? null;
    }
  }

  if (mascotaId) {
    const { data, error } = await supabase
      .from("mascotas")
      .select("desparasitacion_vigencia_dias")
      .eq("id", mascotaId)
      .maybeSingle();
    if (error) {
      if (!esColumnaVigenciaAusente(error)) {
        throw new Error(error.message);
      }
    } else {
      mascotaDias = data?.desparasitacion_vigencia_dias ?? null;
    }
  }

  return vigenciaDesparasitacionDias({
    mascota: { desparasitacion_vigencia_dias: mascotaDias },
    paciente: { desparasitacion_vigencia_dias: pacienteDias },
  });
}

/**
 * Guarda vigencia por mascota/paciente. Si hay ambos, actualiza los dos.
 * @returns {Promise<number>} días guardados (o default si null)
 */
export async function guardarVigenciaDesparasitacion({
  pacienteId = null,
  mascotaId = null,
  dias,
} = {}) {
  const valor = normalizarDias(dias);
  if (!pacienteId && !mascotaId) {
    throw new Error("Falta la mascota o el paciente.");
  }

  let faltabaColumna = false;

  if (pacienteId) {
    const { error } = await supabase
      .from("clinica_pacientes")
      .update({ desparasitacion_vigencia_dias: valor })
      .eq("id", pacienteId);
    if (error) {
      if (esColumnaVigenciaAusente(error)) faltabaColumna = true;
      else throw new Error(error.message);
    }
  }

  if (mascotaId) {
    const { error } = await supabase
      .from("mascotas")
      .update({ desparasitacion_vigencia_dias: valor })
      .eq("id", mascotaId);
    if (error) {
      if (esColumnaVigenciaAusente(error)) faltabaColumna = true;
      else throw new Error(error.message);
    }
  }

  if (faltabaColumna) {
    throw new Error(
      "Falta el esquema de vigencia. Ejecutá supabase/chapitas/89_desparasitacion_vigencia_dias.sql.",
    );
  }

  return valor ?? DESPARASITACION_VIGENCIA_DIAS;
}
