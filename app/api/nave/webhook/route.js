import { NextResponse } from "next/server";

import {
  parseNaveWebhookPayload,
  verifyNaveWebhookSignature,
} from "@/lib/ecommerce/nave";
import { applyWebhookUpdate } from "@/lib/ecommerce/orders";

/**
 * Notification URL (sandbox y producción):
 *   https://aguara-app.com/api/nave/webhook
 *
 * Nave espera 200 OK si la notificación se recibió.
 * El mapeo exacto del body se ajusta con la documentación oficial.
 */
export async function POST(request) {
  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error("[nave/webhook] No se pudo leer el body:", err);
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (!verifyNaveWebhookSignature(request, rawBody)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body = {};
  try {
    body = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    console.warn("[nave/webhook] Body no-JSON; se registra igual.", rawBody.slice(0, 500));
    body = { raw: rawBody };
  }

  // Stub útil mientras llegan docs: loguear para calibrar el mapeo.
  console.info("[nave/webhook] payload:", JSON.stringify(body).slice(0, 4000));

  const parsed = parseNaveWebhookPayload(body);

  if (!parsed.orderId && !parsed.paymentId) {
    // Recibido: respondemos 200 para no forzar reintentos eternos;
    // sin ids no podemos actualizar una orden concreta.
    return NextResponse.json({
      received: true,
      updated: false,
      reason: "missing_order_or_payment_id",
    });
  }

  const status = parsed.status || "pending";

  try {
    const updated = await applyWebhookUpdate({
      orderId: parsed.orderId,
      paymentId: parsed.paymentId,
      status,
      rawWebhook: body,
    });

    return NextResponse.json({
      received: true,
      updated: Boolean(updated),
      orderId: updated?.id || parsed.orderId,
      status,
    });
  } catch (err) {
    console.error("[nave/webhook] DB error:", err);
    // 500 → Nave puede reintentar (útil si la DB falló temporalmente).
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }
}

/** Health check simple para verificar deploy del endpoint. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "nave-webhook",
    notificationUrl: "https://aguara-app.com/api/nave/webhook",
  });
}
