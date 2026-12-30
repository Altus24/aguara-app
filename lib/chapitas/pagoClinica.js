/** Cobros a clientes: estado, recibo público y envío por mail o WhatsApp. */

export const PAGO_ESTADOS = [
  { id: "saldado", label: "Saldado" },
  { id: "pendiente", label: "Pendiente" },
];

export const PAGO_METODOS = [
  { id: "efectivo", label: "Efectivo" },
  { id: "transferencia", label: "Transferencia" },
  { id: "tarjeta", label: "Tarjeta" },
  { id: "otro", label: "Otro" },
];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function pagoEstaSaldado(pago) {
  return String(pago?.estado || "saldado") !== "pendiente";
}

export function etiquetaEstadoPago(estado) {
  return String(estado || "saldado") === "pendiente" ? "Pendiente" : "Saldado";
}

export function etiquetaMetodoPago(metodo) {
  const found = PAGO_METODOS.find((item) => item.id === metodo);
  return found?.label || metodo || "—";
}

export function esTokenPagoPublico(token) {
  return UUID_RE.test(String(token || "").trim());
}

export function urlPagoPublico(token) {
  const clean = String(token || "").trim();
  if (!clean) return "";
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}/pago/${clean}`;
  }
  return `/pago/${clean}`;
}

export function whatsappHrefFromPhone(telefono) {
  if (!telefono) return null;
  const digits = String(telefono).replace(/\D/g, "");
  if (!digits) return null;
  let normalized = digits;
  if (digits.startsWith("54")) normalized = digits;
  else if (digits.startsWith("0")) normalized = `54${digits.slice(1)}`;
  else if (digits.length <= 10) normalized = `549${digits}`;
  return `https://wa.me/${normalized}`;
}

export function mensajePagoPublico({ pago, url, clinicaNombre, moneyLabel }) {
  const clinica = clinicaNombre || "la clínica";
  const cliente = pago?.clinica_clientes?.nombre_completo || pago?.cliente_nombre || "";
  const estado = etiquetaEstadoPago(pago?.estado);
  const saludo = cliente ? `Hola ${cliente},` : "Hola,";
  const detalle = [
    `${saludo} te compartimos el ${estado === "Pendiente" ? "detalle del cobro pendiente" : "recibo"} de ${clinica}.`,
    "",
    `Concepto: ${pago?.concepto || "Consulta"}`,
    `Monto: ${moneyLabel}`,
    `Estado: ${estado}`,
    url ? `Ver detalle: ${url}` : "",
  ];
  return detalle.filter(Boolean).join("\n");
}

export function mailtoPagoHref({ email, pago, url, clinicaNombre, moneyLabel }) {
  const to = String(email || "").trim();
  if (!to) return null;
  const estado = etiquetaEstadoPago(pago?.estado);
  const subject = `${estado === "Pendiente" ? "Cobro pendiente" : "Recibo"} · ${clinicaNombre || "Clínica"}`;
  const body = mensajePagoPublico({ pago, url, clinicaNombre, moneyLabel });
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function whatsappPagoHref({ telefono, pago, url, clinicaNombre, moneyLabel }) {
  const base = whatsappHrefFromPhone(telefono);
  if (!base) return null;
  const text = mensajePagoPublico({ pago, url, clinicaNombre, moneyLabel });
  return `${base}?text=${encodeURIComponent(text)}`;
}
