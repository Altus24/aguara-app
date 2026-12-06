import { NextResponse } from "next/server";

import { catalogFromConfig, loadEcommerceConfig } from "@/lib/ecommerce/config";
import { crearPreferenciaCheckout } from "@/lib/ecommerce/mercadopago";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const talleId = String(body.talleId || "").toUpperCase();
    const entregaId = String(body.entregaId || "");
    const pagoId = String(body.pagoId || "");
    const cantidad = Number(body.cantidad) || 1;

    const config = await loadEcommerceConfig();
    const catalog = catalogFromConfig(config);

    if (!catalog.TALLES.some((t) => t.id === talleId)) {
      return NextResponse.json({ error: "Elegí un talle válido." }, { status: 400 });
    }
    if (!catalog.ENTREGAS.some((e) => e.id === entregaId)) {
      return NextResponse.json({ error: "Elegí una opción de entrega." }, { status: 400 });
    }
    if (!catalog.PAGOS.some((p) => p.id === pagoId)) {
      return NextResponse.json({ error: "Elegí un método de pago." }, { status: 400 });
    }

    const pref = await crearPreferenciaCheckout({
      talleId,
      entregaId,
      pagoId,
      cantidad,
      catalog,
    });

    return NextResponse.json({
      ok: true,
      initPoint: pref.initPoint,
      preferenceId: pref.id,
      total: pref.total,
      pagoQrUrl: catalog.pago_qr_url || null,
      transferencia: catalog.transferencia,
    });
  } catch (err) {
    console.error("[api/ecommerce/checkout]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "No se pudo iniciar el pago con Mercado Pago.",
      },
      { status: 500 },
    );
  }
}
