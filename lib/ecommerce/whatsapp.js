/** Número de WhatsApp de Aguará (mismo del botón flotante). */
export const WHATSAPP_NUMBER = "5492616251863";

export function whatsappHref(text) {
  const base = `https://wa.me/${WHATSAPP_NUMBER}`;
  const body = String(text || "").trim();
  if (!body) return base;
  return `${base}?text=${encodeURIComponent(body)}`;
}
