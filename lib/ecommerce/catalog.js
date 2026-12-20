/** Catálogo de compra online del Identificador QR Pasador. */

export const PRODUCTO_NOMBRE = "Identificador QR Pasador Aguará";
export const PRECIO_IDENTIFICADOR_ARS = 5000;
export const PRECIO_ENVIO_ARS = 5000;
/** Envío gratis a partir de esta cantidad (Gran Mendoza). */
export const ENVIO_GRATIS_DESDE = 5;

export const TALLES = [
  {
    id: "S",
    label: "Talle S",
    descripcion: "Recomendado para Gatos / Cintas 10-15mm",
    stock: null,
  },
  {
    id: "M",
    label: "Talle M",
    descripcion: "Perros Chicos / Cintas 15-22mm",
    stock: null,
  },
  {
    id: "L",
    label: "Talle L",
    descripcion: "Perros Medianos y Grandes / Cintas 25-30mm",
    stock: null,
  },
];

/** Stock numérico del talle, o `null` si todavía no hay tope (sin límite). */
export function stockDisponibleTalle(talle) {
  if (talle?.stock == null || talle.stock === "") return null;
  const n = Math.floor(Number(talle.stock));
  if (!Number.isFinite(n)) return null;
  return Math.max(0, n);
}

export function talleTieneStock(talle, cantidad = 1) {
  const stock = stockDisponibleTalle(talle);
  if (stock == null) return true;
  return stock >= Math.max(1, Math.floor(Number(cantidad) || 1));
}

export function etiquetaStockTalle(talle) {
  const stock = stockDisponibleTalle(talle);
  if (stock == null) return "";
  if (stock <= 0) return "Sin stock";
  return stock === 1 ? "1 disponible" : `${stock} disponibles`;
}

export const ENTREGAS = [
  {
    id: "retiro",
    label: "Retiro en Comercio Adherido",
    descripcion: "Gratis — Junín, San Martín, Godoy Cruz",
    costo: 0,
  },
  {
    id: "envio",
    label: "Envío a Domicilio",
    descripcion: `$5.000 Gran Mendoza — GRATIS en ${ENVIO_GRATIS_DESDE}+ unidades`,
    costo: PRECIO_ENVIO_ARS,
  },
];

export const PAGOS = [
  {
    id: "transferencia",
    label: "Transferencia Bancaria",
    descripcion: "",
    icon: "bank",
  },
  {
    id: "qr_debito",
    label: "Pago QR / Débito",
    descripcion: "",
    icon: "qr",
  },
  {
    id: "cuotas",
    label: "3 Cuotas Sin Interés",
    descripcion: "",
    icon: "cuotas",
  },
];

export function formatArs(n) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);
}

/**
 * @param {{ talleId: string, entregaId: string, cantidad?: number, catalog?: {
 *   TALLES?: typeof TALLES,
 *   ENTREGAS?: typeof ENTREGAS,
 *   PRECIO_IDENTIFICADOR_ARS?: number,
 *   PRECIO_ENVIO_ARS?: number,
 *   ENVIO_GRATIS_DESDE?: number,
 * } }} opts
 */
export function calcularTotales({ talleId, entregaId, cantidad = 1, catalog } = {}) {
  const talles = catalog?.TALLES?.length ? catalog.TALLES : TALLES;
  const entregas = catalog?.ENTREGAS?.length ? catalog.ENTREGAS : ENTREGAS;
  const precio = Number.isFinite(catalog?.PRECIO_IDENTIFICADOR_ARS)
    ? catalog.PRECIO_IDENTIFICADOR_ARS
    : PRECIO_IDENTIFICADOR_ARS;
  const precioEnvio = Number.isFinite(catalog?.PRECIO_ENVIO_ARS)
    ? catalog.PRECIO_ENVIO_ARS
    : PRECIO_ENVIO_ARS;
  const gratisDesde = Number.isFinite(catalog?.ENVIO_GRATIS_DESDE)
    ? catalog.ENVIO_GRATIS_DESDE
    : ENVIO_GRATIS_DESDE;

  const talle = talles.find((t) => t.id === talleId) || talles[0];
  const entrega = entregas.find((e) => e.id === entregaId) || entregas[0];
  const qty = Math.max(1, Math.min(20, Number(cantidad) || 1));
  const subtotal = precio * qty;
  let envio = 0;
  if (entrega?.id === "envio") {
    envio = qty >= gratisDesde ? 0 : precioEnvio;
  }
  return {
    talle,
    entrega,
    cantidad: qty,
    subtotal,
    envio,
    total: subtotal + envio,
  };
}
