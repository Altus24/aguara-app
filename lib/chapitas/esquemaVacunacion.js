import { supabase } from '@/lib/chapitas/supabaseClient';
import {
  VACUNA_VIGENCIA_DIAS,
  claveVacunaNombre,
  esVacunaVencida,
  fechaVencimientoVacuna,
  nombreVacunaCanonico,
  proximaFechaDesdeAplicacion,
} from '@/lib/chapitas/vacunas';

export const ESQUEMA_ESPECIES = ['perro', 'gato'];
export const ESQUEMA_ETAPAS = ['cachorro', 'adulto'];

/** Vigencia entre dosis de la serie cachorro/gatito (excepto la última). */
export const SERIE_VIGENCIA_DIAS = 21;

/** A partir de esta edad (meses) se prioriza el plan de adultos sin exigir la serie cachorro. */
export const ESQUEMA_ADULTO_DESDE_MESES = 12;

/** Marcador en `notas` para no mezclar dosis de cachorro con refuerzos adultos. */
export const TAG_ESQUEMA_ETAPA_ADULTO = '[esquema:etapa:adulto]';
export const TAG_ESQUEMA_ETAPA_CACHORRO = '[esquema:etapa:cachorro]';

/**
 * @param {string|null|undefined} fechaNacimiento
 * @returns {number|null} meses cumplidos
 */
