import { supabase } from "@/lib/chapitas/supabaseClient";
import { DIAS_PLAZO_REGISTRO, PLAZO_REGISTRO_DESDE, TERMS_VERSION } from "@/lib/legal";

const DIA_MS = 24 * 60 * 60 * 1000;

export const MENSAJE_FALTA_ESQUEMA_ACEPTACION =
  "Falta el registro de aceptación legal. Ejecutá supabase/chapitas/96_aceptacion_legal.sql en Supabase.";

/**
 * ¿Al tutor le falta aceptar la versión vigente? (p. ej. ficha creada por una clínica).
 * Con el plazo vencido, `bloqueado` cierra el portal hasta que complete el registro.
 * `null` si no se pudo saber (error o sin la migración 96): en ese caso no se avisa nada.
 */
export async function obtenerAceptacionLegal(tutorId) {
  if (!tutorId) return null;
  const { data, error } = await supabase
    .from("tutores")
    .select("terms_version, creado_en")
    .eq("id", tutorId)
    .maybeSingle();
  if (error || !data) return null;

  const pendiente = data.terms_version !== TERMS_VERSION;
  const desde = Math.max(Date.parse(data.creado_en) || 0, Date.parse(PLAZO_REGISTRO_DESDE));
  const restante = desde + DIAS_PLAZO_REGISTRO * DIA_MS - Date.now();
  return {
    pendiente,
    bloqueado: pendiente && restante <= 0,
    diasRestantes: Math.max(0, Math.ceil(restante / DIA_MS)),
  };
}

/**
 * Guarda en la ficha del tutor la versión aceptada. La fecha y hora las pone la base
 * (trigger), y si ya había aceptado esta versión se conserva la original.
 */
export async function registrarAceptacionLegal(tutorId) {
  if (!tutorId) throw new Error("Falta el tutor.");
  const { error } = await supabase
    .from("tutores")
    .update({ terms_version: TERMS_VERSION })
    .eq("id", tutorId)
    .select("id")
    .single();

  if (error) {
    if (/terms_version|accepted_at/i.test(error.message || "")) {
      throw new Error(MENSAJE_FALTA_ESQUEMA_ACEPTACION);
    }
    throw new Error("No se pudo registrar la aceptación de los términos. Intentá de nuevo.");
  }
}
