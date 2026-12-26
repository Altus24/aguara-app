import { NextResponse } from "next/server";

import {
  calcularTotales,
  normalizarItemsPedido,
  stockDisponibleTalle,
  talleTieneStock,
} from "@/lib/ecommerce/catalog";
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
    const items = normalizarItemsPedido({
      items: body.items,
      talleId,
      cantidad,
      catalog,
    });

    if (!items.length) {
      return NextResponse.json({ error: "Elegí al menos un talle." }, { status: 400 });
    }

    for (const item of items) {
      const talle = item.talle;
      if (!talleTieneStock(talle, 1)) {
        return NextResponse.json(
          { error: `${talle.label} no tiene stock disponible.` },
          { status: 400 },
        );
      }
      if (!talleTieneStock(talle, item.cantidad)) {
        const stock = stockDisponibleTalle(talle);
        return NextResponse.json(
          {
            error: `Solo hay ${stock} identificador${stock === 1 ? "" : "es"} disponible${stock === 1 ? "" : "s"} en ${talle.label}.`,
          },
          { status: 400 },
        );
      }
    }
    if (!catalog.ENTREGAS.some((e) => e.id === entregaId)) {
      return NextResponse.json({ error: "Elegí una opción de entrega." }, { status: 400 });
    }
    if (!catalog.PAGOS.some((p) => p.id === pagoId)) {
      return NextResponse.json({ error: "Elegí un método de pago." }, { status: 400 });
    }

    const { subtotal, envio, total, cantidad: cantidadTotal } = calcularTotales({
      items,
      entregaId,
      catalog,
    });

    const order = await createPendingOrder({
      talleId: items.map((item) => item.talleId).join(","),
      entregaId,
      pagoId,
      cantidad: cantidadTotal,
      subtotal,
      envio,
      total,
      metadata: {
        catalog_version: "nave-v1",
        items: items.map((item) => ({ talleId: item.talleId, cantidad: item.cantidad })),
      },
    });

    const base = siteUrl();
    const callbackUrl = `${base}/comprar/resultado?order=${order.id}`;

    let nave;
    try {
      nave = await crearOrdenPagoNave({
        orderId: order.id,
        talleId: items[0].talleId,
        entregaId,
        pagoId,
        cantidad: cantidadTotal,
        items,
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
