import { NextResponse } from "next/server";

import { calcularTotales, stockDisponibleTalle, talleTieneStock } from "@/lib/ecommerce/catalog";
import { catalogFromConfig, loadEcommerceConfig } from "@/lib/ecommerce/config";
import { assertNaveConfigured, crearOrdenPagoNave, siteUrl } from "@/lib/ecommerce/nave";
import {
  attachNaveCheckout,
  createPendingOrder,
  updateOrderStatus,
} from "@/lib/ecommerce/orders";

export async function POST(request) {
  try {
    assertNaveConfigured();

    const body = await request.json().catch(() => ({}));
    const talleId = String(body.talleId || "").toUpperCase();
    const entregaId = String(body.entregaId || "");
    const pagoId = String(body.pagoId || "");
    const cantidad = Number(body.cantidad) || 1;

    const config = await loadEcommerceConfig();
    const catalog = catalogFromConfig(config);

    const talle = catalog.TALLES.find((t) => t.id === talleId);
    if (!talle) {
      return NextResponse.json({ error: "Elegí un talle válido." }, { status: 400 });
    }
    if (!talleTieneStock(talle, 1)) {
      return NextResponse.json(
        { error: "Ese talle no tiene stock disponible." },
        { status: 400 },
      );
    }
    if (!talleTieneStock(talle, cantidad)) {
      const stock = stockDisponibleTalle(talle);
      return NextResponse.json(
        {
          error: `Solo hay ${stock} identificador${stock === 1 ? "" : "es"} disponible${stock === 1 ? "" : "s"} en ese talle.`,
        },
        { status: 400 },
      );
    }
    if (!catalog.ENTREGAS.some((e) => e.id === entregaId)) {
      return NextResponse.json({ error: "Elegí una opción de entrega." }, { status: 400 });
    }
    if (!catalog.PAGOS.some((p) => p.id === pagoId)) {
      return NextResponse.json({ error: "Elegí un método de pago." }, { status: 400 });
    }

    const { subtotal, envio, total } = calcularTotales({
      talleId,
      entregaId,
      cantidad,
      catalog,
    });

    const order = await createPendingOrder({
      talleId,
      entregaId,
      pagoId,
      cantidad,
      subtotal,
      envio,
      total,
      metadata: { catalog_version: "nave-v1" },
    });

    const base = siteUrl();
    const callbackUrl = `${base}/comprar/resultado?order=${order.id}`;

    let nave;
    try {
      nave = await crearOrdenPagoNave({
        orderId: order.id,
        talleId,
        entregaId,
        pagoId,
        cantidad,
        catalog,
        callbackUrl,
      });
    } catch (naveErr) {
      await updateOrderStatus(order.id, "cancelled").catch(() => {});
      throw naveErr;
    }

    await attachNaveCheckout(order.id, {
      navePaymentId: nave.navePaymentId,
      checkoutUrl: nave.checkoutUrl,
      naveOrderRef: order.id,
    });

    return NextResponse.json({
      ok: true,
      checkoutUrl: nave.checkoutUrl,
      orderId: order.id,
      total: nave.total,
      pagoQrUrl: catalog.pago_qr_url || null,
      transferencia: catalog.transferencia,
    });
  } catch (err) {
    console.error("[api/ecommerce/checkout]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "No se pudo iniciar el pago con Nave.",
      },
      { status: 500 },
    );
  }
}
