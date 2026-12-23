import { clearClinicSession } from "@/lib/chapitas/clinicSession";
import { clearTutorSession } from "@/lib/chapitas/tutorSession";

/*
 * El enlace de "restablecer contraseña" abre una sesión completa de Supabase.
 * Esa sesión solo sirve para elegir la contraseña nueva: no cuenta como ingreso.
 */

const RECOVERY_KEY = "aguara_recovery_pending";

export function enPaginaRestablecer() {
  return typeof window !== "undefined" && window.location.pathname === "/restablecer";
}

export function recuperacionPendiente() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(RECOVERY_KEY) === "1";
  } catch {
    return false;
  }
}

function marcarRecuperacion(pendiente) {
  try {
    if (pendiente) window.localStorage.setItem(RECOVERY_KEY, "1");
    else window.localStorage.removeItem(RECOVERY_KEY);
  } catch {
    /* private mode / quota */
  }
}

/** Cierra la sesión de recuperación y las sesiones de panel cacheadas. */
export async function cerrarRecuperacion(supabase) {
  clearTutorSession();
  clearClinicSession();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (!error) marcarRecuperacion(false);
}

/**
 * @param llegoConCodigo la pestaña se abrió desde un enlace con ?code=
 */
export function vigilarRecuperacion(supabase, { llegoConCodigo }) {
  // Quedó a medias (cerró la pestaña o salió sin guardar): se descarta.
  if (recuperacionPendiente() && !enPaginaRestablecer()) {
    cerrarRecuperacion(supabase).catch(() => {});
  }

  supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
      marcarRecuperacion(false);
      return;
    }
    if (event !== "PASSWORD_RECOVERY") return;
    marcarRecuperacion(true);
    // Si Supabase ignoró el redirectTo y cayó en otra página, ir al formulario.
    // El evento también llega a otras pestañas: esas no se mueven.
    if (llegoConCodigo && !enPaginaRestablecer()) {
      window.location.replace("/restablecer");
    }
  });
}
