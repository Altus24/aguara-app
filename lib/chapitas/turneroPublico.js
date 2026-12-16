import { obtenerClinica } from "@/lib/chapitas/clinicas";

/**
 * Path público del turnero de una clínica.
 * @param {string} clinicaId
 */
export function pathTurneroClinica(clinicaId) {
  const id = String(clinicaId || "").trim();
  if (!id) return "/turnos";
  return `/turnos/${encodeURIComponent(id)}`;
}

/**
 * Deep link al portal tutor para sacar turno (post-login).
 * @param {{
 *   clinicaId?: string|null,
 *   servicioId?: string|null,
 *   fecha?: string|null,
 *   hora?: string|null,
 *   mascotaId?: string|null,
 * }} [opts]
 */
export function pathSacarTurnoTutor(opts = {}) {
  const qs = new URLSearchParams();
  qs.set("tab", "agenda");
  qs.set("sacar", "1");
  if (opts.clinicaId) qs.set("clinica", String(opts.clinicaId));
  if (opts.servicioId) qs.set("servicio", String(opts.servicioId));
  if (opts.fecha) qs.set("fecha", String(opts.fecha).slice(0, 10));
  if (opts.hora) qs.set("hora", String(opts.hora).slice(0, 5));
  if (opts.mascotaId) qs.set("mascota", String(opts.mascotaId));
  return `/tutor?${qs.toString()}`;
}

/**
 * Login tutor preservando el destino del turnero.
 * @param {string} fromPath
 */
export function pathLoginTutorFrom(fromPath) {
  const from = String(fromPath || "").trim() || "/tutor";
  const qs = new URLSearchParams();
  qs.set("rol", "tutor");
  qs.set("from", from);
  return `/login?${qs.toString()}`;
}

/**
 * Registro tutor preservando el destino del turnero.
 * @param {string} fromPath
 */
export function pathRegistroTutorFrom(fromPath) {
  const from = String(fromPath || "").trim() || "/tutor";
  const qs = new URLSearchParams();
  qs.set("rol", "tutor");
  qs.set("from", from);
  return `/registro?${qs.toString()}`;
}

/**
 * Clínica visible en turnero público (aprobada + turnos online).
 * @param {string} clinicaId
 */
export async function obtenerClinicaTurneroPublico(clinicaId) {
  const id = String(clinicaId || "").trim();
  if (!id) return null;
  const clinica = await obtenerClinica(id);
  if (!clinica) return null;
  const estado = String(clinica.estado_registro || "aprobada").toLowerCase();
  if (estado && estado !== "aprobada") return null;
  if (clinica.permite_citas_tutor === false) return null;
  return clinica;
}
