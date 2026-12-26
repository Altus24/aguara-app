import { provinciaPorDefecto } from "@/lib/chapitas/ubicacionesAr";
import { formatArs } from "@/lib/ecommerce/catalog";

export function emptyDireccionEnvio() {
  return {
    pais: "Argentina",
    nombre: "",
    apellidos: "",
    direccion: "",
    instrucciones: "",
    codigoPostal: "",
    ciudad: "",
    provincia: provinciaPorDefecto(),
    telefono: "",
  };
}

export function telefonoEnvioDigitos(value) {
  return String(value || "").replace(/\D/g, "");
}

export function direccionEnvioCompleta(dir) {
  if (!dir) return false;
  return Boolean(
    String(dir.nombre || "").trim() &&
      String(dir.apellidos || "").trim() &&
      String(dir.direccion || "").trim() &&
      String(dir.codigoPostal || "").trim() &&
      String(dir.ciudad || "").trim() &&
      String(dir.provincia || "").trim() &&
      telefonoEnvioDigitos(dir.telefono).length >= 8,
  );
}

export function validarDireccionEnvio(dir) {
  const errors = {};
  if (!String(dir?.nombre || "").trim()) errors.nombre = "Ingresá el nombre.";
  if (!String(dir?.apellidos || "").trim()) errors.apellidos = "Ingresá el apellido.";
  if (!String(dir?.direccion || "").trim()) errors.direccion = "Ingresá la dirección.";
  if (!String(dir?.codigoPostal || "").trim()) {
    errors.codigoPostal = "Ingresá el código postal.";
  }
  if (!String(dir?.ciudad || "").trim()) errors.ciudad = "Elegí la ciudad.";
  if (!String(dir?.provincia || "").trim()) errors.provincia = "Elegí la provincia.";
  if (telefonoEnvioDigitos(dir?.telefono).length < 8) {
    errors.telefono = "Ingresá un teléfono válido.";
  }
  return errors;
}

export function etiquetaDireccionEnvio(dir) {
  if (!direccionEnvioCompleta(dir)) return "";
  const linea = [dir.direccion, dir.ciudad, dir.provincia]
    .map((p) => String(p || "").trim())
    .filter(Boolean)
    .join(", ");
  return `${String(dir.nombre).trim()} ${String(dir.apellidos).trim()} · ${linea}`;
}

export function mensajePedidoEnvioWhatsApp({
  talle,
  cantidad,
  items,
  entrega,
  pago,
  totales,
  direccion,
}) {
  const lineasPedido = Array.isArray(items) && items.length
    ? items
    : [{ talle, talleId: talle?.id, cantidad: Math.max(1, Number(cantidad) || 1) }];
  const qty = lineasPedido.reduce((sum, item) => sum + Math.max(0, Number(item.cantidad) || 0), 0);
  const lineas = [
    "Hola, quiero pedir el Identificador QR Pasador Aguará con envío a domicilio.",
    "",
    "Pedido:",
    ...lineasPedido.map((item) => {
      const label = item.talle?.label || item.talleId || "Talle";
      return `- ${label}: ${item.cantidad}`;
    }),
    `- Cantidad total: ${qty}`,
    `- Entrega: ${entrega?.label || "Envío a Domicilio"}`,
    `- Pago: ${pago?.label || "—"}`,
    `- Identificadores: ${formatArs(totales?.subtotal)}`,
    `- Envío: ${Number(totales?.envio) === 0 ? "Gratis" : formatArs(totales?.envio)}`,
    `- Total: ${formatArs(totales?.total)}`,
    "",
    "Datos de envío:",
    `- Nombre: ${String(direccion?.nombre || "").trim()} ${String(direccion?.apellidos || "").trim()}`.trim(),
    `- País: ${String(direccion?.pais || "Argentina").trim()}`,
    `- Dirección: ${String(direccion?.direccion || "").trim()}`,
  ];

  const instrucciones = String(direccion?.instrucciones || "").trim();
  if (instrucciones) {
    lineas.push(`- Instrucciones: ${instrucciones}`);
  }

  lineas.push(
    `- Código postal: ${String(direccion?.codigoPostal || "").trim()}`,
    `- Ciudad: ${String(direccion?.ciudad || "").trim()}`,
    `- Provincia: ${String(direccion?.provincia || "").trim()}`,
    `- Teléfono: ${String(direccion?.telefono || "").trim()}`,
  );

  return lineas.join("\n");
}
