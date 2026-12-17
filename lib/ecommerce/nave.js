/**
 * Cliente Nave (checkout hospedado).
 *
 * Variables de entorno (Vercel / .env.local):
 * - NAVE_CLIENT_ID
 * - NAVE_CLIENT_SECRET
 * - NAVE_STORE_ID          (o POS ID según docs)
 * - NAVE_AUDIENCE
 * - NAVE_API_BASE_URL      (URL base sandbox o prod según ambiente)
 * - NAVE_WEBHOOK_SECRET    (opcional; validar firma cuando Nave lo documente)
 * - NAVE_USE_SANDBOX       ("true" para forzar mensajes/ambiente de prueba)
 *
 * Notification URL (sandbox y producción, mismo path):
 *   https://aguara-app.com/api/nave/webhook
 *
 * TODO: alinear paths, auth y shape del body con la documentación oficial de Nave.
 */

import {
  PRODUCTO_NOMBRE,
  PAGOS,
  calcularTotales,
} from "@/lib/ecommerce/catalog";

export function siteUrl() {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    "http://localhost:3000";
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProto.replace(/\/$/, "");
}

/** Valida env de Nave (útil antes de crear la orden en Supabase). */
export function assertNaveConfigured() {
  return requireNaveConfig();
}

function requireNaveConfig() {
  const clientId = process.env.NAVE_CLIENT_ID;
  const clientSecret = process.env.NAVE_CLIENT_SECRET;
  const storeId = process.env.NAVE_STORE_ID;
  const audience = process.env.NAVE_AUDIENCE;
  const apiBase = (process.env.NAVE_API_BASE_URL || "").replace(/\/$/, "");

  const missing = [];
  if (!clientId) missing.push("NAVE_CLIENT_ID");
  if (!clientSecret) missing.push("NAVE_CLIENT_SECRET");
  if (!storeId) missing.push("NAVE_STORE_ID");
  if (!apiBase) missing.push("NAVE_API_BASE_URL");

  if (missing.length) {
    throw new Error(
      `Faltan credenciales de Nave (${missing.join(", ")}). Configuralas en .env.local / Vercel cuando Nave las entregue.`,
    );
  }

  return { clientId, clientSecret, storeId, audience, apiBase };
}

/**
 * Obtiene token de acceso si la API de Nave usa OAuth client credentials.
 * TODO: confirmar endpoint, grant_type y audience con docs oficiales.
 * @returns {Promise<string|null>}
 */
async function getNaveAccessToken(cfg) {
  // Placeholder: muchas APIs Nave-like usan /oauth/token.
  // Si Nave entrega API key directa, este paso puede omitirse.
  if (!cfg.audience) {
    return null;
  }

  const tokenUrl = `${cfg.apiBase}/oauth/token`;
  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      audience: cfg.audience,
      grant_type: "client_credentials",
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.error_description ||
      data?.message ||
      data?.error ||
      `Nave OAuth respondió ${res.status}`;
    throw new Error(String(msg));
  }

  const token = data.access_token || data.accessToken;
  if (!token) {
    throw new Error("Nave no devolvió access_token.");
  }
  return token;
}

/**
 * Crea una orden de pago en Nave y devuelve la URL de checkout hospedado.
 *
 * @param {{
 *   orderId: string,
 *   talleId: string,
 *   entregaId: string,
 *   pagoId: string,
 *   cantidad?: number,
 *   catalog?: object,
 *   callbackUrl: string,
 * }} input
 */
