/** Utilidades de cercanía para búsqueda de clínicas (tutor). */

/**
 * Extrae lat/lng de un link de Maps si es posible.
 * @param {string|null|undefined} mapsUrl
 * @returns {{ lat: number, lon: number }|null}
 */
export function coordsDesdeMapsUrl(mapsUrl) {
  const raw = String(mapsUrl || "").trim();
  if (!raw) return null;

  const patterns = [
    /[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&]ll=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ];

  for (const re of patterns) {
    const m = re.exec(raw);
    if (!m) continue;
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon };
    }
  }
  return null;
}

/**
 * Distancia en km (Haversine).
 * @param {{ lat: number, lon: number }} a
 * @param {{ lat: number, lon: number }} b
 */
export function distanciaKm(a, b) {
  if (!a || !b) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * @param {number|null|undefined} km
 * @returns {string}
 */
export function formatDistanciaKm(km) {
  if (km == null || !Number.isFinite(km)) return "";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

function norm(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Puntaje textual de cercanía (sin GPS): mayor = más cerca.
 * @param {object} clinica
 * @param {{ localidad?: string|null, provincia?: string|null, ciudad?: string|null }} origen
 */
export function scoreCercaniaTexto(clinica, origen) {
  if (!origen) return 0;
  const cCiudad = norm(clinica.ciudad);
  const cProv = norm(clinica.provincia);
  const oLoc = norm(origen.localidad || origen.ciudad);
  const oProv = norm(origen.provincia);
  let score = 0;
  if (oLoc && cCiudad && (cCiudad === oLoc || cCiudad.includes(oLoc) || oLoc.includes(cCiudad))) {
    score += 100;
  }
  if (oProv && cProv && cProv === oProv) score += 40;
  if (oProv && cCiudad && cCiudad.includes(oProv)) score += 10;
  return score;
}
