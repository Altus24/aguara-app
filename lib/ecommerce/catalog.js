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
  const qty = Math.floor(Number(cantidad) || 0);
  if (qty <= 0) return true;
  const stock = stockDisponibleTalle(talle);
  if (stock == null) return true;
  return stock >= qty;
}

export const CANTIDAD_MAX_POR_TALLE = 20;

/**
 * Normaliza líneas del pedido. Acepta `items` o el par legado `talleId` + `cantidad`.
 * @returns {{ talleId: string, cantidad: number, talle: object }[]}
 */
export function normalizarItemsPedido({ items, talleId, cantidad = 1, catalog } = {}) {
  const talles = catalog?.TALLES?.length ? catalog.TALLES : TALLES;
  const byId = new Map(talles.map((t) => [String(t.id).toUpperCase(), t]));
  const merged = new Map();

  const rawItems = Array.isArray(items) && items.length
    ? items
    : talleId
      ? [{ talleId, cantidad }]
      : [];

  for (const raw of rawItems) {
    const id = String(raw?.talleId || raw?.id || "").trim().toUpperCase();
    const talle = byId.get(id);
    if (!talle) continue;
    const qty = Math.max(0, Math.min(CANTIDAD_MAX_POR_TALLE, Math.floor(Number(raw?.cantidad) || 0)));
    if (qty <= 0) continue;
    merged.set(id, (merged.get(id) || 0) + qty);
  }

  return [...merged.entries()].map(([id, qty]) => ({
    talleId: id,
    cantidad: Math.min(CANTIDAD_MAX_POR_TALLE, qty),
    talle: byId.get(id),
  }));
}

export function etiquetaItemsPedido(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return "Sin talles";
  return list
    .map((item) => {
      const label = item.talle?.label || `Talle ${item.talleId}`;
      return item.cantidad > 1 ? `${label} × ${item.cantidad}` : label;
    })
    .join(", ");
}

export function etiquetaStockTalle(talle) {
  const stock = stockDisponibleTalle(talle);
  if (stock == null) return "";
  if (stock <= 0) return "Sin stock";
  return stock === 1 ? "1 disponible" : `${stock} disponibles`;
}

const TALLE_IMAGENES = {
  S: "/comprar/talle-s.png",
  M: "/comprar/talle-m.png",
  L: "/comprar/talle-l.png",
  XL: "/comprar/talle-xl.png",
};

export function imagenTalle(talleId) {
  return TALLE_IMAGENES[String(talleId || "").trim().toUpperCase()] || "";
}

/**
 * Separa la descripción del talle (como se carga en admin) en etiqueta, para, collar y peso.
 * Ej.: "Recomendado para Gatos / collares de 09 a 12mm de ancho. Peso del identificador: 1 gramo"
 */
export function detalleVisualTalle(talle) {
  const raw = String(talle?.descripcion || "").trim();
  let resto = raw;
  let peso = "";

  const pesoMatch = raw.match(/Peso del identificador:\s*([^.]+)/i);
  if (pesoMatch) {
    peso = pesoMatch[1].trim();
    resto = raw.replace(pesoMatch[0], " ").replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim();
  }

  const partes = resto
    .split("/")
    .map((p) => p.trim().replace(/[.\s]+$/, ""))
    .filter(Boolean);

  let audiencia = partes[0] || "";
  audiencia = audiencia.replace(/^Recomendado para\s+/i, "").trim();

  let collar = partes.slice(1).join(" / ").trim();
  collar = collar.replace(/^collares?\s+de\s+/i, "").trim();

  return {
    raw,
    tag: audiencia,
    para: audiencia,
    collar,
    peso,
  };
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
 * @param {{
 *   talleId?: string,
 *   entregaId: string,
 *   cantidad?: number,
 *   items?: { talleId?: string, id?: string, cantidad?: number }[],
 *   catalog?: {
 *     TALLES?: typeof TALLES,
 *     ENTREGAS?: typeof ENTREGAS,
 *     PRECIO_IDENTIFICADOR_ARS?: number,
 *     PRECIO_ENVIO_ARS?: number,
 *     ENVIO_GRATIS_DESDE?: number,
 *   }
 * }} opts
 */
export function calcularTotales({ talleId, entregaId, cantidad = 1, items, catalog } = {}) {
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

  const lineas = normalizarItemsPedido({ items, talleId, cantidad, catalog });
  const entrega = entregas.find((e) => e.id === entregaId) || entregas[0];
  const qty = lineas.reduce((sum, item) => sum + item.cantidad, 0);
  const subtotal = precio * qty;
  let envio = 0;
  if (entrega?.id === "envio" && qty > 0) {
    envio = qty >= gratisDesde ? 0 : precioEnvio;
  }
  return {
    talle: lineas[0]?.talle || null,
    items: lineas,
    entrega,
    cantidad: qty,
    subtotal,
    envio,
    total: subtotal + envio,
  };
}
