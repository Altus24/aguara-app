/**
 * Cliente Nave (checkout hospedado, audience integrations).
 *
 * Auth sandbox: POST https://homoservices.apinaranja.com/security-ms/api/security/auth0/b2b/m2msPrivate
 * Auth prod:    POST https://services.apinaranja.com/security-ms/api/security/auth0/b2b/m2msPrivate
 * API sandbox:  https://api-sandbox.ranty.io/integrations
 * API prod:     https://api.ranty.io/integrations
 *
 * Crear cobro: POST {API}/payment_requests/ecommerce
 * Consultar:   GET  {API}/payment_requests/{id}
 *
 * Notification URL: https://aguara-app.com/api/nave/webhook
 */

import {
  PRODUCTO_NOMBRE,
  PAGOS,
  calcularTotales,
} from "@/lib/ecommerce/catalog";

const AUTH_URL_SANDBOX =
  "https://homoservices.apinaranja.com/security-ms/api/security/auth0/b2b/m2msPrivate";
const AUTH_URL_PROD =
  "https://services.apinaranja.com/security-ms/api/security/auth0/b2b/m2msPrivate";
const API_BASE_SANDBOX = "https://api-sandbox.ranty.io/integrations";
const API_BASE_PROD = "https://api.ranty.io/integrations";
const PAYMENTS_BASE_SANDBOX = "https://punku-sandbox.ranty.io/payments-ms/payments";
const PAYMENTS_BASE_PROD = "https://punku.ranty.io/payments-ms/payments";

/** @type {{ token: string|null, expiresAt: number }} */
const tokenCache = { token: null, expiresAt: 0 };

export function siteUrl() {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    "http://localhost:3000";
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProto.replace(/\/$/, "");
}

function isSandbox() {
  if (process.env.NAVE_USE_SANDBOX === "true") return true;
  if (process.env.NAVE_USE_SANDBOX === "false") return false;
  const api = process.env.NAVE_API_BASE_URL || "";
  return /sandbox|e3-api/i.test(api);
}

/** Audience integrations usa /integrations; el path viejo /api queda remapeado. */
function resolveApiBase(raw, sandbox) {
  const fallback = sandbox ? API_BASE_SANDBOX : API_BASE_PROD;
  const base = String(raw || fallback).replace(/\/$/, "");
  if (/ranty\.io\/api$/i.test(base)) {
    return base.replace(/\/api$/i, "/integrations");
  }
  return base;
}

function money(value) {
  return (Math.round(Number(value) * 100) / 100).toFixed(2);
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
  const sandbox = isSandbox();
  const apiBase = resolveApiBase(process.env.NAVE_API_BASE_URL, sandbox);

  const missing = [];
  if (!clientId) missing.push("NAVE_CLIENT_ID");
  if (!clientSecret) missing.push("NAVE_CLIENT_SECRET");
  if (!storeId) missing.push("NAVE_STORE_ID");
  if (!audience) missing.push("NAVE_AUDIENCE");

  if (missing.length) {
    throw new Error(
      `Faltan credenciales de Nave (${missing.join(", ")}). Configuralas en .env.local / Vercel.`,
    );
  }

  return {
    clientId,
    clientSecret,
    storeId,
    audience,
    apiBase,
    sandbox,
    authUrl: sandbox ? AUTH_URL_SANDBOX : AUTH_URL_PROD,
    paymentsBase: sandbox ? PAYMENTS_BASE_SANDBOX : PAYMENTS_BASE_PROD,
    platform: process.env.NAVE_PLATFORM || "",
  };
}

function notificationUrl() {
  const explicit = process.env.NAVE_NOTIFICATION_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const base = siteUrl();
  // Nave no puede notificar a localhost: en desarrollo usamos la URL pública.
  if (/localhost|127\.0\.0\.1/i.test(base)) {
    return "https://aguara-app.com/api/nave/webhook";
  }
  return `${base}/api/nave/webhook`;
}

async function parseJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 240) };
  }
}

function naveErrorMessage(data, fallback) {
  const detail = Array.isArray(data?.detail) ? data.detail.join(" ") : data?.detail;
  const raw = String(
    data?.message ||
      data?.error_description ||
      data?.error ||
      data?.Message ||
      detail ||
      data?.code ||
      fallback,
  );
  if (/<\s*html|503 Service Temporarily Unavailable/i.test(raw)) {
    return fallback;
  }
  return raw;
}

