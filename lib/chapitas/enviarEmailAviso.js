function siteUrl() {
  return String(process.env.NEXT_PUBLIC_SITE_URL || "https://aguara-app.com").replace(/\/$/, "");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Envía un aviso por mail (Resend). Si falta configuración, no bloquea el flujo.
 * @param {{ to: string, subject: string, body?: string, url?: string }} input
 */
export async function enviarEmailAviso({ to, subject, body, url }) {
  const dest = String(to || "").trim();
  const titulo = String(subject || "").trim();
  if (!dest || !titulo) return { skipped: "datos_incompletos" };

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { skipped: "email_no_configurado" };

  const href = url ? `${siteUrl()}${url.startsWith("/") ? url : `/${url}`}` : siteUrl();
  const texto = String(body || "").trim();
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#1c1917">
      <p style="font-size:16px;font-weight:700;margin:0 0 8px">${escapeHtml(titulo)}</p>
      ${texto ? `<p style="margin:0 0 16px">${escapeHtml(texto)}</p>` : ""}
      <p style="margin:0"><a href="${escapeHtml(href)}" style="color:#f37021">Abrir en Aguará</a></p>
    </div>
  `;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [dest],
      subject: titulo,
      html,
      text: [titulo, texto, href].filter(Boolean).join("\n\n"),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `No se pudo enviar el mail (${res.status}).`);
  }
  return { ok: true };
}
