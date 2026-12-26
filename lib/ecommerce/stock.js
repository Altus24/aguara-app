import { normalizarItemsPedido, stockDisponibleTalle } from "@/lib/ecommerce/catalog";
import { normalizeEcommerceConfig } from "@/lib/ecommerce/config";
import { getEcommerceAdminClient } from "@/lib/ecommerce/supabaseAdmin";

/**
 * Resta unidades vendidas del stock de cada talle. Si el talle no tiene tope, no cambia nada.
 * Usa service role (webhook / checkout no tienen sesión de superadmin).
 */
export async function descontarStockCompra({ talleId, cantidad, items } = {}) {
  const supabase = getEcommerceAdminClient();
  const { data, error } = await supabase
    .from("ecommerce_config")
    .select("config")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    if (/ecommerce_config|schema cache|does not exist/i.test(error.message || "")) {
      return null;
    }
    throw new Error(error.message || "No se pudo leer el stock de compra online.");
  }

  const config = normalizeEcommerceConfig(data?.config || {});
  const lineas = normalizarItemsPedido({
    items,
    talleId,
    cantidad,
    catalog: { TALLES: config.talles },
  });
  if (!lineas.length) return config;

  const qtyById = new Map(lineas.map((item) => [item.talleId, item.cantidad]));
  let changed = false;
  const talles = config.talles.map((talle) => {
    const qty = qtyById.get(talle.id);
    if (!qty) return talle;
    const stock = stockDisponibleTalle(talle);
    if (stock == null) return talle;
    changed = true;
    return { ...talle, stock: Math.max(0, stock - qty) };
  });

  if (!changed) return config;

  const next = normalizeEcommerceConfig({ ...config, talles });
  const { error: saveError } = await supabase.from("ecommerce_config").upsert(
    {
      id: 1,
      config: next,
      actualizado_en: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (saveError) {
    throw new Error(saveError.message || "No se pudo actualizar el stock de compra online.");
  }
  return next;
}
