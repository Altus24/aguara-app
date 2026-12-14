import { ESPECIES_MASCOTA, especieSelectValue } from "@/lib/chapitas/especiesMascota";

/** Misma lista que al registrar / editar mascotas. */
export { ESPECIES_MASCOTA as CATALOGO_ESPECIES_CLINICA } from "@/lib/chapitas/especiesMascota";

const CATALOGO = new Set(ESPECIES_MASCOTA);
const ORDEN = new Map(ESPECIES_MASCOTA.map((e, i) => [e, i]));

const ESPECIES_GRANDES = new Set([
  "Canino",
  "Felino",
  "Equino",
  "Caprino",
  "Ovino",
  "Porcino",
  "Bovino",
]);

const LEGACY_NO_CONVENCIONALES = ESPECIES_MASCOTA.filter((e) => !ESPECIES_GRANDES.has(e));

/** Códigos legacy en `especies_aceptadas` (migración 61) → etiquetas del catálogo de mascota. */
const LEGACY_CODIGO_A_LABELS = {
  canino: ["Canino"],
  felino: ["Felino"],
  equinos: ["Equino"],
  equino: ["Equino"],
  no_convencionales: LEGACY_NO_CONVENCIONALES,
};

function parseListaLibre(text) {
  return String(text || "")
    .split(/[,;·]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function pushCanon(seen, out, canon) {
  if (!canon || seen.has(canon)) return;
  seen.add(canon);
  out.push(canon);
}

function addEtiqueta(seen, out, label) {
  const raw = String(label || "").trim();
  if (!raw) return;

  // Primero catálogo (Canino, Felino, …): no pasar por códigos legacy
  // o "canino" → ["Canino"] → "Canino" → … recursión infinita.
  const sel = especieSelectValue(raw);
  if (CATALOGO.has(sel)) {
    pushCanon(seen, out, sel);
    return;
  }
  if (CATALOGO.has(raw)) {
    pushCanon(seen, out, raw);
    return;
  }

  const low = raw.toLowerCase();
  if (low === "otros") return;

  const legacy = LEGACY_CODIGO_A_LABELS[low];
  if (legacy) {
    for (const item of legacy) {
      // Expansión plana (sin recursión) sobre etiquetas del catálogo.
      if (CATALOGO.has(item)) pushCanon(seen, out, item);
      else addEtiqueta(seen, out, item);
    }
    return;
  }

  if (sel === "Ave" || low.startsWith("ave")) {
    pushCanon(seen, out, "Ave");
    return;
  }

  pushCanon(seen, out, raw);
}

function ordenarEspecies(labels) {
  return [...labels].sort((a, b) => {
    const oa = ORDEN.has(a) ? ORDEN.get(a) : 1000;
    const ob = ORDEN.has(b) ? ORDEN.get(b) : 1000;
    if (oa !== ob) return oa - ob;
    return a.localeCompare(b, "es");
  });
}

/**
 * @param {string[]|null|undefined} value
 * @param {string|null|undefined} [especiesOtros] texto legacy con “otros”
 */
export function normalizeEspeciesAceptadas(value, especiesOtros = "") {
  const seen = new Set();
  const out = [];

  for (const raw of value || []) {
    addEtiqueta(seen, out, raw);
  }

  const teniaOtros = (value || []).some((r) => String(r).trim().toLowerCase() === "otros");
  const extra = String(especiesOtros || "").trim();
  if (teniaOtros || extra) {
    for (const part of parseListaLibre(extra)) addEtiqueta(seen, out, part);
  }

  return ordenarEspecies(out);
}

export function normalizeEspeciesOtros(value, especiesAceptadas) {
  const raw = especiesAceptadas || [];
  const teniaOtros = raw.some((r) => String(r).trim().toLowerCase() === "otros");
  if (!teniaOtros) return "";
  return String(value || "").trim();
}

export function etiquetasEspeciesAceptadas(value, especiesOtros = "") {
  return normalizeEspeciesAceptadas(value, especiesOtros);
}