import { telefonoWhatsAppDigits } from "@/lib/chapitas/telefonoWhatsApp";

function siteUrl() {
  return String(process.env.NEXT_PUBLIC_SITE_URL || "https://aguara-app.com").replace(/\/$/, "");
}

function mensajeWhatsApp({ title, body, url }) {
  const href = url ? `${siteUrl()}${url.startsWith("/") ? url : `/${url}`}` : siteUrl();
  return [`Aguará · ${title}`, body, href].filter(Boolean).join("\n");
}

/**
 * Envía un aviso por WhatsApp Cloud API. Si falta configuración, no bloquea el flujo.
 * Con WHATSAPP_TEMPLATE_NAME usa plantilla (avisos fuera de la ventana de 24 h).
 * @param {{ to: string, title: string, body?: string, url?: string }} input
 */
export async function enviarWhatsAppAviso({ to, title, body, url }) {
  const dest = telefonoWhatsAppDigits(to);
  const titulo = String(title || "").trim();
  if (!dest || !titulo) return { skipped: "datos_incompletos" };

  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return { skipped: "whatsapp_no_configurado" };

  const texto = mensajeWhatsApp({ title: titulo, body, url });
  const template = String(process.env.WHATSAPP_TEMPLATE_NAME || "").trim();
  const lang = String(process.env.WHATSAPP_TEMPLATE_LANG || "es_AR").trim() || "es_AR";

  const payload = template
    ? {
        messaging_product: "whatsapp",
        to: dest,
        type: "template",
        template: {
          name: template,
          language: { code: lang },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: titulo.slice(0, 60) },
                { type: "text", text: String(body || "Nuevo aviso de Aguará").slice(0, 120) },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to: dest,
        type: "text",
        text: { body: texto, preview_url: true },
      };

  const version = process.env.WHATSAPP_GRAPH_VERSION || "v21.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `No se pudo enviar el WhatsApp (${res.status}).`);
  }
  return { ok: true };
}
