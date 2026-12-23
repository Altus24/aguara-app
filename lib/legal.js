/**
 * Versión vigente de Términos y Política de Privacidad (`/terminos`).
 * Si cambia el texto de forma relevante, subir la versión: queda guardada en cada aceptación.
 */
export const TERMS_VERSION = "v1.0";

/**
 * Plazo para que un tutor sin aceptación (p. ej. alta de clínica) complete su registro
 * antes de que se le bloquee el portal. Se cuenta desde su alta, o desde
 * `PLAZO_REGISTRO_DESDE` para las fichas anteriores. Si se sube `TERMS_VERSION`,
 * mover también esa fecha: si no, quienes aceptaron la versión vieja quedan bloqueados ya.
 */
export const DIAS_PLAZO_REGISTRO = 5;
export const PLAZO_REGISTRO_DESDE = "2026-12-23T00:00:00-03:00";

export const TERMS_PATH = "/terminos";
export const PRIVACY_PATH = "/terminos#privacidad";

export const MENSAJE_ACEPTACION_REQUERIDA =
  "Para crear la cuenta tenés que aceptar los Términos y la Política de Privacidad.";
