const LEGACY_ID_PATTERN = /^(0[0-9]{2}|100)$/;
const DYNAMIC_ID_PATTERN = /^[a-z0-9]{8}$/;
const TIRADA_T_ID_PATTERN = /^[Tt](\d+)-(\d{1,3})$/;
const NUMERIC_RANGE_PATTERN = /^\d{3,4}$/;

/** Capacidad máxima de IDs por tirada (cubre la opción 165). */
export const CHAPITAS_PER_TIRADA = 165;
/**
 * Bloque numérico histórico (solo lectura/compatibilidad con QR ya impresos).
 * Ej. tirada 2 seq 1–100 → 200–299. Las tiradas nuevas usan siempre T{n}-{seq}.
 */
export const TIRADA_NUMERIC_BLOCK = 100;
export const MAX_TIRADAS = 99;

export const isLegacyChapitaId = (id) => LEGACY_ID_PATTERN.test(String(id).trim());

export const isDynamicChapitaId = (id) => DYNAMIC_ID_PATTERN.test(String(id).trim().toLowerCase());

/** Mascota creada en el portal sin chapita física. */
export const DIGITAL_MASCOTA_ID_PATTERN = /^DIG-[a-f0-9]{12}$/i;

export const isDigitalMascotaId = (id) =>
  DIGITAL_MASCOTA_ID_PATTERN.test(String(id || "").trim());

/** Código visible al usuario (QR físico). Oculta DIG-… (id interno sin chapita). */
export const formatIdentificadorPublico = (id) => {
  const raw = String(id || "").trim();
  if (!raw || isDigitalMascotaId(raw)) return null;
  return raw;
};

/** Número de sistema Aguará (independiente de chapita): AG-000001 */
export const NRO_SISTEMA_PATTERN = /^AG-(\d+)$/i;

export const isNroSistema = (value) =>
  NRO_SISTEMA_PATTERN.test(String(value || "").trim());

/** Normaliza a AG-000001 (mínimo 6 dígitos). */
export const normalizeNroSistema = (value) => {
  const raw = String(value || "").trim().toUpperCase();
  const match = /^AG-(\d+)$/.exec(raw);
  if (!match) return null;
  const digits = match[1].replace(/^0+(?=\d)/, "") || "0";
  return `AG-${digits.padStart(6, "0")}`;
};

export const newDigitalMascotaId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `DIG-${hex}`;
};

/**
 * Formato canónico de chapita por tirada: T1-001, T3-005, T12-165, etc.
 * (Los IDs numéricos 200–299… solo se siguen aceptando al leer QR viejos.)
 */
export const formatTiradaChapitaId = (tirada, seq) =>
  `T${tirada}-${String(seq).padStart(3, '0')}`;

/** ID numérico histórico (tirada≥2, seq 1–100). null si no aplica. */
export const formatTiradaNumericLegacyId = (tirada, seq) => {
  if (tirada < 2 || seq < 1 || seq > TIRADA_NUMERIC_BLOCK) return null;
  return String(tirada * TIRADA_NUMERIC_BLOCK + (seq - 1));
};

export const getTiradaIdRange = (tirada) => ({
  desde: formatTiradaChapitaId(tirada, 1),
  hasta: formatTiradaChapitaId(tirada, CHAPITAS_PER_TIRADA),
});

/** @returns {{ tirada: number, seq: number, web?: boolean, legacy?: boolean, numeric?: boolean } | null} */
export const parseChapitaTirada = (id) => {
  if (id == null) return null;
  const trimmed = String(id).trim();
  const lower = trimmed.toLowerCase();

  if (isDynamicChapitaId(lower)) {
    return { web: true, tirada: 0, seq: 0 };
  }

  const tMatch = TIRADA_T_ID_PATTERN.exec(trimmed);
  if (tMatch) {
    const tirada = parseInt(tMatch[1], 10);
    const seq = parseInt(tMatch[2], 10);
    if (tirada < 1 || tirada > MAX_TIRADAS || seq < 1 || seq > CHAPITAS_PER_TIRADA) {
      return null;
    }
    return { tirada, seq, web: false };
  }

  if (isLegacyChapitaId(trimmed)) {
    return { tirada: 1, seq: parseInt(trimmed, 10), web: false, legacy: true };
  }

  if (NUMERIC_RANGE_PATTERN.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    if (num < 101 || num > 9999) return null;
    const tirada = Math.floor(num / TIRADA_NUMERIC_BLOCK);
    const seq = (num % TIRADA_NUMERIC_BLOCK) + 1;
    if (tirada < 1 || tirada > MAX_TIRADAS || seq < 1 || seq > TIRADA_NUMERIC_BLOCK) {
      return null;
    }
    return { tirada, seq, web: false, numeric: true };
  }

  return null;
};

export const isTiradaChapitaId = (id) => {
  const parsed = parseChapitaTirada(id);
  return Boolean(parsed && !parsed.web);
};

export const normalizeChapitaId = (id) => {
  if (!id) return null;
  const trimmed = id.trim();

  const parsed = parseChapitaTirada(trimmed);
  if (!parsed || parsed.web) {
    return isDynamicChapitaId(trimmed.toLowerCase()) ? trimmed.toLowerCase() : null;
  }

  if (parsed.legacy) {
    return String(parsed.seq).padStart(3, '0');
  }

  return formatTiradaChapitaId(parsed.tirada, parsed.seq);
};

export const getChapitaSlotKey = (id) => {
  const parsed = parseChapitaTirada(id);
  if (!parsed || parsed.web) return null;
  return `${parsed.tirada}-${parsed.seq}`;
};

