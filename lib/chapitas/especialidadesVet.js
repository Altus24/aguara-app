/** Catálogo de especialidades / servicios veterinarios (selección + opción libre). */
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

export function opcionesEspecialidad(extras = []) {
  const set = new Set(ESPECIALIDADES_VET);
  for (const extra of extras) {
    const t = String(extra || "").trim();
    if (t) set.add(t);
  }
  return [...set].sort((a, b) => a.localeCompare(b, "es"));
}

export function valorSelectEspecialidad(especialidad, opciones) {
  const t = String(especialidad || "").trim();
  if (!t) return "";
  if (opciones.includes(t)) return t;
  return ESPECIALIDAD_OTRA;
}