/**
 * Token OAuth2 machine-to-machine. Se cachea hasta ~1 min antes de vencer.
 * @returns {Promise<string>}
 */
export async function getNaveAccessToken() {
  const cfg = requireNaveConfig();
  if (tokenCache.token && tokenCache.expiresAt > Date.now()) {
    return tokenCache.token;
  }

  const res = await fetch(cfg.authUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      audience: cfg.audience,
      cache: true,
    }),
  });

  const data = await parseJsonSafe(res);
  if (!res.ok || !data.access_token) {
    const fallback =
      res.status === 503
        ? "Nave no está disponible para autenticar ahora (HTTP 503). Probá de nuevo en unos minutos."
        : `Nave OAuth respondió ${res.status}`;
    throw new Error(naveErrorMessage(data, fallback));
  }

  const ttlSec = Math.max(60, Number(data.expires_in) || 3600);
  tokenCache.token = data.access_token;
  tokenCache.expiresAt = Date.now() + (ttlSec - 60) * 1000;
  return tokenCache.token;
}

async function naveFetch(url, { method = "GET", body } = {}) {
  const token = await getNaveAccessToken();
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await parseJsonSafe(res);
  return { res, data };
}

/**
 * Crea una intención de pago y devuelve la URL de checkout hospedado.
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

  const { talle, items, entrega, cantidad, subtotal, envio, total } = calcularTotales({
    talleId: input.talleId,
    entregaId: input.entregaId,
    cantidad: input.cantidad,
    items: input.items,
    catalog: input.catalog,
  });

  if (!items.length) {
    throw new Error("Elegí un talle válido.");
  }

  const unitPrice = cantidad > 0 ? subtotal / cantidad : 0;
  const products = items.map((item) => ({
    name: `${producto} — ${item.talle?.label || item.talleId}`,
    description: item.talle?.descripcion || item.talle?.label || item.talleId,
    quantity: item.cantidad,
    unit_price: { currency: "ARS", value: money(unitPrice) },
  }));
  if (envio > 0) {
    products.push({
      name: "Envío a domicilio (Gran Mendoza)",
      description: entrega?.descripcion || "Envío",
      quantity: 1,
      unit_price: { currency: "ARS", value: money(envio) },
    });
  }

  const callbackUrl = input.callbackUrl;
  const notifyUrl = notificationUrl();

  const payload = {
    external_payment_id: String(input.orderId),
    seller: { pos_id: cfg.storeId },
    transactions: [
      {
        amount: { currency: "ARS", value: money(total) },
        products,
      },
    ],
    buyer: {
      user_id: `guest_${input.orderId}`,
      name: "Comprador Aguará",
      user_email: "compras@aguara-app.com",
      doc_type: "DNI",
      doc_number: "",
    },
    additional_info: {
      callback_url: callbackUrl,
      notification_url: notifyUrl,
    },
    duration_time: 900,
  };

  if (cfg.platform) {
    payload.platform = {
      id: cfg.platform,
      type: "custom",
      data: {
        callback_url: callbackUrl,
        notification_url: notifyUrl,
      },
    };
  }

  const { res, data } = await naveFetch(`${cfg.apiBase}/payment_requests/ecommerce`, {
    method: "POST",
    body: payload,
  });

  if (!res.ok) {
    if (res.status === 403) {
      throw new Error(
        "Nave autenticó las credenciales, pero no autorizó crear el cobro. Pediles en el ticket que habiliten POST /payment_requests/ecommerce para este Client ID.",
      );
    }
    throw new Error(
      naveErrorMessage(data, `Nave no pudo crear el cobro (HTTP ${res.status}).`),
    );
  }

  const checkoutUrl = data.checkout_url || data.checkoutUrl || null;
  if (!checkoutUrl) {
    throw new Error("Nave no devolvió URL de checkout.");
  }

  return {
    checkoutUrl,
    navePaymentId: data.id ? String(data.id) : null,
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
 * Consulta el estado de una intención de pago.
 * @param {string} paymentRequestId
 */
export async function getNavePaymentRequest(paymentRequestId) {
  const cfg = requireNaveConfig();
  const { res, data } = await naveFetch(
    `${cfg.apiBase}/payment_requests/${encodeURIComponent(paymentRequestId)}`,
  );
  if (!res.ok) {
    throw new Error(
      naveErrorMessage(data, `No se pudo consultar el pago (HTTP ${res.status}).`),
    );
  }
  return data;
}

