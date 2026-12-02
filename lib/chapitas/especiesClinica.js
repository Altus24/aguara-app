/** Catálogo de especies que puede aceptar una clínica. */
export const ESPECIES_CLINICA = [
  { codigo: "canino", label: "Canino" },
  { codigo: "felino", label: "Felino" },
  { codigo: "equinos", label: "Equinos" },
  {
    codigo: "no_convencionales",
    label: "No convencionales (Aves, Reptiles, Peces, Roedores)",
  },
  { codigo: "otros", label: "Otros" },
];

const CODIGOS = new Set(ESPECIES_CLINICA.map((e) => e.codigo));

export function normalizeEspeciesAceptadas(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of value) {
    const codigo = String(raw || "")
      .trim()
      .toLowerCase();
    if (!CODIGOS.has(codigo) || seen.has(codigo)) continue;
    seen.add(codigo);
    out.push(codigo);
  }
  return out;
}

export function normalizeEspeciesOtros(value, especiesAceptadas) {
  const codigos = normalizeEspeciesAceptadas(especiesAceptadas);
  if (!codigos.includes("otros")) return "";
  return String(value || "").trim();
}

export function etiquetasEspeciesAceptadas(value, especiesOtros = "") {
  const codigos = normalizeEspeciesAceptadas(value);
  if (!codigos.length) return [];
  const byCodigo = new Map(ESPECIES_CLINICA.map((e) => [e.codigo, e.label]));
  const detalle = String(especiesOtros || "").trim();
  return codigos.map((c) => {
    if (c === "otros" && detalle) return `Otros: ${detalle}`;
    return byCodigo.get(c) || c;
  });
}
