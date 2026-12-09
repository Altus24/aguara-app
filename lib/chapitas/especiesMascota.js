/** Catálogo de especies al registrar / editar mascotas. */
export const ESPECIES_MASCOTA = [
  "Canino",
  "Felino",
  "Conejo",
  "Cobayo / Cuy",
  "Hámster",
  "Jerbo",
  "Chinchilla",
  "Hurón",
  "Erizo",
  "Rata / Ratón",
  "Tortuga de tierra / Acuática",
  "Lagarto / Iguana / Gecko",
  "Ofidio",
  "Pez",
  "Equino",
  "Caprino",
  "Ovino",
  "Porcino",
  "Bovino",
  "Ave",
];

export const ESPECIE_AVE = "Ave";

const CATALOGO = new Set(ESPECIES_MASCOTA);

/**
 * Normaliza aliases históricos (Perro/Gato) y detecta Ave con detalle.
 * @param {string|null|undefined} especie
 */
export function especieSelectValue(especie) {
  const raw = String(especie || "").trim();
  if (!raw) return "Canino";
  const low = raw.toLowerCase();
  if (low === "perro" || low === "canino") return "Canino";
  if (low === "gato" || low === "felino") return "Felino";
  if (low === "ave" || low.startsWith("ave:") || low.startsWith("ave ·") || low.startsWith("ave -")) {
    return ESPECIE_AVE;
  }
  if (CATALOGO.has(raw)) return raw;
  // Valor libre legado: si no está en catálogo, dejarlo visible vía option extra en UI.
  return raw;
}

/**
 * Detalle de ave guardado como "Ave: loro" / "Ave · loro".
 * @param {string|null|undefined} especie
 */
export function especieDetalleFromValue(especie) {
  const raw = String(especie || "").trim();
  const m = raw.match(/^ave\s*[:·\-–]\s*(.+)$/i);
  if (m) return m[1].trim();
  return "";
}

/**
 * Compone el valor a persistir.
 * @param {string} selectValue
 * @param {string} [detalle]
 */
export function composeEspecie(selectValue, detalle = "") {
  const sel = String(selectValue || "").trim() || "Canino";
  if (sel === ESPECIE_AVE) {
    const d = String(detalle || "").trim();
    return d ? `Ave: ${d}` : ESPECIE_AVE;
  }
  return sel;
}

export function esEspecieAve(especie) {
  return especieSelectValue(especie) === ESPECIE_AVE;
}
