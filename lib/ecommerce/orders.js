import { descontarStockCompra } from "@/lib/ecommerce/stock";
import { getEcommerceAdminClient } from "@/lib/ecommerce/supabaseAdmin";

/**
 * @param {{
 *   talleId: string,
 *   entregaId: string,
 *   pagoId: string,
 *   cantidad: number,
 *   subtotal: number,
 *   envio: number,
 *   total: number,
 *   metadata?: Record<string, unknown>,
 * }} row
 */
export async function createPendingOrder(row) {
  const supabase = getEcommerceAdminClient();
  const { data, error } = await supabase
    .from("ecommerce_orders")
    .insert({
      status: "pending",
      talle_id: row.talleId,
      entrega_id: row.entregaId,
      pago_id: row.pagoId,
      cantidad: row.cantidad,
      subtotal: row.subtotal,
      envio: row.envio,
      total: row.total,
      metadata: row.metadata || {},
    })
    .select("id, status, total, cantidad, talle_id, entrega_id, pago_id")
    .single();

  if (error) {
    throw new Error(error.message || "No se pudo crear la orden.");
  }
  return data;
}

/**
 * @param {string} orderId
 * @param {{
 *   navePaymentId?: string|null,
 *   checkoutUrl?: string|null,
 *   naveOrderRef?: string|null,
 * }} patch
 */
export async function attachNaveCheckout(orderId, patch) {
  const supabase = getEcommerceAdminClient();
  const { error } = await supabase
    .from("ecommerce_orders")
    .update({
      nave_payment_id: patch.navePaymentId ?? null,
      checkout_url: patch.checkoutUrl ?? null,
      nave_order_ref: patch.naveOrderRef ?? null,
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (error) {
    throw new Error(error.message || "No se pudo actualizar la orden con datos de Nave.");
  }
}

/**
 * @param {string} orderId
 */
export async function getOrderById(orderId) {
  const supabase = getEcommerceAdminClient();
  const { data, error } = await supabase
    .from("ecommerce_orders")
    .select(
      "id, status, total, subtotal, envio, cantidad, talle_id, entrega_id, pago_id, nave_payment_id, creado_en, actualizado_en",
    )
    .eq("id", orderId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || "No se pudo leer la orden.");
  }
  return data;
}

/**
 * @param {string} orderId
 * @param {'pending'|'paid'|'rejected'|'cancelled'} status
 */
export async function updateOrderStatus(orderId, status) {
  const supabase = getEcommerceAdminClient();
  const { data, error } = await supabase
    .from("ecommerce_orders")
    .update({
      status,
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", orderId)
    .select("id, status")
    .maybeSingle();

  if (error) {
    throw new Error(error.message || "No se pudo actualizar el estado de la orden.");
  }
  return data;
}

/**
 * @param {{
 *   orderId?: string|null,
 *   paymentId?: string|null,
 *   status: 'pending'|'paid'|'rejected'|'cancelled',
 *   rawWebhook: unknown,
 * }} input
 */
export async function applyWebhookUpdate(input) {
  const supabase = getEcommerceAdminClient();
  const patch = {
    status: input.status,
    raw_webhook: input.rawWebhook ?? null,
    actualizado_en: new Date().toISOString(),
  };
  if (input.paymentId) {
    patch.nave_payment_id = input.paymentId;
  }

  let lookup = supabase.from("ecommerce_orders").select("id, status, talle_id, cantidad, metadata");
  if (input.orderId) {
    lookup = lookup.eq("id", input.orderId);
  } else if (input.paymentId) {
    lookup = lookup.eq("nave_payment_id", input.paymentId);
  } else {
    throw new Error("Webhook sin order_id ni payment_id.");
  }

  const { data: previous, error: lookupError } = await lookup.maybeSingle();
  if (lookupError) {
    throw new Error(lookupError.message || "No se pudo leer la orden.");
  }

  let query = supabase.from("ecommerce_orders").update(patch);
  if (input.orderId) {
    query = query.eq("id", input.orderId);
  } else {
    query = query.eq("nave_payment_id", input.paymentId);
  }

  const { data, error } = await query
    .select("id, status, talle_id, cantidad, metadata")
    .maybeSingle();
  if (error) {
    throw new Error(error.message || "No se pudo actualizar la orden.");
  }

  // Primera confirmación de pago: descontar stock de cada talle vendido.
  if (data?.status === "paid" && previous?.status !== "paid") {
    try {
      const items = Array.isArray(data.metadata?.items) ? data.metadata.items : null;
      if (items?.length || data.talle_id) {
        await descontarStockCompra({
          talleId: data.talle_id,
          cantidad: data.cantidad,
          items,
        });
      }
    } catch (stockErr) {
      console.error("[ecommerce] No se pudo descontar stock tras el pago:", stockErr);
    }
  }

  return data;
}
