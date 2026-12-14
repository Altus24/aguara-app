import {
  IMAGE_COMPRESS_PHOTO,
  IMAGE_UPLOAD_TYPES,
  prepareImageFileForUpload,
} from "@/lib/compressImage";
import { supabase } from "@/lib/chapitas/supabaseClient";

/** Vigencia estándar: 365 días desde la fecha de aplicación. */
export const VACUNA_VIGENCIA_DIAS = 365;

const VACUNA_IMG_TYPES = IMAGE_UPLOAD_TYPES;
const VACUNA_IMG_MAX_BYTES = IMAGE_COMPRESS_PHOTO.maxBytes;

/**
 * Normaliza `imagen_url` (string único o JSON de URLs) a lista.
 * @param {string|string[]|null|undefined} value
 * @returns {string[]}
 */
export function parseVacunaImagenUrls(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((u) => String(u || "").trim()).filter(Boolean))];
  }
  const raw = String(value || "").trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.map((u) => String(u || "").trim()).filter(Boolean))];
      }
    } catch {
      /* no es JSON válido */
    }
  }
  return [raw];
}

/**
 * Persiste una o varias URLs en la columna text `imagen_url`.
 * @param {string|string[]|null|undefined} urls
 * @returns {string|null}
 */
export function formatVacunaImagenUrls(urls) {
  const list = parseVacunaImagenUrls(urls);
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  return JSON.stringify(list);
}

/**
 * Sube el comprobante/imagen de una vacuna (p. ej. antirrábica).
 * @param {File} file
 * @param {{ scope?: string }} [opts]
 * @returns {Promise<string>} URL pública
 */
