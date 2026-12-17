/** Vigencia estándar: 90 días desde la fecha de aplicación. */
export const DESPARASITACION_VIGENCIA_DIAS = 90;

/** Tipos de desparasitación (persistidos en columna `tipo`). */
export const DESPARASITACION_TIPOS = [
  { id: "interna", label: "Interna" },
  { id: "externa", label: "Externa" },
  { id: "ambas", label: "Ambas" },
];

/** @deprecated Preferir DESPARASITACION_TIPOS; se mantiene para el catálogo de perfil. */
export const DESPARASITACIONES_CATALOGO = DESPARASITACION_TIPOS.map((t) => t.label);

/**
 * Vigencia efectiva (días) para una mascota/paciente.
 * @param {{ vigenciaDias?: number|null, mascota?: { desparasitacion_vigencia_dias?: number|null }, paciente?: { desparasitacion_vigencia_dias?: number|null } }} [opts]
 */
export function vigenciaDesparasitacionDias(opts = {}) {
  const candidates = [
    opts.vigenciaDias,
    opts.mascota?.desparasitacion_vigencia_dias,
    opts.paciente?.desparasitacion_vigencia_dias,
  ];
  for (const raw of candidates) {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 1 && n <= 730) return Math.round(n);
  }
  return DESPARASITACION_VIGENCIA_DIAS;
}

export function etiquetaTipoDesparasitacion(tipo) {
  const id = normalizarTipoDesparasitacion(tipo);
  return DESPARASITACION_TIPOS.find((t) => t.id === id)?.label || "";
}

/**
 * Normaliza texto libre / legacy a id de tipo.
 * @param {string|null|undefined} value
 * @returns {"interna"|"externa"|"ambas"|null}
 */
export function normalizarTipoDesparasitacion(value) {
  const raw = String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (!raw) return null;
  if (raw === "interna") return "interna";
  if (raw === "externa") return "externa";
  if (raw === "ambas" || raw === "interna y externa" || raw === "interna/externa") {
    return "ambas";
  }
  return null;
}

/** Tipo efectivo de un registro (columna tipo o producto legacy del catálogo). */
export function tipoDeDesparasitacion(row) {
  return (
    normalizarTipoDesparasitacion(row?.tipo) ||
    normalizarTipoDesparasitacion(row?.producto) ||
    null
  );
}

/**
 * @param {string|null|undefined} fecha YYYY-MM-DD
 * @param {number} [dias] vigencia; default global 90
 */
export function proximaFechaDesparasitacion(
  fecha,
  dias = DESPARASITACION_VIGENCIA_DIAS,
) {
  if (!fecha) return null;
  const aplicada = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(aplicada.getTime())) return null;
  const n = Number(dias);
  const add =
    Number.isFinite(n) && n >= 1 && n <= 730
      ? Math.round(n)
      : DESPARASITACION_VIGENCIA_DIAS;
  aplicada.setDate(aplicada.getDate() + add);
  return aplicada.toISOString().slice(0, 10);
}

/**
 * @param {{ fecha?: string|null, proxima_fecha?: string|null }} row
 * @param {number} [diasFallback]
 */
export function fechaVencimientoDesparasitacion(row, diasFallback) {
  if (row?.proxima_fecha) return String(row.proxima_fecha).slice(0, 10);
  return proximaFechaDesparasitacion(row?.fecha, diasFallback);
}

/**
 * @param {{ fecha?: string|null, proxima_fecha?: string|null }} row
 * @param {Date} [hoy]
 */
export function esDesparasitacionVencida(row, hoy = new Date()) {
  const vencimiento = fechaVencimientoDesparasitacion(row);
  if (!vencimiento) return false;
  const limite = new Date(`${vencimiento}T12:00:00`);
  if (Number.isNaN(limite.getTime())) return false;
  const ref = new Date(hoy);
  ref.setHours(12, 0, 0, 0);
  return ref > limite;
}

function keyProducto(producto) {
  return String(producto || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Catálogo por tipo (interna / externa / ambas) + productos fuera de catálogo.
 * @param {Array<{ id: string, producto?: string|null, tipo?: string|null, fecha?: string|null, proxima_fecha?: string|null }>} registros
 */
export function catalogoDesparasitacionesConEstado(registros = []) {
  const byTipo = new Map();
  const extras = [];

  for (const d of registros || []) {
    const tipo = tipoDeDesparasitacion(d);
    if (tipo) {
      const prev = byTipo.get(tipo);
      if (!prev || new Date(d.fecha || 0) > new Date(prev.fecha || 0)) {
        byTipo.set(tipo, d);
      }
      continue;
    }
    extras.push(d);
  }

  const byProductoExtra = new Map();
  for (const d of extras) {
    const key = keyProducto(d.producto);
    if (!key) continue;
    // Saltar si el producto era solo el label del catálogo sin tipo.
    if (DESPARASITACION_TIPOS.some((t) => keyProducto(t.label) === key)) continue;
    const prev = byProductoExtra.get(key);
    if (!prev || new Date(d.fecha || 0) > new Date(prev.fecha || 0)) {
      byProductoExtra.set(key, d);
    }
  }

  const filas = DESPARASITACION_TIPOS.map((t) => {
    const ultima = byTipo.get(t.id) || null;
    return {
      producto: t.label,
      tipo: t.id,
      ultima,
      vencimiento: ultima ? fechaVencimientoDesparasitacion(ultima) : null,
      vencida: ultima ? esDesparasitacionVencida(ultima) : false,
    };
  });

  for (const [, ultima] of byProductoExtra.entries()) {
    filas.push({
      producto: ultima.producto || "Otro",
      tipo: null,
      ultima,
      vencimiento: fechaVencimientoDesparasitacion(ultima),
      vencida: esDesparasitacionVencida(ultima),
    });
  }

  return filas;
}
