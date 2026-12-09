import { CIUDADES_POR_PROVINCIA, PROVINCIAS_ACTIVAS } from "@/lib/chapitas/ubicacionesAr";

/** Utilidades de cercanía / Maps para clínicas y tutores. */

/**
 * @param {number} lat
 * @param {number} lon
 * @returns {string}
 */
export function mapsUrlDesdeCoords(lat, lon) {
  const nLat = Number(lat);
  const nLon = Number(lon);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return "";
  return `https://maps.google.com/?q=${nLat},${nLon}`;
}

function normText(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Intenta mapear un nombre de localidad al catálogo de departamentos.
 * @param {string|null|undefined} nombre
 * @param {string|null|undefined} provincia
 */
export function matchCiudadCatalogo(nombre, provincia) {
  const raw = String(nombre || "").trim();
  if (!raw) return "";
  const prov =
    String(provincia || "").trim() ||
    PROVINCIAS_ACTIVAS.find((p) =>
      Object.keys(CIUDADES_POR_PROVINCIA).some((k) => normText(k) === normText(p)),
    ) ||
    "Mendoza";
  const list = CIUDADES_POR_PROVINCIA[prov] || CIUDADES_POR_PROVINCIA.Mendoza || [];
  const n = normText(raw);
  const exact = list.find((c) => normText(c) === n);
  if (exact) return exact;
  const partial = list.find(
    (c) => n.includes(normText(c)) || normText(c).includes(n),
  );
  return partial || "";
}

/**
 * Extrae altura / número de una dirección escrita por el usuario.
 * Soporta "San Martín 123", "San Martín 1234", "Av. España 250 bis".
 * @param {string|null|undefined} text
 * @returns {string}
 */
export function extractAlturaDireccion(text) {
  const raw = String(text || "").trim();
  if (!raw) return "";
  // Número al final del tramo de calle (antes de la primera coma de localidad).
  const head = raw.split(",")[0].trim();
  const m =
    head.match(/(?:^|\s)(\d{1,6}[A-Za-z]?(?:\s*(?:bis|BIS))?)\s*$/) ||
    head.match(/\b(\d{1,6}[A-Za-z]?)\b(?!.*\b\d{1,6}[A-Za-z]?\b)/);
  return m ? String(m[1]).trim() : "";
}

/**
 * Si Nominatim no trajo house_number, conserva la altura que escribió el usuario.
 * @param {string} direccionNominatim
 * @param {string|null|undefined} queryUsuario
 */
export function mergeDireccionConAltura(direccionNominatim, queryUsuario) {
  const base = String(direccionNominatim || "").trim();
  const alturaQuery = extractAlturaDireccion(queryUsuario);
  if (!alturaQuery) return base || String(queryUsuario || "").trim();

  // Ya tiene número.
  if (/\d/.test(base)) {
    // Si el de Nominatim difiere y el usuario escribió uno, preferimos el del usuario
    // solo cuando el de Nominatim no parece altura de calle (raro). Conservamos base.
    return base;
  }

  if (!base) {
    // Sin calle de Nominatim: dejar lo que escribió el usuario.
    return String(queryUsuario || "").trim().split(",")[0].trim();
  }

  return `${base} ${alturaQuery}`.trim();
}

/**
 * Normaliza un hit de Nominatim a campos de formulario.
 * @param {object} hit
 * @param {{ query?: string }} [opts]
 */
export function nominatimHitToAddress(hit, { query } = {}) {
  if (!hit) return null;
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const a = hit.address || {};
  const road = [a.road, a.pedestrian, a.footway, a.path, a.residential]
    .map((s) => String(s || "").trim())
    .find(Boolean);
  let house = String(a.house_number || "").trim();
  if (!house) house = extractAlturaDireccion(query);

  // Primer segmento del display_name suele ser "Calle 123"
  const displayHead = String(hit.display_name || "")
    .split(",")[0]
    ?.trim();
  if (!house && displayHead) house = extractAlturaDireccion(displayHead);

  let direccion = [road, house].filter(Boolean).join(" ").trim();
  if (!direccion) direccion = displayHead || "";
  direccion = mergeDireccionConAltura(direccion, query);

  const provinciaRaw = a.state || a.region || a.province || "";
  let provincia = String(provinciaRaw || "").trim();
  const provMatch = PROVINCIAS_ACTIVAS.find(
    (p) =>
      normText(provincia).includes(normText(p)) ||
      normText(p).includes(normText(provincia)),
  );
  if (provMatch) provincia = provMatch;

  const ciudadRaw =
    a.city ||
    a.town ||
    a.village ||
    a.municipality ||
    a.county ||
    a.state_district ||
    a.city_district ||
    a.suburb ||
    "";
  const ciudad =
    matchCiudadCatalogo(ciudadRaw, provincia) || String(ciudadRaw || "").trim();

  const importance =
    hit.importance != null && Number.isFinite(Number(hit.importance))
      ? Number(hit.importance)
      : null;

  // Label de sugerencia: mostrar calle + altura si la tenemos.
  const labelBase = String(hit.display_name || "").trim();
  const label =
    direccion && labelBase
      ? labelBase.replace(/^[^,]+/, direccion)
      : labelBase || direccion;

  // Nominatim: [south, north, west, east] como strings.
  let bbox = null;
  if (Array.isArray(hit.boundingbox) && hit.boundingbox.length === 4) {
    const south = Number(hit.boundingbox[0]);
    const north = Number(hit.boundingbox[1]);
    const west = Number(hit.boundingbox[2]);
    const east = Number(hit.boundingbox[3]);
    if ([south, north, west, east].every(Number.isFinite)) {
      bbox = { south, north, west, east };
    }
  }

  const placeType = String(hit.type || hit.class || "").toLowerCase();
  const hasHouseNumber = Boolean(house || a.house_number);

  return {
    lat,
    lon,
    label,
    direccion,
    ciudad,
    provincia: provincia || "",
    maps_url: mapsUrlDesdeCoords(lat, lon),
    importance,
    lowConfidence: importance != null ? importance < 0.35 : false,
    bbox,
    placeType,
    hasHouseNumber,
  };
}

/**
 * Búsqueda de direcciones mientras se escribe (Nominatim).
 * @param {string} query
 * @param {{ limit?: number, signal?: AbortSignal, provincia?: string }} [opts]
 * @returns {Promise<ReturnType<typeof nominatimHitToAddress>[]>}
 */
export async function searchDirecciones(query, { limit = 6, signal, provincia } = {}) {
  const q = String(query || "").trim();
  if (q.length < 3) return [];

  const scoped = [q, provincia, "Argentina"].filter(Boolean).join(", ");
  const url =
    `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1` +
    `&limit=${Math.min(10, Math.max(1, limit))}` +
    `&countrycodes=ar&q=${encodeURIComponent(scoped)}`;

  const res = await fetch(url, {
    signal,
    headers: {
      Accept: "application/json",
      "Accept-Language": "es",
    },
  });
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  const hits = data
    .map((hit) => nominatimHitToAddress(hit, { query: q }))
    .filter(Boolean);

  // Preferir resultados con altura cuando el usuario escribió un número.
  const altura = extractAlturaDireccion(q);
  if (!altura) return hits;
  return [...hits].sort((a, b) => {
    const score = (item) => {
      let s = 0;
      if (item.hasHouseNumber) s += 3;
      if (item.direccion && String(item.direccion).includes(altura)) s += 2;
      if (item.placeType === "house" || item.placeType === "building") s += 1;
      if (item.importance != null) s += Math.min(1, item.importance);
      return s;
    };
    return score(b) - score(a);
  });
}

/**
 * Geocodifica una dirección con Nominatim (OpenStreetMap).
 * @param {{ direccion?: string, ciudad?: string, provincia?: string, pais?: string }} parts
 * @returns {Promise<{ lat: number, lon: number, label: string, importance: number|null, lowConfidence: boolean }|null>}
 */
export async function geocodeDireccion(parts = {}) {
  const query = [parts.direccion, parts.ciudad, parts.provincia, parts.pais || "Argentina"]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(", ");
  if (!query) return null;

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "es",
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const importance =
    hit.importance != null && Number.isFinite(Number(hit.importance))
      ? Number(hit.importance)
      : null;
  return {
    lat,
    lon,
    label: String(hit.display_name || query),
    importance,
    // Nominatim importance típica: calles ~0.5–0.7; bajo = resultado dudoso.
    lowConfidence: importance != null ? importance < 0.35 : false,
  };
}

/**
 * Reverse geocode Nominatim → campos de formulario.
 * @param {number} lat
 * @param {number} lon
 * @returns {Promise<{
 *   direccion: string,
 *   ciudad: string,
 *   provincia: string,
 *   label: string,
 *   lat: number,
 *   lon: number,
 *   maps_url: string,
 * }|null>}
 */
export async function reverseGeocodeCoords(lat, lon) {
  const nLat = Number(lat);
  const nLon = Number(lon);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return null;

  const url =
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(nLat)}` +
    `&lon=${encodeURIComponent(nLon)}&addressdetails=1&accept-language=es`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "es",
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const a = data?.address || {};

  const road = [a.road, a.pedestrian, a.footway, a.path, a.residential]
    .map((s) => String(s || "").trim())
    .find(Boolean);
  const house = String(a.house_number || "").trim();
  const direccion = [road, house].filter(Boolean).join(" ").trim();

  const provinciaRaw =
    a.state || a.region || a.province || a["ISO3166-2-lvl4"] || "";
  let provincia = String(provinciaRaw || "").trim();
  // "Mendoza" / "Provincia de Mendoza"
  const provMatch = PROVINCIAS_ACTIVAS.find(
    (p) =>
      normText(provincia).includes(normText(p)) ||
      normText(p).includes(normText(provincia)),
  );
  if (provMatch) provincia = provMatch;

  const ciudadRaw =
    a.city ||
    a.town ||
    a.village ||
    a.municipality ||
    a.county ||
    a.state_district ||
    a.city_district ||
    a.suburb ||
    "";
  const ciudad =
    matchCiudadCatalogo(ciudadRaw, provincia) || String(ciudadRaw || "").trim();

  return {
    direccion,
    ciudad,
    provincia: provincia || "",
    label: String(data?.display_name || "").trim(),
    lat: nLat,
    lon: nLon,
    maps_url: mapsUrlDesdeCoords(nLat, nLon),
  };
}

/**
 * Extrae lat/lng de un link de Maps si es posible.
 * @param {string|null|undefined} mapsUrl
 * @returns {{ lat: number, lon: number }|null}
 */
export function coordsDesdeMapsUrl(mapsUrl) {
  const raw = String(mapsUrl || "").trim();
  if (!raw) return null;

  // links cortos: sin expandir no hay coords
  if (/maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/maps/i.test(raw)) {
    return null;
  }

  const patterns = [
    /[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i,
    /[?&]query=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&]ll=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /\/maps\/place\/[^/]+\/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /\/maps\/search\/(-?\d+(?:\.\d+)?),\+?(-?\d+(?:\.\d+)?)/i,
    /destination=(-?\d+(?:\.\d+)?)%2C(-?\d+(?:\.\d+)?)/i,
    /center=(-?\d+(?:\.\d+)?)%2C(-?\d+(?:\.\d+)?)/i,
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

  // Fallback: primer par lat,lon en la URL
  const loose = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(raw);
  if (loose) {
    const lat = Number(loose[1]);
    const lon = Number(loose[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { lat, lon };
    }
  }
  return null;
}

/**
 * True si el link parece un acortador de Google Maps (sin coords embebidas).
 * @param {string|null|undefined} mapsUrl
 */
export function esMapsUrlCorta(mapsUrl) {
  return /maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/maps/i.test(String(mapsUrl || "").trim());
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
