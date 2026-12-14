/** Quita tags internos de dedupe del mensaje visible al tutor. */
export function mensajeNotificacionVisible(mensaje) {
  return String(mensaje || "")
    .replace(/\s*\[(?:tutor|clinica)_(?:recordatorio|vacuna|desparasitacion):[^\]]+\]/gi, "")
    .replace(/\s*venc-(?:tutor|clinica)_(?:recordatorio|vacuna|desparasitacion):[^\s]+/gi, "")
    .trim();
}
