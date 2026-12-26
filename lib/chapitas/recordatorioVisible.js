import {
  etapaEsquemaDeVacuna,
  partesNombreEsquemaItem,
} from "@/lib/chapitas/esquemaVacunacion";
import {
  claveVacunaNombre,
  nombreVacunaCanonico,
} from "@/lib/chapitas/vacunas";

/** Quita marcas internas `[esquema:…]` / `[desparas:…]` del texto visible. */
export function detalleRecordatorioVisible(texto) {
  return String(texto || "")
    .replace(/\s*\[(?:esquema|desparas):[^\]]*\]/gi, "")
    .trim();
}

/** El tipo ya dice “Vacuna”; el prefijo interno no aporta. */
export function tituloRecordatorioVisible(titulo) {
  return String(titulo || "")
    .replace(/^Vacuna pendiente:\s*/i, "")
    .trim();
}

export function hayRecordatorioEsquemaActivo(recordatorios) {
  return (recordatorios || []).some(
    (r) =>
      r?.activo !== false && String(r.detalle || "").includes("[esquema:"),
  );
}

function clavesVacunaRecordatorio(nombre) {
  const parts = partesNombreEsquemaItem(nombre);
  const names = parts.length ? parts : [nombre];
  return [
    ...new Set(
      names
        .map((n) => claveVacunaNombre(nombreVacunaCanonico(n)))
        .filter(Boolean),
    ),
  ];
}

function claveMascotaRecordatorio(row) {
  return String(
    row?.mascota_key ||
      row?.mascota_id ||
      row?.chapita_id ||
      row?.paciente_id ||
      "",
  );
}

function ordenVacunaMasReciente(a, b) {
  const fecha = String(b?.fecha || "").localeCompare(String(a?.fecha || ""));
  if (fecha) return fecha;
  return String(b?.id || "").localeCompare(String(a?.id || ""));
}

/**
 * Deja solo la última aplicación vigente de cada vacuna.
 * Una dosis posterior (simple o combinada) cubre las anteriores del mismo componente.
 */
export function vacunasVigentesParaRecordatorio(
  vacunas = [],
  { unaMascota = false } = {},
) {
  const grupos = new Map();
  for (const v of vacunas || []) {
    const key = unaMascota ? "_" : claveMascotaRecordatorio(v) || "_";
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key).push(v);
  }

  const out = [];
  for (const lista of grupos.values()) {
    const sorted = [...lista].sort(ordenVacunaMasReciente);
    const cubiertas = new Set();
    for (const v of sorted) {
      const keys = clavesVacunaRecordatorio(v?.nombre);
      if (!keys.length) continue;
      if (keys.every((k) => cubiertas.has(k))) continue;
      out.push(v);
      for (const k of keys) cubiertas.add(k);
    }
  }
  return out;
}

/**
 * Vacunas que deben generar aviso.
 * Si hay recordatorio del esquema, las dosis de cachorro/gatito no se duplican:
 * el próximo paso ya lo avisa ese recordatorio.
 */
export function vacunasParaListaRecordatorio(
  vacunas = [],
  recordatorios = [],
  { unaMascota = false } = {},
) {
  const vigentes = vacunasVigentesParaRecordatorio(vacunas, { unaMascota });
  if (unaMascota) {
    if (!hayRecordatorioEsquemaActivo(recordatorios)) return vigentes;
    return vigentes.filter((v) => etapaEsquemaDeVacuna(v) !== "cachorro");
  }

  const mascotasConEsquema = new Set();
  for (const r of recordatorios || []) {
    if (r?.activo === false) continue;
    if (!String(r.detalle || "").includes("[esquema:")) continue;
    const key = claveMascotaRecordatorio(r);
    if (key) mascotasConEsquema.add(key);
  }
  if (!mascotasConEsquema.size) return vigentes;

  return vigentes.filter((v) => {
    if (etapaEsquemaDeVacuna(v) !== "cachorro") return true;
    const key = claveMascotaRecordatorio(v);
    return !key || !mascotasConEsquema.has(key);
  });
}