export async function crearOrdenPagoNave(input) {
  const cfg = requireNaveConfig();
  const pagos = input.catalog?.PAGOS?.length ? input.catalog.PAGOS : PAGOS;
  const producto = input.catalog?.PRODUCTO_NOMBRE || PRODUCTO_NOMBRE;
  const pago = pagos.find((p) => p.id === input.pagoId) || pagos[0] || PAGOS[1];

  const { talle, entrega, cantidad, subtotal, envio, total } = calcularTotales({
    talleId: input.talleId,
    entregaId: input.entregaId,
    cantidad: input.cantidad,
    catalog: input.catalog,
  });

  if (!talle) {
    throw new Error("Elegí un talle válido.");
  }

  const products = [
    {
      id: `identificador-${talle.id}`,
      name: `${producto} — ${talle.label}`,
      quantity: cantidad,
      unit_price: { currency: "ARS", value: String(subtotal / cantidad) },
    },
  ];
  if (envio > 0) {
    products.push({
      id: "envio-domicilio",
      name: "Envío a domicilio (Gran Mendoza)",
      quantity: 1,
      unit_price: { currency: "ARS", value: String(envio) },
    });
  }

  // TODO: alinear con el contrato oficial (payment_request / orders / etc.).
  const payload = {
    order_id: input.orderId,
    store_id: cfg.storeId,
    callback_url: input.callbackUrl,
    payment_request: {
      transactions: [
        {
          products,
          amount: { currency: "ARS", value: String(total) },
        },
      ],
      metadata: {
        talle: talle.id,
        entrega: entrega?.id,
        pago: pago.id,
        cantidad,
        subtotal,
        envio,
        total,
        sandbox: process.env.NAVE_USE_SANDBOX === "true",
      },
    },
  };

  const accessToken = await getNaveAccessToken(cfg);
  const headers = {
    "Content-Type": "application/json",
    // TODO: header exacto según docs (Bearer vs x-api-key, etc.)
    Authorization: accessToken
      ? `Bearer ${accessToken}`
      : `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64")}`,
  };

  // TODO: path oficial de creación de payment request / orden.
  const createUrl = `${cfg.apiBase}/payment-requests`;
  const res = await fetch(createUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.message ||
      data?.error ||
      data?.error_description ||
      `Nave respondió ${res.status}`;
    throw new Error(String(msg));
  }

  const checkoutUrl =
    data.checkout_url ||
    data.checkoutUrl ||
    data.redirect_url ||
    data.redirectUrl ||
    data.url ||
    null;

  if (!checkoutUrl) {
    throw new Error(
      "Nave no devolvió URL de checkout. Revisá el mapeo de campos con la documentación oficial.",
    );
  }

  const navePaymentId =
    data.payment_request_id ||
    data.paymentRequestId ||
    data.id ||
    data.order_id ||
    null;

  return {
    checkoutUrl,
    navePaymentId: navePaymentId ? String(navePaymentId) : null,
    total,
    subtotal,
    envio,
    talle: talle.id,
    entrega: entrega?.id,
    pago: pago.id,
    cantidad,
    raw: data,
  };
}

/**
 * Normaliza el status del webhook de Nave a nuestros estados internos.
 * TODO: mapear valores exactos según docs.
 * @param {unknown} raw
 * @returns {'pending'|'paid'|'rejected'|'cancelled'|null}
 */
export function mapNaveStatus(raw) {
  const s = String(raw || "")
    .trim()
    .toLowerCase();
  if (!s) return null;
  if (
    ["approved", "paid", "accredited", "success", "completed", "aprobado"].includes(s)
  ) {
    return "paid";
  }
  if (
    ["rejected", "declined", "failed", "failure", "cancelled", "canceled", "rechazado"].includes(
      s,
    )
  ) {
    return s.startsWith("cancel") ? "cancelled" : "rejected";
  }
  if (["pending", "in_process", "in_progress", "processing", "pendiente"].includes(s)) {
    return "pending";
  }
  return null;
}

/**
 * Extrae order_id / payment id / status del body del webhook.
 * Acepta varias formas comunes hasta tener el contrato oficial.
 * @param {Record<string, unknown>} body
 */
export function parseNaveWebhookPayload(body) {
  if (!body || typeof body !== "object") {
    return { orderId: null, paymentId: null, status: null };
  }

  const data =
    body.data && typeof body.data === "object" ? /** @type {Record<string, unknown>} */ (body.data) : body;

  const orderId =
    data.order_id ||
    data.orderId ||
    data.external_reference ||
    data.externalReference ||
    body.order_id ||
    body.orderId ||
    null;

  const paymentId =
    data.payment_request_id ||
    data.paymentRequestId ||
    data.payment_id ||
    data.paymentId ||
    data.id ||
    body.payment_request_id ||
    body.id ||
    null;

  const statusRaw =
    data.status ||
    data.payment_status ||
    data.paymentStatus ||
    data.state ||
    body.status ||
    null;

  return {
    orderId: orderId ? String(orderId) : null,
    paymentId: paymentId ? String(paymentId) : null,
    status: mapNaveStatus(statusRaw),
    statusRaw: statusRaw ? String(statusRaw) : null,
  };
}

/**
 * Valida firma del webhook si NAVE_WEBHOOK_SECRET está configurado.
 * TODO: algoritmo exacto (HMAC header, etc.) según docs.
 * @param {Request} request
 * @param {string} rawBody
 * @returns {boolean}
 */
export function verifyNaveWebhookSignature(request, rawBody) {
  const secret = process.env.NAVE_WEBHOOK_SECRET;
  if (!secret) {
    // Sin secret documentado: aceptar (stub). En prod conviene exigir secret.
    return true;
  }

  const header =
    request.headers.get("x-nave-signature") ||
    request.headers.get("x-signature") ||
    request.headers.get("nave-signature");

  if (!header) {
    console.warn("[nave/webhook] Falta header de firma con NAVE_WEBHOOK_SECRET configurado.");
    return false;
  }

  // Stub: comparación literal hasta documentar HMAC.
  // No usar en producción sin el algoritmo oficial.
  return header === secret || header.includes(secret);
}
