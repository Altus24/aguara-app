/**
 * Catálogo de provincias y ciudades/localidades para formularios.
 * Por ahora solo Mendoza; se puede ampliar sin cambiar la UI.
 */

export const PROVINCIAS_ACTIVAS = ["Mendoza"];

/** Departamentos / ciudades principales por provincia. */
export const CIUDADES_POR_PROVINCIA = {
  Mendoza: [
    "Capital",
    "General Alvear",
    "Godoy Cruz",
    "Guaymallén",
    "Junín",
    "La Paz",
    "Las Heras",
    "Lavalle",
    "Luján de Cuyo",
    "Maipú",
    "Malargüe",
    "Rivadavia",
    "San Carlos",
    "San Martín",
    "San Rafael",
    "Santa Rosa",
    "Tunuyán",
    "Tupungato",
  ],
};

export function provinciasDisponibles() {
  return [...PROVINCIAS_ACTIVAS];
}

export function ciudadesDeProvincia(provincia) {
  const key = String(provincia || "").trim();
  return CIUDADES_POR_PROVINCIA[key] ? [...CIUDADES_POR_PROVINCIA[key]] : [];
}

export function provinciaPorDefecto() {
  return PROVINCIAS_ACTIVAS[0] || "Mendoza";
}

/** Normaliza lista de departamentos de cobertura. */
export function normalizeZonasCobertura(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,;|]/)
      : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const value = String(item || "").trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

/** Texto de ubicación / cobertura para mostrar en listados. */
export function etiquetaUbicacionClinica(clinica) {
  if (!clinica) return "";
  if (clinica.sin_local_comercial) {
    const zonas = normalizeZonasCobertura(clinica.zonas_cobertura);
    if (zonas.length) return zonas.join(", ");
  }
  return String(clinica.ciudad || "").trim();
}

/**
 * Localidad única para desplegables.
 * Si `ciudad` guarda varias zonas de cobertura, no se listan.
 */
export function localidadClinicaParaLista(ciudad) {
  const partes = String(ciudad || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return partes.length === 1 ? partes[0] : "";
}

/** Nombre · localidad, para opciones de clínica de cabecera. */
export function etiquetaClinicaNombreLocalidad(clinica) {
  const nombre = String(clinica?.nombre || "").trim();
  const localidad = localidadClinicaParaLista(clinica?.ciudad);
  return localidad ? `${nombre} · ${localidad}` : nombre;
}
