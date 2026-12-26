import { normalizeNotifCanales } from "@/lib/chapitas/notifCanales";

export function emptyClinicaNotifForm(clinica = {}) {
  return {
    notif_push_mobile: Boolean(clinica.notif_push_mobile),
    notif_canales: normalizeNotifCanales(clinica.notif_canales),
  };
}

/**
 * Activa Web Push real para la clínica (permiso + suscripción VAPID).
 * @param {string} [clinicaId]
 */
export async function pedirPermisoNotificacionesClinica(clinicaId) {
  const { enablePushNotifications } = await import("@/lib/chapitas/pushClient");
  if (!clinicaId) {
    throw new Error("Falta la clínica para suscribir las notificaciones push.");
  }
  await enablePushNotifications({ audience: "clinica", audienceId: clinicaId });
  return "granted";
}