export function mesesEdadMascota(fechaNacimiento) {
  if (!fechaNacimiento) return null;
  const born = new Date(`${String(fechaNacimiento).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  let months =
    (now.getFullYear() - born.getFullYear()) * 12 +
    (now.getMonth() - born.getMonth());
  if (now.getDate() < born.getDate()) months -= 1;
  return months < 0 ? 0 : months;
}

/** True si la mascota tiene edad de plan adulto (≥ 12 meses). */
export function esMascotaEsquemaAdulto(fechaNacimiento) {
  const m = mesesEdadMascota(fechaNacimiento);
  return m != null && m >= ESQUEMA_ADULTO_DESDE_MESES;
}

/**
 * @param {'cachorro'|'adulto'|string} etapa
 * @returns {string}
 */
export function tagEtapaEsquema(etapa) {
  return etapa === 'adulto' ? TAG_ESQUEMA_ETAPA_ADULTO : TAG_ESQUEMA_ETAPA_CACHORRO;
}

/**
 * @param {string|null|undefined} notas
 * @param {'cachorro'|'adulto'|string} etapa
 */
export function notasConEtapaEsquema(notas, etapa) {
  const tag = tagEtapaEsquema(etapa);
  const limpio = String(notas || '')
    .replace(TAG_ESQUEMA_ETAPA_ADULTO, '')
    .replace(TAG_ESQUEMA_ETAPA_CACHORRO, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return limpio ? `${limpio} ${tag}` : tag;
}

/**
 * @param {{ notas?: string|null }|null|undefined} vacuna
 * @returns {'cachorro'|'adulto'|null}
 */
export function etapaEsquemaDeVacuna(vacuna) {
  const n = String(vacuna?.notas || '');
  if (n.includes(TAG_ESQUEMA_ETAPA_ADULTO)) return 'adulto';
  if (n.includes(TAG_ESQUEMA_ETAPA_CACHORRO)) return 'cachorro';
  return null;
}

/**
 * IDs de vacunas ya usadas por un ítem (combinado o por componentes).
 * @param {object|null|undefined} item
 * @param {Set<string>} ids
 */
function addIdsVacunaItem(item, ids) {
  if (item?.ultima?.id != null) ids.add(String(item.ultima.id));
  for (const c of item?.componentes || []) {
    if (c?.ultima?.id != null) ids.add(String(c.ultima.id));
  }
}

/**
 * IDs de vacunas ya usadas por cualquier ítem colocado del esquema con estado.
 * @param {object|null|undefined} esquemaConEstadoObj
 * @returns {Set<string>}
 */
export function idsVacunasUsadasEnEsquema(esquemaConEstadoObj) {
  const ids = new Set();
  for (const it of esquemaConEstadoObj?.items || []) {
    addIdsVacunaItem(it, ids);
  }
  return ids;
}

function newItemId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * @param {Partial<{
 *   id?: string,
 *   orden?: number,
 *   grupo?: 'serie'|'esencial'|'opcional',
 *   nombre?: string,
 *   intervalo_dias?: number|null,
 *   frecuencia_meses?: number|null,
 *   nota?: string|null,
 *   activo?: boolean,
 * }>} partial
 */
export function createEsquemaItem(partial = {}) {
  return {
    id: partial.id || newItemId(),
    orden: Number.isFinite(partial.orden) ? partial.orden : 0,
    grupo: partial.grupo || 'serie',
    nombre: String(partial.nombre || '').trim() || 'Vacuna',
    intervalo_dias:
      partial.intervalo_dias == null || partial.intervalo_dias === ''
        ? null
        : Number(partial.intervalo_dias),
    frecuencia_meses:
      partial.frecuencia_meses == null || partial.frecuencia_meses === ''
        ? null
        : Number(partial.frecuencia_meses),
    nota: partial.nota ? String(partial.nota).trim() : null,
    activo: partial.activo !== false,
  };
}

export function sortItems(items) {
  return [...(items || [])]
    .map((it, i) => createEsquemaItem({ ...it, orden: it.orden ?? i }))
    .sort((a, b) => a.orden - b.orden)
    .map((it, i) => ({ ...it, orden: i }));
}

/** @param {string|null|undefined} especie */
export function normalizarEspecieEsquema(especie) {
  const e = String(especie || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  if (/gato|felin/.test(e)) return 'gato';
  if (/perro|canin|dog/.test(e)) return 'perro';
  return null;
}

/** @param {'cachorro'|'adulto'|string} etapa */
export function etiquetaEtapa(especie, etapa) {
  if (etapa === 'adulto') return 'Adultos';
  return normalizarEspecieEsquema(especie) === 'gato' ? 'Gatitos' : 'Cachorros';
}

function buildDefaultCachorroPerro() {
  return {
    especie: 'perro',
    etapa: 'cachorro',
    inicio_dias: 45,
    inicio_label: '45 días de vida',
    items: sortItems([
      createEsquemaItem({
        orden: 0,
        grupo: 'serie',
        nombre: 'Quíntuple',
        intervalo_dias: null,
        frecuencia_meses: null,
      }),
      createEsquemaItem({
        orden: 1,
        grupo: 'serie',
        nombre: 'Quíntuple',
        intervalo_dias: SERIE_VIGENCIA_DIAS,
        frecuencia_meses: null,
      }),
      createEsquemaItem({
        orden: 2,
        grupo: 'serie',
        nombre: 'Quíntuple',
        intervalo_dias: SERIE_VIGENCIA_DIAS,
        frecuencia_meses: null,
      }),
      createEsquemaItem({
        orden: 3,
        grupo: 'serie',
        nombre: 'Quíntuple + Antirrábica',
        intervalo_dias: SERIE_VIGENCIA_DIAS,
        frecuencia_meses: 12,
      }),
    ]),
  };
}

function buildDefaultAdultoPerro() {
  return {
    especie: 'perro',
    etapa: 'adulto',
    inicio_dias: null,
    inicio_label: null,
    items: sortItems([
      createEsquemaItem({
        orden: 0,
        grupo: 'esencial',
        nombre: 'Quíntuple',
        frecuencia_meses: 12,
      }),
      createEsquemaItem({
        orden: 1,
        grupo: 'esencial',
        nombre: 'Antirrábica',
        frecuencia_meses: 12,
      }),
      createEsquemaItem({
        orden: 2,
        grupo: 'opcional',
        nombre: 'Bordetella',
        frecuencia_meses: 12,
        nota: 'Solo a perros en guarderías, adiestramiento o exposiciones',
      }),
    ]),
  };
}

function buildDefaultCachorroGato() {
  return {
    especie: 'gato',
    etapa: 'cachorro',
    inicio_dias: 45,
    inicio_label: '45-60 días de vida',
    items: sortItems([
      createEsquemaItem({
        orden: 0,
        grupo: 'serie',
        nombre: 'Triple Felina',
        intervalo_dias: null,
        frecuencia_meses: null,
      }),
      createEsquemaItem({
        orden: 1,
        grupo: 'serie',
        nombre: 'Triple Felina + Leucemia Felina',
        intervalo_dias: SERIE_VIGENCIA_DIAS,
        frecuencia_meses: null,
      }),
      createEsquemaItem({
        orden: 2,
        grupo: 'serie',
        nombre: 'Triple Felina + Leucemia Felina + Antirrábica',
        intervalo_dias: SERIE_VIGENCIA_DIAS,
        frecuencia_meses: 12,
      }),
    ]),
  };
}

function buildDefaultAdultoGato() {
  return {
    especie: 'gato',
    etapa: 'adulto',
    inicio_dias: null,
    inicio_label: null,
    items: sortItems([
      createEsquemaItem({
        orden: 0,
        grupo: 'esencial',
        nombre: 'Triple Felina',
        frecuencia_meses: 12,
      }),
      createEsquemaItem({
        orden: 1,
        grupo: 'esencial',
        nombre: 'Leucemia Felina',
        frecuencia_meses: 12,
      }),
      createEsquemaItem({
        orden: 2,
        grupo: 'esencial',
        nombre: 'Antirrábica',
        frecuencia_meses: 12,
      }),
    ]),
  };
}

const DEFAULT_BUILDERS = {
  'perro:cachorro': buildDefaultCachorroPerro,
  'perro:adulto': buildDefaultAdultoPerro,
  'gato:cachorro': buildDefaultCachorroGato,
  'gato:adulto': buildDefaultAdultoGato,
};

/**
 * @param {string} especie
 * @param {'cachorro'|'adulto'} etapa
 */
export function getDefaultEsquema(especie, etapa) {
  const esp = normalizarEspecieEsquema(especie) || 'perro';
  const et = etapa === 'adulto' ? 'adulto' : 'cachorro';
  const builder = DEFAULT_BUILDERS[`${esp}:${et}`];
  const base = builder ? builder() : buildDefaultCachorroPerro();
  return {
    clinica_id: null,
    especie: base.especie,
    etapa: base.etapa,
    inicio_dias: base.inicio_dias,
    inicio_label: base.inicio_label,
    items: sortItems(base.items),
    es_default: true,
  };
}

/**
 * @param {unknown} row
 * @param {string} especie
 * @param {'cachorro'|'adulto'} etapa
 */
export function normalizeEsquemaRow(row, especie, etapa) {
  if (!row) return getDefaultEsquema(especie, etapa);
  return {
    id: row.id || null,
    clinica_id: row.clinica_id || null,
    especie: normalizarEspecieEsquema(row.especie) || normalizarEspecieEsquema(especie) || 'perro',
    etapa: row.etapa === 'adulto' ? 'adulto' : 'cachorro',
    inicio_dias:
      row.inicio_dias == null || row.inicio_dias === '' ? null : Number(row.inicio_dias),
    inicio_label: row.inicio_label ? String(row.inicio_label).trim() : null,
    items: sortItems(Array.isArray(row.items) ? row.items : []),
    actualizado_en: row.actualizado_en || null,
    es_default: false,
  };
}

/**
 * Partes de un nombre de ítem (compuestos unidos con +).
 * @param {string|null|undefined} nombre
 * @returns {string[]}
 */
export function partesNombreEsquemaItem(nombre) {
  return String(nombre || '')
    .split(/\s*\+\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * True si el ítem junta más de una vacuna.
 * @param {string|object|null|undefined} nombreOrItem
 */
export function esItemVacunasMultiples(nombreOrItem) {
  const nombre =
    nombreOrItem && typeof nombreOrItem === 'object'
      ? nombreOrItem.nombre
      : nombreOrItem;
  return partesNombreEsquemaItem(nombre).length > 1;
}

/**
 * Clave de matching del esquema. En nombres compuestos no colapsa
 * “Quíntuple + …” a solo Quíntuple.
 * @param {string|null|undefined} nombre
 */
export function claveEsquemaNombre(nombre) {
  const raw = String(nombre || '').trim();
  if (!raw) return '';
  const parts = partesNombreEsquemaItem(raw);
  if (parts.length > 1) {
    return parts
      .map((p) => claveVacunaNombre(nombreVacunaCanonico(p)))
      .filter(Boolean)
      .join(' + ');
  }
  return claveVacunaNombre(nombreVacunaCanonico(raw)) || claveVacunaNombre(raw);
}

/**
 * Claves canónicas de un nombre de ítem (soporta compuestos con +).
 * @param {string} nombre
 * @returns {string[]}
 */
export function clavesNombreEsquemaItem(nombre) {
  const raw = String(nombre || '').trim();
  if (!raw) return [];
  const parts = partesNombreEsquemaItem(raw);
  const keys = parts.map((p) => claveVacunaNombre(nombreVacunaCanonico(p))).filter(Boolean);
  // También la clave del nombre completo (dosis compuesta guardada tal cual).
  const full = claveEsquemaNombre(raw);
  if (full && !keys.includes(full)) keys.push(full);
  return keys;
}

function fechaVacunaMs(v) {
  return new Date(v?.fecha || 0).getTime();
}

function sortVacunasAsc(list) {
  return [...(list || [])].sort((a, b) => fechaVacunaMs(a) - fechaVacunaMs(b));
}

function sortVacunasDesc(list) {
  return [...(list || [])].sort((a, b) => fechaVacunaMs(b) - fechaVacunaMs(a));
}

function registroMasReciente(registros) {
  const list = (registros || []).filter(Boolean);
  if (!list.length) return null;
  return sortVacunasDesc(list)[0];
}

/**
 * Arma componentes + última fecha a partir de matches por parte.
 * @param {string[]} parts
 * @param {Array} matches
 * @param {{ modo?: string }} [opts]
 */
function packMatchComponentes(parts, matches, opts = {}) {
  const componentes = parts.map((nombre, i) => ({
    nombre,
    ultima: matches[i] || null,
  }));
  const hallados = matches.filter(Boolean);
  const colocada = parts.length > 0 && hallados.length === parts.length;
  const parcial = hallados.length > 0 && !colocada;
  const ultima = registroMasReciente(hallados);
  return {
    ultima: colocada || parcial ? ultima : null,
    componentes: hallados.length ? componentes : parts.length > 1 ? componentes : null,
    colocada,
    parcial,
    modo: hallados.length
      ? opts.modo || (parts.length > 1 ? 'separado' : 'simple')
      : parts.length > 1
        ? null
        : 'simple',
  };
}

function packMatchSimple(ultima, parts, modo) {
  if (!ultima) {
    return {
      ultima: null,
      componentes: parts.length > 1 ? parts.map((nombre) => ({ nombre, ultima: null })) : null,
      colocada: false,
      parcial: false,
      modo: modo || (parts.length > 1 ? 'combinado' : 'simple'),
    };
  }
  const componentes =
    parts.length > 1
      ? parts.map((nombre) => ({ nombre, ultima }))
      : null;
  return {
    ultima,
    componentes,
    colocada: true,
    parcial: false,
    modo: modo || (parts.length > 1 ? 'combinado' : 'simple'),
  };
}

/**
 * @param {Array} historial
 * @param {{
 *   fechaMinima?: string|null,
 *   excludeIds?: Set<string>|null,
 *   excludeEtapa?: 'cachorro'|'adulto'|null,
 * }} [opts]
 */
function filtrarHistorial(historial, opts = {}) {
  const fechaMin = opts.fechaMinima ? String(opts.fechaMinima).slice(0, 10) : null;
  const exclude = opts.excludeIds || null;
  const excludeEtapa = opts.excludeEtapa || null;
  return (historial || []).filter((v) => {
    if (exclude && v?.id != null && exclude.has(String(v.id))) return false;
    if (excludeEtapa && etapaEsquemaDeVacuna(v) === excludeEtapa) return false;
    if (fechaMin) {
      const f = String(v?.fecha || '').slice(0, 10);
      if (!f || f < fechaMin) return false;
    }
    return true;
  });
}

function takeUnusedExacto(pool, used, nombre) {
  const fullKey = claveEsquemaNombre(nombre);
  if (!fullKey) return null;
  const rec =
    sortVacunasAsc(
      pool.filter(
        (v) =>
          v?.id != null &&
          !used.has(String(v.id)) &&
          claveEsquemaNombre(v.nombre) === fullKey,
      ),
    )[0] || null;
  if (rec?.id != null) used.add(String(rec.id));
  return rec;
}

function takeUnusedCanonico(pool, used, nombre) {
  const key = claveVacunaNombre(nombreVacunaCanonico(nombre));
  if (!key) return null;
  const rec =
    sortVacunasAsc(
      pool.filter(
        (v) =>
          v?.id != null &&
          !used.has(String(v.id)) &&
          claveVacunaNombre(v.nombre) === key,
      ),
    )[0] || null;
  if (rec?.id != null) used.add(String(rec.id));
  return rec;
}

/**
 * Asigna historial a la serie cachorro/gatito en orden.
 * Una dosis compuesta puede cubrirse con el nombre combinado o con un
 * registro por cada vacuna (fechas por separado).
 * @returns {Map<string, object>}
 */
function matchSerieHistorial(serieItems, historial, opts = {}) {
  const pool = filtrarHistorial(historial, opts);
  const used = new Set();
  const out = new Map();

  for (const item of serieItems || []) {
    const parts = partesNombreEsquemaItem(item.nombre);
    const exact = takeUnusedExacto(pool, used, item.nombre);
    if (exact) {
      out.set(item.id, packMatchSimple(exact, parts, parts.length > 1 ? 'combinado' : 'simple'));
      continue;
    }

    if (parts.length <= 1) {
      const canon = takeUnusedCanonico(pool, used, item.nombre);
      out.set(item.id, packMatchSimple(canon, parts, 'simple'));
      continue;
    }

    const matches = parts.map((part) => {
      return (
        takeUnusedExacto(pool, used, part) ||
        takeUnusedCanonico(pool, used, part)
      );
    });
    out.set(item.id, packMatchComponentes(parts, matches, { modo: 'separado' }));
  }

  return out;
}

/**
 * Match para ítems adulto (esencial/opcional): nombre exacto o, si es
 * compuesto, última de cada componente. Permite carga parcial.
 * @param {{ excludeIds?: Set<string>|null, excludeEtapa?: string|null }} [opts]
 */
function matchAdultoConComponentes(item, historial, ocurrenciaIndex, opts = {}) {
  const pool = filtrarHistorial(historial, opts);
  const parts = partesNombreEsquemaItem(item.nombre);
  const fullKey = claveEsquemaNombre(item.nombre);
  if (!fullKey && !String(item.nombre || '').trim()) {
    return packMatchSimple(null, parts, 'simple');
  }

  const exactos = sortVacunasAsc(
    pool.filter((v) => claveEsquemaNombre(v.nombre) === fullKey),
  );
  if (exactos.length) {
    return packMatchSimple(
      exactos[ocurrenciaIndex] || null,
      parts,
      parts.length > 1 ? 'combinado' : 'simple',
    );
  }

  if (parts.length <= 1) {
    const key = claveVacunaNombre(nombreVacunaCanonico(item.nombre));
    const lista = sortVacunasAsc(
      pool.filter((v) => claveVacunaNombre(v.nombre) === key),
    );
    return packMatchSimple(lista[ocurrenciaIndex] || null, parts, 'simple');
  }

  const matches = parts.map((part) => {
    const key = claveVacunaNombre(nombreVacunaCanonico(part));
    return sortVacunasDesc(pool.filter((v) => claveVacunaNombre(v.nombre) === key))[0] || null;
  });
  return packMatchComponentes(parts, matches, { modo: 'separado' });
}

/**
 * @param {string|null|undefined} fecha
 * @param {number|null|undefined} meses
 */
export function proximaFechaDesdeMeses(fecha, meses) {
  if (!fecha) return null;
  const m = Number(meses);
  if (!Number.isFinite(m) || m <= 0) return proximaFechaDesdeAplicacion(fecha);
  const aplicada = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(aplicada.getTime())) return null;
  aplicada.setMonth(aplicada.getMonth() + Math.round(m));
  return aplicada.toISOString().slice(0, 10);
}

/**
 * Items de serie ordenados y activos.
 * @param {object|null|undefined} esquema
 */
export function itemsSerieEsquema(esquema) {
  return sortItems(esquema?.items || []).filter(
    (it) => it.activo !== false && it.grupo === 'serie',
  );
}

/**
 * Vigencia de una dosis de serie:
 * - intermedias → intervalo hasta la siguiente (default 21 días)
 * - última → frecuencia_meses (puente a adultos)
 * @param {Array} serie
 * @param {number} index
 * @returns {{ tipo: 'dias'|'meses', valor: number, label: string }}
 */
export function vigenciaSerieItem(serie, index) {
  const i = Number(index);
  const items = serie || [];
  const esUltima = Number.isFinite(i) && i >= 0 && i === items.length - 1;
  if (esUltima) {
    const meses = Number(items[i]?.frecuencia_meses);
    const valor = Number.isFinite(meses) && meses > 0 ? meses : 12;
    return {
      tipo: 'meses',
      valor,
      label:
        valor === 12
          ? 'Anual (12 meses)'
          : valor === 1
            ? '1 mes'
            : `${valor} meses`,
    };
  }
  const next = items[i + 1];
  const gap = Number(next?.intervalo_dias);
  const valor = Number.isFinite(gap) && gap > 0 ? gap : SERIE_VIGENCIA_DIAS;
  return {
    tipo: 'dias',
    valor,
    label: `${valor} días`,
  };
}

/**
 * IDs de vacunas del historial ya usadas por la serie cachorro/gatito.
 * @param {object|null|undefined} esquemaCachorroConEstado
 * @returns {Set<string>}
 */
export function idsVacunasUsadasEnSerie(esquemaCachorroConEstado) {
  const ids = new Set();
  for (const it of esquemaCachorroConEstado?.items || []) {
    if (it?.grupo !== 'serie') continue;
    addIdsVacunaItem(it, ids);
  }
  return ids;
}

/**
 * @param {object} esquema
 * @param {Array} vacunasHistorial
 * @param {{
 *   fechaPuenteAdulto?: string|null,
 *   excludeVacunaIds?: Set<string>|string[]|null,
 *   excludeEtapa?: 'cachorro'|'adulto'|null,
 * }} [opts]
 *   fechaPuenteAdulto: hint de “próxima” en adultos pendientes (serie cerrada).
 *   excludeVacunaIds: no reutilizar colocaciones ya usadas en la otra etapa.
 *   excludeEtapa: ignorar vacunas etiquetadas de la otra etapa.
 */
export function esquemaConEstado(esquema, vacunasHistorial = [], opts = {}) {
  const items = sortItems(esquema?.items || []).filter((it) => it.activo !== false);
  const serieIds = new Set(
    items.filter((it) => it.grupo === 'serie').map((it) => it.id),
  );
  const serieOrden = items.filter((it) => it.grupo === 'serie');
  const ocurrenciasPorClave = new Map();
  const fechaPuente = opts.fechaPuenteAdulto
    ? String(opts.fechaPuenteAdulto).slice(0, 10)
    : null;
  const excludeIds = opts.excludeVacunaIds
    ? opts.excludeVacunaIds instanceof Set
      ? opts.excludeVacunaIds
      : new Set([...(opts.excludeVacunaIds || [])].map(String))
    : null;
  const excludeEtapa = opts.excludeEtapa || null;

  // Adultos pueden cargarse aunque la serie cachorro esté vacía: no bloquear con
  // fecha mínima imposible. Las dosis de la otra etapa se excluyen por id/tag.
  const matchOpts = {
    excludeIds,
    excludeEtapa,
  };
  const serieMatches = matchSerieHistorial(serieOrden, vacunasHistorial, matchOpts);

  const conEstado = items.map((item, index) => {
    const fullKey = claveEsquemaNombre(item.nombre) || `item-${item.id}`;
    const occ = ocurrenciasPorClave.get(fullKey) || 0;
    ocurrenciasPorClave.set(fullKey, occ + 1);

    const matched =
      item.grupo === 'serie'
        ? serieMatches.get(item.id) || packMatchSimple(null, partesNombreEsquemaItem(item.nombre))
        : matchAdultoConComponentes(item, vacunasHistorial, occ, matchOpts);
    const ultima = matched.colocada || matched.parcial ? matched.ultima : null;
    const colocada = Boolean(matched.colocada);
    const parcial = Boolean(matched.parcial);
    const serieIndex =
      item.grupo === 'serie' ? serieOrden.findIndex((it) => it.id === item.id) : -1;
    let vencimiento = null;
    let vencida = false;
    if (colocada && ultima) {
      if (item.grupo === 'serie' && serieIndex >= 0) {
        // Intervalo a la siguiente dosis (o puente anual en la última).
        // No marca "vencida": la dosis colocada queda al día; el vencimiento
        // se refleja como fecha esperada en la dosis pendiente siguiente.
        vencimiento =
          ultima.proxima_fecha ||
          proximaFechaParaItem(item, ultima.fecha, {
            serie: serieOrden,
            index: serieIndex,
          });
        vencida = false;
      } else if (item.frecuencia_meses) {
        vencimiento =
          ultima.proxima_fecha ||
          proximaFechaDesdeMeses(ultima.fecha, item.frecuencia_meses);
        if (vencimiento) {
          vencida = esVacunaVencida({
            fecha: ultima.fecha,
            proxima_fecha: vencimiento,
          });
        }
      } else {
        vencimiento = fechaVencimientoVacuna(ultima);
        if (vencimiento) {
          vencida = esVacunaVencida({
            fecha: ultima.fecha,
            proxima_fecha: vencimiento,
          });
        }
      }
    }

    // Fecha esperada (mostrar "vence" acá, no en la dosis anterior).
    let fechaEsperada = null;
    if (
      !colocada &&
      !parcial &&
      (item.grupo === 'esencial' || item.grupo === 'opcional') &&
      fechaPuente
    ) {
      fechaEsperada = fechaPuente;
    }

    const labelDosis =
      item.grupo === 'serie' && serieIndex >= 0
        ? `${serieIndex + 1}ª Dosis: ${item.nombre}`
        : item.nombre;

    return {
      ...item,
      label: labelDosis,
      ultima: ultima || null,
      componentes: matched.componentes || null,
      modoColocacion: matched.modo || null,
      colocada,
      parcial,
      vencimiento,
      fechaEsperada,
      vencida,
      estado: parcial ? 'parcial' : !colocada ? 'pendiente' : vencida ? 'vencida' : 'al_dia',
      _serieIndex: serieIndex >= 0 ? serieIndex : index,
      _enSerie: serieIds.has(item.id),
    };
  });

  // Segunda pasada: fecha esperada de dosis serie = fecha anterior + intervalo.
  const serieEstado = conEstado.filter((it) => it.grupo === 'serie');
  for (let i = 1; i < serieEstado.length; i += 1) {
    const item = serieEstado[i];
    if (item.colocada) continue;
    const prev = serieEstado[i - 1];
    if (!prev?.colocada || !prev.ultima?.fecha) continue;
    const gap = Number(item.intervalo_dias);
    const days = Number.isFinite(gap) && gap > 0 ? gap : SERIE_VIGENCIA_DIAS;
    item.fechaEsperada = addDaysISO(String(prev.ultima.fecha).slice(0, 10), days);
  }

  const activos = conEstado;
  const hayColocadas = activos.some((i) => i.colocada || i.parcial);
  const hayVencidas = activos.some((i) => i.vencida);
  const hayPendientes = activos.some((i) => !i.colocada);

  return {
    ...esquema,
    items: conEstado,
    resumen: {
      hayColocadas,
      hayVencidas,
      hayPendientes,
      alDia: hayColocadas && !hayVencidas,
    },
  };
}

/**
 * Fecha de refuerzo adulto = última dosis de la serie cachorro + 1 año.
 * @param {object} esquemaCachorroConEstado
 */
export function fechaPuenteAdultoDesdeSerie(esquemaCachorroConEstado) {
  const serie = (esquemaCachorroConEstado?.items || []).filter(
    (it) => it.grupo === 'serie' && it.activo !== false,
  );
  if (!serie.length) return null;
  const ultimaDosis = serie[serie.length - 1];
  if (!ultimaDosis?.colocada || !ultimaDosis.ultima?.fecha) return null;
  const meses = Number(ultimaDosis.frecuencia_meses) || 12;
  return proximaFechaDesdeMeses(ultimaDosis.ultima.fecha, meses);
}

/**
 * Días de vida acumulados por dosis (para mostrar en timeline).
 * @param {object} esquema
 */
export function diasVidaPorDosis(esquema) {
  const inicio = Number(esquema?.inicio_dias);
  let acc = Number.isFinite(inicio) ? inicio : null;
  const map = new Map();
  const serie = sortItems(esquema?.items || []).filter(
    (it) => it.activo !== false && it.grupo === 'serie',
  );
  serie.forEach((item, i) => {
    if (i === 0) {
      map.set(item.id, acc);
      return;
    }
    const gap = Number(item.intervalo_dias);
    if (acc != null && Number.isFinite(gap)) {
      acc += gap;
      map.set(item.id, acc);
    } else {
      map.set(item.id, null);
    }
  });
  return map;
}

/**
 * Resuelve clínica cuyo esquema debe ver el tutor.
 * @param {{
 *   mascota?: { clinica_cabecera_id?: string|null },
 *   tutor?: { clinica_preferida_id?: string|null },
 *   pacientesVinculados?: Array<{ clinica_id?: string|null, creado_en?: string|null, actualizado_en?: string|null }>,
 * }} opts
 */
export function resolveClinicaIdParaEsquema({
  mascota,
  tutor,
  pacientesVinculados = [],
} = {}) {
  const links = (pacientesVinculados || []).filter((p) => p?.clinica_id);
  const linkIds = new Set(links.map((p) => String(p.clinica_id)));

  const cabecera = mascota?.clinica_cabecera_id
    ? String(mascota.clinica_cabecera_id)
    : null;
  if (cabecera && (linkIds.size === 0 || linkIds.has(cabecera))) {
    return cabecera;
  }

  const preferida = tutor?.clinica_preferida_id
    ? String(tutor.clinica_preferida_id)
    : null;
  if (preferida && linkIds.has(preferida)) return preferida;

  if (links.length) {
    const sorted = [...links].sort((a, b) => {
      const ta = new Date(a.actualizado_en || a.creado_en || 0).getTime();
      const tb = new Date(b.actualizado_en || b.creado_en || 0).getTime();
      return tb - ta;
    });
    return String(sorted[0].clinica_id);
  }

  // Cabecera aunque no haya paciente formal (referencia).
  if (cabecera) return cabecera;
  return null;
}

const ESQUEMA_SELECT =
  'id, clinica_id, especie, etapa, inicio_dias, inicio_label, items, actualizado_en';

/**
 * @param {string} clinicaId
 * @param {string} especie
 * @returns {Promise<{ cachorro: object, adulto: object, clinica_id: string|null }>}
 */
export async function cargarEsquemaClinica(clinicaId, especie) {
  const esp = normalizarEspecieEsquema(especie) || 'perro';
  if (!clinicaId) {
    return {
      clinica_id: null,
      cachorro: getDefaultEsquema(esp, 'cachorro'),
      adulto: getDefaultEsquema(esp, 'adulto'),
    };
  }

  const { data, error } = await supabase
    .from('clinica_esquema_vacunacion')
    .select(ESQUEMA_SELECT)
    .eq('clinica_id', clinicaId)
    .eq('especie', esp);

  if (error) {
    if (/schema cache|does not exist|clinica_esquema_vacunacion/i.test(error.message || '')) {
      return {
        clinica_id: clinicaId,
        cachorro: getDefaultEsquema(esp, 'cachorro'),
        adulto: getDefaultEsquema(esp, 'adulto'),
        schemaMissing: true,
      };
    }
    throw error;
  }

  const byEtapa = new Map((data || []).map((r) => [r.etapa, r]));
  return {
    clinica_id: clinicaId,
    cachorro: normalizeEsquemaRow(byEtapa.get('cachorro'), esp, 'cachorro'),
    adulto: normalizeEsquemaRow(byEtapa.get('adulto'), esp, 'adulto'),
  };
}

/**
 * @param {string} clinicaId
 * @param {string} especie
 * @param {'cachorro'|'adulto'} etapa
 */
export async function obtenerEsquemaVacunacion(clinicaId, especie, etapa) {
  const pack = await cargarEsquemaClinica(clinicaId, especie);
  return etapa === 'adulto' ? pack.adulto : pack.cachorro;
}

/**
 * Upsert de una etapa. items debe venir ya normalizado.
 * @param {string} clinicaId
 * @param {{
 *   especie: string,
 *   etapa: 'cachorro'|'adulto',
 *   inicio_dias?: number|null,
 *   inicio_label?: string|null,
 *   items: Array,
 * }} payload
 */
export async function guardarEsquemaVacunacion(clinicaId, payload) {
  if (!clinicaId) throw new Error('Falta la clínica.');
  const esp = normalizarEspecieEsquema(payload.especie);
  if (!esp) throw new Error('Especie inválida.');
  const etapa = payload.etapa === 'adulto' ? 'adulto' : 'cachorro';
  const itemsRaw = sortItems(payload.items || []);
  const items =
    etapa === 'cachorro' ? normalizarVigenciaSerieItems(itemsRaw) : itemsRaw;

  const row = {
    clinica_id: clinicaId,
    especie: esp,
    etapa,
    inicio_dias:
      payload.inicio_dias == null || payload.inicio_dias === ''
        ? null
        : Number(payload.inicio_dias),
    inicio_label: payload.inicio_label ? String(payload.inicio_label).trim() : null,
    items,
    actualizado_en: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('clinica_esquema_vacunacion')
    .upsert(row, { onConflict: 'clinica_id,especie,etapa' })
    .select(ESQUEMA_SELECT)
    .single();

  if (error) {
    if (/schema cache|does not exist|clinica_esquema_vacunacion/i.test(error.message || '')) {
      throw new Error(
        'Falta el esquema de vacunación. Ejecutá supabase/chapitas/84_clinica_esquema_vacunacion.sql en Supabase.',
      );
    }
    throw error;
  }
  return normalizeEsquemaRow(data, esp, etapa);
}

/**
 * Asegura regla de serie: intermedias sin meses (vigencia = intervalo siguiente);
 * última con frecuencia_meses (default 12). Intervalos faltantes → 21 días.
 * @param {Array} items
 */
export function normalizarVigenciaSerieItems(items) {
  const sorted = sortItems(items || []);
  const serie = sorted.filter((it) => it.grupo === 'serie');
  const otros = sorted.filter((it) => it.grupo !== 'serie');
  const serieNorm = serie.map((it, i) => {
    const esUltima = i === serie.length - 1;
    const esPrimera = i === 0;
    let intervalo = it.intervalo_dias;
    if (!esPrimera) {
      const gap = Number(intervalo);
      intervalo = Number.isFinite(gap) && gap > 0 ? gap : SERIE_VIGENCIA_DIAS;
    } else {
      intervalo = null;
    }
    let frecuencia = it.frecuencia_meses;
    if (esUltima) {
      const m = Number(frecuencia);
      frecuencia = Number.isFinite(m) && m > 0 ? m : 12;
    } else {
      frecuencia = null;
    }
    return createEsquemaItem({
      ...it,
      intervalo_dias: intervalo,
      frecuencia_meses: frecuencia,
      orden: i,
    });
  });
  return sortItems([...serieNorm, ...otros]);
}

/**
 * Forma persistible del pack (sin ids de fila de clínica).
 * @param {{ cachorro?: object, adulto?: object, clinica_id?: string|null }} pack
 * @param {string} [especie]
 */
export function packToSnapshot(pack, especie) {
  const esp =
    normalizarEspecieEsquema(especie) ||
    normalizarEspecieEsquema(pack?.cachorro?.especie) ||
    normalizarEspecieEsquema(pack?.adulto?.especie) ||
    'perro';
  const sliceEtapa = (etapaObj, etapa) => {
    const base = etapaObj || getDefaultEsquema(esp, etapa);
    return {
      inicio_dias:
        base.inicio_dias == null || base.inicio_dias === ''
          ? null
          : Number(base.inicio_dias),
      inicio_label: base.inicio_label ? String(base.inicio_label).trim() : null,
      items: sortItems(base.items || []).map((it) =>
        createEsquemaItem({
          id: it.id,
          orden: it.orden,
          grupo: it.grupo,
          nombre: it.nombre,
          intervalo_dias: it.intervalo_dias,
          frecuencia_meses: it.frecuencia_meses,
          nota: it.nota,
          activo: it.activo,
        }),
      ),
    };
  };
  return {
    especie: esp,
    congelado_en: new Date().toISOString(),
    cachorro: sliceEtapa(pack?.cachorro, 'cachorro'),
    adulto: sliceEtapa(pack?.adulto, 'adulto'),
  };
}

/**
 * @param {unknown} snap
 * @param {string} [especieFallback]
 * @param {string|null} [clinicaId]
 * @returns {{ clinica_id: string|null, cachorro: object, adulto: object, from_snapshot: true }|null}
 */
export function snapshotToPack(snap, especieFallback, clinicaId = null) {
  if (!snap || typeof snap !== 'object') return null;
  const esp =
    normalizarEspecieEsquema(snap.especie) ||
    normalizarEspecieEsquema(especieFallback) ||
    'perro';
  const asRow = (parte, etapa) => {
    if (!parte || typeof parte !== 'object') return null;
    return {
      clinica_id: clinicaId,
      especie: esp,
      etapa,
      inicio_dias: parte.inicio_dias,
      inicio_label: parte.inicio_label,
      items: Array.isArray(parte.items) ? parte.items : [],
      actualizado_en: snap.congelado_en || null,
    };
  };
  return {
    clinica_id: clinicaId,
    cachorro: normalizeEsquemaRow(asRow(snap.cachorro, 'cachorro'), esp, 'cachorro'),
    adulto: normalizeEsquemaRow(asRow(snap.adulto, 'adulto'), esp, 'adulto'),
    from_snapshot: true,
  };
}

/**
 * Persiste el snapshot en el paciente. Ignora si falta la columna (migración no corrida).
 * @param {string} pacienteId
 * @param {{ cachorro?: object, adulto?: object }} pack
 * @param {string} [especie]
 */
export async function congelarEsquemaPaciente(pacienteId, pack, especie) {
  if (!pacienteId || !pack) return false;
  const snapshot = packToSnapshot(pack, especie);
  const { error } = await supabase
    .from('clinica_pacientes')
    .update({ esquema_vacunacion: snapshot })
    .eq('id', pacienteId);
  if (error) {
    if (/esquema_vacunacion|schema cache|does not exist/i.test(error.message || '')) {
      return false;
    }
    throw error;
  }
  return true;
}

/**
 * Antes de cambiar el default de la clínica, congela el plan vigente en pacientes
 * de esa especie que aún no tienen snapshot (así el cambio no les afecta).
 * @param {string} clinicaId
 * @param {string} especie
 * @param {{ cachorro?: object, adulto?: object }} packVigente
 */
export async function congelarEsquemasPacientesSinSnapshot(
  clinicaId,
  especie,
  packVigente,
) {
  if (!clinicaId || !packVigente) return 0;
  const esp = normalizarEspecieEsquema(especie) || 'perro';
  const snapshot = packToSnapshot(packVigente, esp);

  const { data, error } = await supabase
    .from('clinica_pacientes')
    .select('id, especie')
    .eq('clinica_id', clinicaId)
    .is('esquema_vacunacion', null);

  if (error) {
    if (/esquema_vacunacion|schema cache|does not exist/i.test(error.message || '')) {
      return 0;
    }
    throw error;
  }

  const ids = (data || [])
    .filter((p) => (normalizarEspecieEsquema(p.especie) || 'perro') === esp)
    .map((p) => String(p.id));
  if (!ids.length) return 0;

  let updated = 0;
  const chunkSize = 80;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const { error: updErr } = await supabase
      .from('clinica_pacientes')
      .update({ esquema_vacunacion: snapshot })
      .in('id', chunk)
      .is('esquema_vacunacion', null);
    if (updErr) {
      if (/esquema_vacunacion|schema cache|does not exist/i.test(updErr.message || '')) {
        return updated;
      }
      throw updErr;
    }
    updated += chunk.length;
  }
  return updated;
}

/**
 * Carga el esquema del carnet: snapshot del paciente si existe; si no, el de la
 * clínica y lo congela (lazy) para que futuros cambios de config no lo alteren.
 * @param {{
 *   clinicaId?: string|null,
 *   pacienteId?: string|null,
 *   especie?: string|null,
 * }} opts
 */
export async function cargarEsquemaParaMascota({
  clinicaId = null,
  pacienteId = null,
  especie = null,
} = {}) {
  const esp = normalizarEspecieEsquema(especie) || 'perro';

  if (pacienteId) {
    const { data, error } = await supabase
      .from('clinica_pacientes')
      .select('id, clinica_id, especie, esquema_vacunacion')
      .eq('id', pacienteId)
      .maybeSingle();

    if (error) {
      if (!/esquema_vacunacion|schema cache|does not exist/i.test(error.message || '')) {
        throw error;
      }
    } else if (data?.esquema_vacunacion) {
      const pack = snapshotToPack(
        data.esquema_vacunacion,
        data.especie || esp,
        data.clinica_id || clinicaId,
      );
      if (pack) return pack;
    } else if (data?.id) {
      const live = await cargarEsquemaClinica(
        clinicaId || data.clinica_id,
        data.especie || esp,
      );
      await congelarEsquemaPaciente(data.id, live, data.especie || esp);
      return { ...live, from_snapshot: false };
    }
  }

  return cargarEsquemaClinica(clinicaId, esp);
}

/**
 * Alta de paciente: copia el plan vigente de la clínica como snapshot.
 * @param {string} pacienteId
 * @param {string} clinicaId
 * @param {string} especie
 */
export async function adjuntarEsquemaAlCrearPaciente(
  pacienteId,
  clinicaId,
  especie,
) {
  if (!pacienteId || !clinicaId) return;
  try {
    const pack = await cargarEsquemaClinica(clinicaId, especie);
    await congelarEsquemaPaciente(pacienteId, pack, especie);
  } catch (err) {
    console.warn('No se pudo congelar el esquema del paciente nuevo:', err);
  }
}

/**
 * Guarda cachorro + adulto de una especie.
 * Antes congela el plan anterior en pacientes sin snapshot de esa especie.
 */
export async function guardarEsquemasEspecie(clinicaId, especie, { cachorro, adulto }) {
  const packPrevio = await cargarEsquemaClinica(clinicaId, especie);
  await congelarEsquemasPacientesSinSnapshot(clinicaId, especie, packPrevio);

  const [c, a] = await Promise.all([
    guardarEsquemaVacunacion(clinicaId, {
      especie,
      etapa: 'cachorro',
      inicio_dias: cachorro?.inicio_dias,
      inicio_label: cachorro?.inicio_label,
      items: normalizarVigenciaSerieItems(cachorro?.items || []),
    }),
    guardarEsquemaVacunacion(clinicaId, {
      especie,
      etapa: 'adulto',
      inicio_dias: adulto?.inicio_dias,
      inicio_label: adulto?.inicio_label,
      items: adulto?.items || [],
    }),
  ]);
  return { cachorro: c, adulto: a };
}

/**
 * Próxima fecha según el ítem.
 * En serie cachorro: intermedias = +intervalo siguiente (21 d); última = +meses.
 * @param {object} item
 * @param {string} fechaAplicacion
 * @param {{ serie?: Array, index?: number, esUltimaSerie?: boolean, siguienteIntervaloDias?: number|null }} [opts]
 */
export function proximaFechaParaItem(item, fechaAplicacion, opts = {}) {
  const fecha = String(fechaAplicacion || '').slice(0, 10);
  if (!fecha) return null;

  if (item?.grupo === 'serie') {
    let esUltima = opts.esUltimaSerie;
    let siguienteGap = opts.siguienteIntervaloDias;
    if (Array.isArray(opts.serie) && Number.isFinite(opts.index)) {
      const vig = vigenciaSerieItem(opts.serie, opts.index);
      if (vig.tipo === 'dias') {
        return addDaysISO(fecha, vig.valor);
      }
      return proximaFechaDesdeMeses(fecha, vig.valor);
    }
    if (esUltima === false) {
      const gap = Number(siguienteGap);
      return addDaysISO(
        fecha,
        Number.isFinite(gap) && gap > 0 ? gap : SERIE_VIGENCIA_DIAS,
      );
    }
    if (esUltima === true) {
      const meses = Number(item.frecuencia_meses);
      return proximaFechaDesdeMeses(
        fecha,
        Number.isFinite(meses) && meses > 0 ? meses : 12,
      );
    }
  }

  if (item?.frecuencia_meses) {
    return proximaFechaDesdeMeses(fecha, item.frecuencia_meses);
  }
  return proximaFechaDesdeAplicacion(fecha) || null;
}

/** YYYY-MM-DD de hoy (local). */
export function hoyISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Suma días a YYYY-MM-DD sin corrimiento por UTC.
 * @param {string} fechaISO
 * @param {number} days
 */
export function addDaysISO(fechaISO, days) {
  const raw = String(fechaISO || '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + Number(days || 0));
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

/**
 * True si alguna dosis posterior de la serie ya está colocada
 * (no se puede modificar una dosis anterior en ese caso).
 * @param {Array} itemsSerie
 * @param {number} index
 */
export function serieTieneDosisPosteriorColocada(itemsSerie, index) {
  const serie = itemsSerie || [];
  for (let i = Number(index) + 1; i < serie.length; i += 1) {
    if (serie[i]?.colocada) return true;
  }
  return false;
}

/**
 * Fecha mínima permitida para la dosis en `index` (= fecha de la dosis previa).
 * @param {Array} itemsSerie
 * @param {number} index
 * @returns {string|null} YYYY-MM-DD
 */
export function fechaMinimaDosisSerie(itemsSerie, index) {
  const i = Number(index);
  if (!Number.isFinite(i) || i <= 0) return null;
  const prev = (itemsSerie || [])[i - 1];
  if (!prev?.colocada || !prev.ultima?.fecha) return null;
  return String(prev.ultima.fecha).slice(0, 10);
}

/**
 * Reglas de edición secuencial en la serie de cachorro.
 * @returns {{ ok: boolean, motivo?: string, minFecha?: string|null }}
 */
export function reglaEdicionDosisSerie(itemsSerie, index) {
  const serie = itemsSerie || [];
  const i = Number(index);
  if (!Number.isFinite(i) || i < 0 || i >= serie.length) {
    return { ok: false, motivo: "Dosis fuera de la serie." };
  }
  if (serieTieneDosisPosteriorColocada(serie, i)) {
    return {
      ok: false,
      motivo: "No se puede modificar: ya hay una dosis posterior colocada.",
    };
  }
  if (i > 0 && !serie[i - 1]?.colocada) {
    return {
      ok: false,
      motivo: "Primero registrá la dosis anterior.",
    };
  }
  const minFecha = fechaMinimaDosisSerie(serie, i);
  return { ok: true, minFecha };
}

/**
 * A partir de la dosis `fromIndex` con fecha `fechaBase`, calcula fechas
 * de las dosis siguientes de la serie según `intervalo_dias`.
 * @param {Array} itemsSerie items grupo serie (ya con estado)
 * @param {number} fromIndex
 * @param {string} fechaBase YYYY-MM-DD
 * @returns {Array<{ item: object, fecha: string, proxima_fecha: string|null }>}
 */
export function cascadaFechasSerie(itemsSerie, fromIndex, fechaBase) {
  const serie = (itemsSerie || []).filter((it) => it.grupo === 'serie' || !it.grupo);
  const out = [];
  let cursor = String(fechaBase || '').slice(0, 10);
  if (!cursor) return out;

  for (let i = fromIndex + 1; i < serie.length; i += 1) {
    const item = serie[i];
    const gap = Number(item.intervalo_dias);
    const days = Number.isFinite(gap) && gap > 0 ? gap : SERIE_VIGENCIA_DIAS;
    cursor = addDaysISO(cursor, days);
    if (!cursor) break;
    out.push({
      item,
      fecha: cursor,
      proxima_fecha: proximaFechaParaItem(item, cursor, {
        serie,
        index: i,
      }),
    });
  }
  return out;
}

export { VACUNA_VIGENCIA_DIAS };
