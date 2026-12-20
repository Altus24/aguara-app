const STORAGE_KEY = "aguara_clinic_session_v1";

export function normalizeClinicEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

export function readClinicSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.id || !parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeClinicSession(clinica) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        id: clinica.id,
        email: clinica.email,
        nombre: clinica.nombre,
        telefono: clinica.telefono ?? null,
        direccion: clinica.direccion ?? "",
        sin_local_comercial: Boolean(clinica.sin_local_comercial),
        zonas_cobertura: Array.isArray(clinica.zonas_cobertura) ? clinica.zonas_cobertura : [],
        ciudad: clinica.ciudad ?? "",
        provincia: clinica.provincia ?? "",
        descripcion: clinica.descripcion ?? null,
        maps_url: clinica.maps_url ?? null,
        permite_citas_tutor: clinica.permite_citas_tutor !== false,
        logo_url: clinica.logo_url ?? null,
        receta_config: clinica.receta_config ?? {},
        estado_registro: clinica.estado_registro || "aprobada",
        solicitado_en: clinica.solicitado_en ?? null,
        aprobado_en: clinica.aprobado_en ?? null,
        director_tecnico_id: clinica.director_tecnico_id ?? null,
        acceso_hasta: clinica.acceso_hasta ?? null,
        auth_user_id: clinica.auth_user_id ?? null,
        legacyAuth: Boolean(clinica.legacyAuth),
      }),
    );
  } catch {
    /* private mode / quota */
  }
}

export function clearClinicSession() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode / quota */
  }
}