export async function uploadVacunaImagen(file, { scope = "vacuna" } = {}) {
  if (!file) throw new Error("Seleccioná una imagen.");
  file = await prepareImageFileForUpload(file, IMAGE_COMPRESS_PHOTO);
  if (!VACUNA_IMG_TYPES.has(file.type)) {
    throw new Error("La imagen tiene que ser JPG, PNG o WebP.");
  }
  if (file.size > VACUNA_IMG_MAX_BYTES) {
    throw new Error("La imagen no puede superar 4 MB.");
  }
  const extension =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const safeScope = String(scope || "vacuna")
    .replace(/[^\w\-]+/g, "_")
    .slice(0, 40);
  const path = `${safeScope}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

  const { error } = await supabase.storage
    .from("vacunas-comprobantes")
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) {
    throw new Error(
      /bucket not found/i.test(error.message || "")
        ? "Falta el bucket vacunas-comprobantes. Ejecutá supabase/chapitas/65_vacuna_comprobante.sql."
        : error.message || "No se pudo subir la imagen.",
    );
  }

  const { data } = supabase.storage.from("vacunas-comprobantes").getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("No se pudo obtener la URL de la imagen.");
  return data.publicUrl;
}

/**
 * Sube varios comprobantes.
 * @param {File[]} files
 * @param {{ scope?: string }} [opts]
 * @returns {Promise<string[]>}
 */
export async function uploadVacunaImagenes(files, opts = {}) {
  const list = Array.isArray(files) ? files.filter(Boolean) : [];
  if (!list.length) return [];
  const urls = [];
  for (const file of list) {
    urls.push(await uploadVacunaImagen(file, opts));
  }
  return urls;
}

/** Nombre canónico: Quíntuple y Séxtuple son la misma vacuna. */
export const VACUNA_QUINTUPLE_SEXTUPLE = "Quíntuple/Séxtuple";

export const VACUNAS_PERRO = [
  "Puppy",
  VACUNA_QUINTUPLE_SEXTUPLE,
  "Antirrábica",
  "Bordetella",
];

export const VACUNAS_GATO = [
  "Triple felina",
  "Leucemia felina",
  "Antirrábica",
];

function stripAccents(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Clave estable para agrupar variantes del mismo nombre de vacuna.
 * @param {string|null|undefined} nombre
 */
export function claveVacunaNombre(nombre) {
  const n = stripAccents(nombre).trim().toLowerCase().replace(/\s+/g, " ");
  if (!n) return "";
  // Quíntuple, Séxtuple, Quíntuple/Séxtuple, etc. → misma clave
  if (/quintuple|sextuple/.test(n)) return "quintuple-sextuple";
  return n;
}

/**
 * Nombre de catálogo canónico (p. ej. unifica Quíntuple/Séxtuple).
 * @param {string|null|undefined} nombre
 */
export function nombreVacunaCanonico(nombre) {
  const raw = String(nombre || "").trim();
  if (!raw) return "";
  if (claveVacunaNombre(raw) === "quintuple-sextuple") return VACUNA_QUINTUPLE_SEXTUPLE;
  return raw;
}

/** @param {string|null|undefined} nombre */
export function esVacunaAntirrabica(nombre) {
  const n = stripAccents(nombre).trim().toLowerCase();
  return /antirrab/.test(n) || /\brabia\b/.test(n);
}

/** @param {string|null|undefined} especie */
export function vacunasParaEspecie(especie) {
  const e = String(especie || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (/gato|felin/.test(e)) return [...VACUNAS_GATO];
  if (/perro|canin|dog/.test(e)) return [...VACUNAS_PERRO];
  // Sin especie clara: ambas listas (sin duplicar Antirrábica)
  return [...VACUNAS_PERRO, ...VACUNAS_GATO.filter((v) => v !== "Antirrábica")];
}

/** @param {string|null|undefined} fecha YYYY-MM-DD */
export function proximaFechaDesdeAplicacion(fecha) {
  if (!fecha) return null;
  const aplicada = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(aplicada.getTime())) return null;
  aplicada.setDate(aplicada.getDate() + VACUNA_VIGENCIA_DIAS);
  return aplicada.toISOString().slice(0, 10);
}

/**
 * Fecha de vencimiento: proxima_fecha cargada o aplicación + vigencia.
 * @param {{ fecha?: string|null, proxima_fecha?: string|null }} vacuna
 */
export function fechaVencimientoVacuna(vacuna) {
  if (vacuna?.proxima_fecha) return String(vacuna.proxima_fecha).slice(0, 10);
  return proximaFechaDesdeAplicacion(vacuna?.fecha);
}

/**
 * @param {{ fecha?: string|null, proxima_fecha?: string|null }} vacuna
 * @param {Date} [hoy]
 */
export function esVacunaVencida(vacuna, hoy = new Date()) {
  const vencimiento = fechaVencimientoVacuna(vacuna);
  if (!vencimiento) return false;
  const limite = new Date(`${vencimiento}T12:00:00`);
  if (Number.isNaN(limite.getTime())) return false;
  const ref = new Date(hoy);
  ref.setHours(12, 0, 0, 0);
  return ref > limite;
}

export function etiquetaEstadoVacuna(vacuna, hoy = new Date()) {
  return esVacunaVencida(vacuna, hoy) ? "Vencida" : null;
}

/**
 * Catálogo de vacunas de la especie + última colocación de cada una.
 * @param {string|null|undefined} especie
 * @param {Array<{ id: string, nombre: string, fecha?: string|null, proxima_fecha?: string|null }>} registros
 */
export function catalogoVacunasConEstado(especie, registros = []) {
  const disponibles = vacunasParaEspecie(especie);
  const byClave = new Map();
  for (const v of registros || []) {
    const key = claveVacunaNombre(v.nombre);
    if (!key) continue;
    const prev = byClave.get(key);
    if (!prev || new Date(v.fecha || 0) > new Date(prev.fecha || 0)) {
      byClave.set(key, { ...v, nombre: nombreVacunaCanonico(v.nombre) });
    }
  }
  const usados = new Set();
  const filas = disponibles.map((nombre) => {
    const key = claveVacunaNombre(nombre);
    usados.add(key);
    const ultima = byClave.get(key) || null;
    const colocaciones = (registros || []).filter(
      (v) => claveVacunaNombre(v.nombre) === key,
    ).length;
    return {
      nombre,
      ultima,
      colocaciones,
      vencimiento: ultima ? fechaVencimientoVacuna(ultima) : null,
      vencida: ultima ? esVacunaVencida(ultima) : false,
    };
  });

  // Registros con nombre fuera del catálogo (p. ej. cargados a mano).
  for (const [key, ultima] of byClave.entries()) {
    if (usados.has(key)) continue;
    const colocaciones = (registros || []).filter(
      (v) => claveVacunaNombre(v.nombre) === key,
    ).length;
    filas.push({
      nombre: nombreVacunaCanonico(ultima.nombre),
      ultima,
      colocaciones,
      vencimiento: fechaVencimientoVacuna(ultima),
      vencida: esVacunaVencida(ultima),
    });
  }
  return filas;
}