export const getActivatedSlotsByTirada = (mascotas) => {
  const byTirada = new Map();
  for (const mascota of mascotas) {
    const parsed = parseChapitaTirada(mascota.id);
    if (!parsed || parsed.web) continue;
    if (!byTirada.has(parsed.tirada)) {
      byTirada.set(parsed.tirada, new Set());
    }
    byTirada.get(parsed.tirada).add(parsed.seq);
  }
  return byTirada;
};

function resolveTiradaCapacidad(cantidad) {
  const n = Number(cantidad);
  if (!Number.isFinite(n)) return CHAPITAS_PER_TIRADA;
  return Math.min(CHAPITAS_PER_TIRADA, Math.max(1, Math.round(n)));
}

export const countActivatedInTirada = (mascotas, tirada, cantidad = CHAPITAS_PER_TIRADA) => {
  const slots = getActivatedSlotsByTirada(mascotas).get(tirada);
  if (!slots?.size) return 0;
  const cap = resolveTiradaCapacidad(cantidad);
  if (cap >= CHAPITAS_PER_TIRADA) return slots.size;
  let count = 0;
  for (const seq of slots) {
    if (seq >= 1 && seq <= cap) count += 1;
  }
  return count;
};

export const countAvailableInTirada = (mascotas, tirada, cantidad = CHAPITAS_PER_TIRADA) => {
  const cap = resolveTiradaCapacidad(cantidad);
  return Math.max(0, cap - countActivatedInTirada(mascotas, tirada, cap));
};

export const countAvailableAllTiradas = (mascotas, tiradaActual, cantidadesByTirada) => {
  let total = 0;
  for (let t = 1; t <= tiradaActual; t += 1) {
    const cantidad = cantidadesByTirada?.[t] ?? cantidadesByTirada?.[String(t)];
    total += countAvailableInTirada(mascotas, t, cantidad);
  }
  return total;
};

export const countActivatedAllTiradas = (mascotas, tiradaActual, cantidadesByTirada) => {
  let total = 0;
  for (let t = 1; t <= tiradaActual; t += 1) {
    const cantidad = cantidadesByTirada?.[t] ?? cantidadesByTirada?.[String(t)];
    total += countActivatedInTirada(mascotas, t, cantidad);
  }
  return total;
};

export const isFirstTiradaFreeActivation = (id) => {
  const parsed = parseChapitaTirada(id);
  return Boolean(parsed && !parsed.web && parsed.tirada === 1);
};

/** @deprecated */
export const generateChapitaId = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const randomValues = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(randomValues, (value) => chars[value % chars.length]).join('');
};

export const isValidChapitaId = (id) =>
  isTiradaChapitaId(id) || isDynamicChapitaId(String(id).trim().toLowerCase());

export const extractChapitaIdFromRoute = (raw) => {
  if (raw == null || raw === '') return null;
  let decoded = String(raw).trim().replace(/\/+$/, '');
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // mantener valor original
  }

  const splitTirada = /^([Tt]\d+)\/(\d{1,3})$/.exec(decoded);
  if (splitTirada) {
    const tirada = parseInt(splitTirada[1].slice(1), 10);
    const seq = parseInt(splitTirada[2], 10);
    return formatTiradaChapitaId(tirada, seq);
  }

  return decoded;
};

export const getCanonicalInsertChapitaId = (id) => {
  const routeId = extractChapitaIdFromRoute(id);
  return normalizeChapitaId(routeId ?? id);
};

/** Ruta canónica de ficha (compatible con QR ya impresos). */
export const getChapitaAppPath = (id) => `/mascota/${encodeURIComponent(id)}`;

/**
 * Ruta corta para nuevos QR (matriz más chica).
 * `/q/...` resuelve a la misma ficha que `/mascota/...`.
 */
export const getChapitaShortAppPath = (id) => `/q/${encodeURIComponent(id)}`;

/** Dominio canónico de QRs impresos (nunca *.vercel.app ni window.origin). */
const CHAPITA_PUBLIC_SITE_URL = 'https://aguara-app.com';

function resolveChapitaPublicBase() {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  if (!raw) return CHAPITA_PUBLIC_SITE_URL;
  const host = raw.replace(/^https?:\/\//i, '').split('/')[0];
  // Preview/deploy de Vercel no debe quedar grabado en QRs físicos.
  if (/\.vercel\.app$/i.test(host)) return CHAPITA_PUBLIC_SITE_URL;
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

export const getChapitaPublicUrl = (id) => {
  // URL corta → menos módulos en el QR (ficha técnica).
  return `${resolveChapitaPublicBase()}${getChapitaShortAppPath(id)}`;
};

export const getChapitaLookupIds = (id) => {
  const normalized = normalizeChapitaId(id);
  if (!normalized) return [];
  const ids = new Set([normalized, String(id).trim()]);
  const parsed = parseChapitaTirada(id) || parseChapitaTirada(normalized);
  if (parsed && !parsed.web) {
    ids.add(formatTiradaChapitaId(parsed.tirada, parsed.seq));
    if (parsed.tirada === 1) {
      ids.add(String(parsed.seq).padStart(3, '0'));
    }
    const numericLegacy = formatTiradaNumericLegacyId(parsed.tirada, parsed.seq);
    if (numericLegacy) ids.add(numericLegacy);
  }
  return [...ids].filter(Boolean);
};

export const formatChapitaIdLabel = (id) => {
  const parsed = parseChapitaTirada(id);
  if (!parsed || parsed.web) return String(id);
  if (parsed.legacy) {
    return `T1-${String(parsed.seq).padStart(3, '0')} (${String(parsed.seq).padStart(3, '0')})`;
  }
  return formatTiradaChapitaId(parsed.tirada, parsed.seq);
};
