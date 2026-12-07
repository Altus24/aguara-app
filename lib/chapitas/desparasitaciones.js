/** Vigencia estándar: 90 días desde la fecha de aplicación. */
export const DESPARASITACION_VIGENCIA_DIAS = 90;

export const DESPARASITACIONES_CATALOGO = [
  "Interna",
  "Externa",
  "Interna y externa",
];

/** @param {string|null|undefined} fecha YYYY-MM-DD */
export function proximaFechaDesparasitacion(fecha) {
  if (!fecha) return null;
  const aplicada = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(aplicada.getTime())) return null;
  aplicada.setDate(aplicada.getDate() + DESPARASITACION_VIGENCIA_DIAS);
  return aplicada.toISOString().slice(0, 10);
}

/**
 * @param {{ fecha?: string|null, proxima_fecha?: string|null }} row
 */
export function fechaVencimientoDesparasitacion(row) {
  if (row?.proxima_fecha) return String(row.proxima_fecha).slice(0, 10);
  return proximaFechaDesparasitacion(row?.fecha);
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
 * Catálogo + última aplicación de cada tipo, más productos fuera de catálogo.
 * @param {Array<{ id: string, producto?: string|null, fecha?: string|null, proxima_fecha?: string|null }>} registros
 */
export function catalogoDesparasitacionesConEstado(registros = []) {
  const byProducto = new Map();
  for (const d of registros || []) {
    const key = keyProducto(d.producto);
    if (!key) continue;
    const prev = byProducto.get(key);
    if (!prev || new Date(d.fecha || 0) > new Date(prev.fecha || 0)) {
      byProducto.set(key, d);
    }
  }

  const usados = new Set();
  const filas = DESPARASITACIONES_CATALOGO.map((producto) => {
    const key = keyProducto(producto);
    usados.add(key);
    const ultima = byProducto.get(key) || null;
    return {
      producto,
      ultima,
      vencimiento: ultima ? fechaVencimientoDesparasitacion(ultima) : null,
      vencida: ultima ? esDesparasitacionVencida(ultima) : false,
    };
  });

  for (const [key, ultima] of byProducto.entries()) {
    if (usados.has(key)) continue;
    filas.push({
      producto: ultima.producto || key,
      ultima,
      vencimiento: fechaVencimientoDesparasitacion(ultima),
      vencida: esDesparasitacionVencida(ultima),
    });
  }

  return filas;
}
