/**
 * Nombres alineados al catálogo `servicios_generales` (oferta de clínica / display de vet).
 * “Animales no convencionales” vive en especies_aceptadas, no aquí.
 */
export const ESPECIALIDADES_VET = [
  "Consultas generales",
  "Vacunación y desparasitación",
  "Atención a domicilio",
  "Ecografías",
  "Radiografías",
  "Análisis / laboratorio",
  "Cirugía general",
  "Cirugía traumatológica",
  "Odontología / limpieza dental",
  "Cardiología",
  "Dermatología",
  "Endocrinología",
  "Oncología",
  "Oftalmología",
  "Internación",
  "Guardia / urgencias",
];

export const ESPECIALIDAD_OTRA = "__otra__";

/** Separador al persistir varias especialidades en un solo text. */
export const ESPECIALIDAD_SEP = " · ";

/**
 * Normaliza a lista de especialidades (acepta string con "," / ";" / "·" o array).
 * Respeta nombres del catálogo que incluyen comas (p. ej. Animales no convencionales…).
 * @param {string|string[]|null|undefined} value
 * @returns {string[]}
 */
export function parseEspecialidades(value) {
  if (Array.isArray(value)) {
    return [
      ...new Set(
        value
          .map((s) => String(s || "").trim())
          .filter(Boolean),
      ),
    ];
  }
  let raw = String(value || "").trim();
  if (!raw) return [];
  if (ESPECIALIDADES_VET.includes(raw)) return [raw];

  const found = [];
  const catalog = [...ESPECIALIDADES_VET].sort((a, b) => b.length - a.length);
  let changed = true;
  while (changed && raw) {
    changed = false;
    for (const esp of catalog) {
      if (raw === esp) {
        found.push(esp);
        raw = "";
        changed = true;
        break;
      }
      if (raw.startsWith(`${esp}, `) || raw.startsWith(`${esp} · `) || raw.startsWith(`${esp}; `)) {
        const sepLen = raw.startsWith(`${esp} · `) ? 3 : 2;
        found.push(esp);
        raw = raw.slice(esp.length + sepLen).trim();
        changed = true;
        break;
      }
      if (raw.endsWith(`, ${esp}`) || raw.endsWith(` · ${esp}`) || raw.endsWith(`; ${esp}`)) {
        const sepLen = raw.endsWith(` · ${esp}`) ? 3 : 2;
        found.push(esp);
        raw = raw.slice(0, -(esp.length + sepLen)).trim();
        changed = true;
        break;
      }
      for (const sep of [`, ${esp}, `, ` · ${esp} · `, `; ${esp}; `]) {
        const idx = raw.indexOf(sep);
        if (idx === -1) continue;
        found.push(esp);
        raw = `${raw.slice(0, idx)}, ${raw.slice(idx + sep.length)}`.trim();
        changed = true;
        break;
      }
      if (changed) break;
    }
  }

  if (raw) {
    found.push(
      ...raw
        .split(/\s*[,;|]\s*|\s+·\s+/)
        .map((s) => s.trim())
        .filter(Boolean),
    );
  }

  return [...new Set(found)];
}

/**
 * @param {string|string[]|null|undefined} value
 * @returns {string|null}
 */
export function formatEspecialidades(value) {
  const list = parseEspecialidades(value);
  return list.length ? list.join(ESPECIALIDAD_SEP) : null;
}

/** Normaliza para columna text[] de clínica. */
export function normalizeEspecialidades(value) {
  return parseEspecialidades(value);
}

export function opcionesEspecialidad(extras = []) {
  const set = new Set(ESPECIALIDADES_VET);
  for (const extra of extras) {
    for (const t of parseEspecialidades(extra)) {
      set.add(t);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b, "es"));
}

export function valorSelectEspecialidad(especialidad, opciones) {
  const list = parseEspecialidades(especialidad);
  if (!list.length) return "";
  if (list.length === 1 && opciones.includes(list[0])) return list[0];
  if (list.every((e) => opciones.includes(e))) return list[0];
  return ESPECIALIDAD_OTRA;
}