/**
 * Consulta un payment por URL (webhook payment_check_url) o por id.
 * @param {{ paymentId?: string|null, paymentCheckUrl?: string|null }} input
 */
export async function getNavePayment(input) {
  const cfg = requireNaveConfig();
  let url = input.paymentCheckUrl || "";
  if (url && !/^https?:\/\//i.test(url)) {
    url = `https://${url.replace(/^\/+/, "")}`;
  }
  if (!url && input.paymentId) {
    url = `${cfg.paymentsBase}/${encodeURIComponent(input.paymentId)}/internal`;
  }
  if (!url) return null;

  const { res, data } = await naveFetch(url);
  if (!res.ok) {
    throw new Error(
      naveErrorMessage(data, `No se pudo consultar el payment (HTTP ${res.status}).`),
    );
  }
  return data;
}

function statusName(raw) {
  if (!raw) return "";
  if (typeof raw === "object") {
    return String(raw.name || raw.status || "").trim();
  }
  return String(raw).trim();
}

/**
 * Normaliza status de Nave a nuestros estados internos.
 * @param {unknown} raw
 * @returns {'pending'|'paid'|'rejected'|'cancelled'|null}
 */
export function mapNaveStatus(raw) {
  const s = statusName(raw).toLowerCase();
  if (!s) return null;
  if (
    [
      "approved",
      "paid",
      "accredited",
      "success",
      "completed",
      "success_processed",
      "aprobado",
    ].includes(s)
  ) {
    return "paid";
  }
  if (["cancelled", "canceled", "expired", "disabled", "blocked"].includes(s)) {
    return "cancelled";
  }
  if (
    ["rejected", "declined", "failed", "failure", "failure_processed", "rechazado"].includes(
      s,
    )
  ) {
    return "rejected";
  }
  if (
    ["pending", "processed", "in_process", "in_progress", "processing", "pendiente"].includes(
      s,
    )
  ) {
    return "pending";
  }
  return null;
}

/**
 * Extrae ids y status del webhook de Nave.
 * Payload habitual: { payment_id, payment_check_url, external_payment_id }
 * @param {Record<string, unknown>} body
 */
export function parseNaveWebhookPayload(body) {
  if (!body || typeof body !== "object") {
    return {
      orderId: null,
      paymentId: null,
      paymentRequestId: null,
      paymentCheckUrl: null,
      status: null,
      statusRaw: null,
    };
  }

  const data =
    body.data && typeof body.data === "object"
      ? /** @type {Record<string, unknown>} */ (body.data)
      : body;

  const orderId =
    data.external_payment_id ||
    data.order_id ||
    data.orderId ||
    data.external_reference ||
    body.external_payment_id ||
    body.order_id ||
    null;

  const paymentRequestId =
    data.payment_request_id ||
    data.paymentRequestId ||
    body.payment_request_id ||
    null;

  const paymentId =
    data.payment_id ||
    data.paymentId ||
    body.payment_id ||
    null;

  const paymentCheckUrl =
    data.payment_check_url ||
    data.paymentCheckUrl ||
    body.payment_check_url ||
    null;

  const statusRaw = data.status || body.status || null;

  return {
    orderId: orderId ? String(orderId) : null,
    paymentId: paymentId ? String(paymentId) : null,
    paymentRequestId: paymentRequestId ? String(paymentRequestId) : null,
    paymentCheckUrl: paymentCheckUrl ? String(paymentCheckUrl) : null,
    status: mapNaveStatus(statusRaw),
    statusRaw: statusRaw ? statusName(statusRaw) : null,
  };
}

/**
 * Valida firma del webhook si NAVE_WEBHOOK_SECRET está configurado.
 * @param {Request} request
 * @param {string} rawBody
 * @returns {boolean}
 */
export function verifyNaveWebhookSignature(request, rawBody) {
  const secret = process.env.NAVE_WEBHOOK_SECRET;
  if (!secret) return true;

  const header =
    request.headers.get("x-nave-signature") ||
    request.headers.get("x-signature") ||
    request.headers.get("nave-signature");

  if (!header) {
    console.warn("[nave/webhook] Falta header de firma con NAVE_WEBHOOK_SECRET configurado.");
    return false;
  }

  return header === secret || header.includes(secret);
}
