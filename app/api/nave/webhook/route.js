import { NextResponse } from "next/server";

import {
  getNavePayment,
  getNavePaymentRequest,
  mapNaveStatus,
  parseNaveWebhookPayload,
  verifyNaveWebhookSignature,
} from "@/lib/ecommerce/nave";
import { applyWebhookUpdate } from "@/lib/ecommerce/orders";

/**
 * Notification URL (sandbox y producción):
 *   https://aguara-app.com/api/nave/webhook
 *
 * Nave suele enviar:
 *   { payment_id, payment_check_url, external_payment_id }
 * El estado real se consulta a la API; no se confía solo en el body.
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

  console.info("[nave/webhook] payload:", JSON.stringify(body).slice(0, 4000));

  const parsed = parseNaveWebhookPayload(body);

  if (!parsed.orderId && !parsed.paymentId && !parsed.paymentRequestId) {
    return NextResponse.json({
      received: true,
      updated: false,
      reason: "missing_order_or_payment_id",
    });
  }

  let status = parsed.status;
  let paymentRequestId = parsed.paymentRequestId;

  try {
    if (parsed.paymentId || parsed.paymentCheckUrl) {
      const payment = await getNavePayment({
        paymentId: parsed.paymentId,
        paymentCheckUrl: parsed.paymentCheckUrl,
      });
      const paymentStatus = mapNaveStatus(payment?.status);
      if (paymentStatus) status = paymentStatus;
      paymentRequestId =
        paymentRequestId ||
        payment?.payment_request_id ||
        payment?.payment_request?.id ||
        null;
    } else if (parsed.paymentRequestId) {
      const pr = await getNavePaymentRequest(parsed.paymentRequestId);
      const prStatus = mapNaveStatus(pr?.status);
      if (prStatus) status = prStatus;
    }
  } catch (err) {
    console.error("[nave/webhook] No se pudo consultar estado en Nave:", err);
  }

  if (!status) status = "pending";

  try {
    const updated = await applyWebhookUpdate({
      orderId: parsed.orderId,
      paymentId: paymentRequestId || parsed.paymentId,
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
