import { supabase } from "@/lib/chapitas/supabaseClient";
import { TERMS_VERSION } from "@/lib/legal";

export const MENSAJE_FALTA_ESQUEMA_ACEPTACION =
  "Falta el registro de aceptación legal. Ejecutá supabase/chapitas/96_aceptacion_legal.sql en Supabase.";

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
