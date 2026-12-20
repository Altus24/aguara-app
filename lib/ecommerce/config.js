import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  ENTREGAS as DEFAULT_ENTREGAS,
  ENVIO_GRATIS_DESDE as DEFAULT_ENVIO_GRATIS,
  PAGOS as DEFAULT_PAGOS,
  PRECIO_ENVIO_ARS as DEFAULT_ENVIO,
  PRECIO_IDENTIFICADOR_ARS as DEFAULT_PRECIO,
  PRODUCTO_NOMBRE as DEFAULT_PRODUCTO,
  TALLES as DEFAULT_TALLES,
} from "@/lib/ecommerce/catalog";

export const DEFAULT_ECOMMERCE_CONFIG = {
  producto_nombre: DEFAULT_PRODUCTO,
  precio_identificador_ars: DEFAULT_PRECIO,
  precio_envio_ars: DEFAULT_ENVIO,
  envio_gratis_desde: DEFAULT_ENVIO_GRATIS,
  talles: DEFAULT_TALLES.map((t) => ({ ...t, activo: true, stock: t.stock ?? null })),
  entregas: DEFAULT_ENTREGAS.map((e) => ({ ...e, activo: true })),
  pagos: DEFAULT_PAGOS.map((p) => ({ ...p, activo: true })),
  pago_qr_url: "",
  transferencia_alias: "",
  transferencia_cbu: "",
  transferencia_titular: "",
  transferencia_banco: "",
};

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeStock(raw) {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return null;
  return Math.max(0, n);
}

function normalizeTalles(raw) {
  const list = Array.isArray(raw) ? raw : DEFAULT_ECOMMERCE_CONFIG.talles;
  return list
    .map((t, i) => ({
      id: String(t?.id || `T${i + 1}`).trim().toUpperCase() || `T${i + 1}`,
      label: String(t?.label || "").trim() || `Talle ${i + 1}`,
      descripcion: String(t?.descripcion || "").trim(),
      activo: t?.activo !== false,
      stock: normalizeStock(t?.stock),
    }))
    .filter((t) => t.id);
}

function normalizeEntregas(raw, precioEnvio, envioGratisDesde) {
  const list = Array.isArray(raw) ? raw : DEFAULT_ECOMMERCE_CONFIG.entregas;
  return list.map((e) => {
    const id = String(e?.id || "").trim() || "retiro";
    const isEnvio = id === "envio";
    return {
      id,
      label: String(e?.label || "").trim() || (isEnvio ? "Envío a Domicilio" : "Retiro"),
      descripcion:
        String(e?.descripcion || "").trim() ||
        (isEnvio
          ? `$${Number(precioEnvio).toLocaleString("es-AR")} — GRATIS en ${envioGratisDesde}+ unidades`
          : "Gratis"),
      costo: isEnvio ? Number(precioEnvio) || 0 : Number(e?.costo) || 0,
      activo: e?.activo !== false,
    };
  });
}

function normalizePagos(raw) {
  const list = Array.isArray(raw) ? raw : DEFAULT_ECOMMERCE_CONFIG.pagos;
  return list.map((p, i) => ({
    id: String(p?.id || `pago_${i + 1}`).trim() || `pago_${i + 1}`,
    label: String(p?.label || "").trim() || `Método ${i + 1}`,
    descripcion: String(p?.descripcion || "").trim(),
    icon: String(p?.icon || "qr").trim() || "qr",
    activo: p?.activo !== false,
  }));
}

export function normalizeEcommerceConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const precio = Math.max(
    0,
    num(src.precio_identificador_ars, DEFAULT_ECOMMERCE_CONFIG.precio_identificador_ars),
  );
  const envio = Math.max(
    0,
    num(src.precio_envio_ars, DEFAULT_ECOMMERCE_CONFIG.precio_envio_ars),
  );
  const gratisDesde = Math.max(
    1,
    Math.round(num(src.envio_gratis_desde, DEFAULT_ECOMMERCE_CONFIG.envio_gratis_desde)),
  );

  return {
    producto_nombre:
      String(src.producto_nombre || "").trim() || DEFAULT_ECOMMERCE_CONFIG.producto_nombre,
    precio_identificador_ars: precio,
    precio_envio_ars: envio,
    envio_gratis_desde: gratisDesde,
    talles: normalizeTalles(src.talles),
    entregas: normalizeEntregas(src.entregas, envio, gratisDesde),
    pagos: normalizePagos(src.pagos),
    pago_qr_url: String(src.pago_qr_url || "").trim(),
    transferencia_alias: String(src.transferencia_alias || "").trim(),
    transferencia_cbu: String(src.transferencia_cbu || "").trim(),
    transferencia_titular: String(src.transferencia_titular || "").trim(),
    transferencia_banco: String(src.transferencia_banco || "").trim(),
  };
}

export function catalogFromConfig(configInput) {
  const cfg = normalizeEcommerceConfig(configInput);
  return {
    PRODUCTO_NOMBRE: cfg.producto_nombre,
    PRECIO_IDENTIFICADOR_ARS: cfg.precio_identificador_ars,
    PRECIO_ENVIO_ARS: cfg.precio_envio_ars,
    ENVIO_GRATIS_DESDE: cfg.envio_gratis_desde,
    TALLES: cfg.talles.filter((t) => t.activo),
    ENTREGAS: cfg.entregas.filter((e) => e.activo),
    PAGOS: cfg.pagos.filter((p) => p.activo),
    pago_qr_url: cfg.pago_qr_url,
    transferencia: {
      alias: cfg.transferencia_alias,
      cbu: cfg.transferencia_cbu,
      titular: cfg.transferencia_titular,
      banco: cfg.transferencia_banco,
    },
  };
}

export function calcularTotalesConConfig(configInput, { talleId, entregaId, cantidad = 1 }) {
  const cat = catalogFromConfig(configInput);
  const talle = cat.TALLES.find((t) => t.id === talleId) || cat.TALLES[0];
  const entrega = cat.ENTREGAS.find((e) => e.id === entregaId) || cat.ENTREGAS[0];
  const qty = Math.max(1, Math.min(20, Number(cantidad) || 1));
  const subtotal = cat.PRECIO_IDENTIFICADOR_ARS * qty;
  let envio = 0;
  if (entrega?.id === "envio") {
    envio = qty >= cat.ENVIO_GRATIS_DESDE ? 0 : cat.PRECIO_ENVIO_ARS;
  }
  return {
    talle,
    entrega,
    cantidad: qty,
    subtotal,
    envio,
    total: subtotal + envio,
    catalog: cat,
  };
}

export async function loadEcommerceConfig() {
  const { data, error } = await supabase
    .from("ecommerce_config")
    .select("config")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    if (/ecommerce_config|schema cache|does not exist/i.test(error.message || "")) {
      return normalizeEcommerceConfig(DEFAULT_ECOMMERCE_CONFIG);
    }
    throw new Error(error.message || "No se pudo cargar la configuración de compra.");
  }

  return normalizeEcommerceConfig({
    ...DEFAULT_ECOMMERCE_CONFIG,
    ...(data?.config || {}),
  });
}

export async function saveEcommerceConfig(configInput) {
  const config = normalizeEcommerceConfig(configInput);
  const { data, error } = await supabase
    .from("ecommerce_config")
    .upsert(
      {
        id: 1,
        config,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("config")
    .single();

  if (error) {
    if (/ecommerce_config|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "Falta la tabla ecommerce_config. Ejecutá supabase/chapitas/64_ecommerce_config.sql.",
      );
    }
    throw new Error(error.message || "No se pudo guardar la configuración.");
  }

  return normalizeEcommerceConfig(data?.config || config);
}

export async function uploadPagoQr(file) {
  if (!file) throw new Error("Seleccioná una imagen del QR.");
  const ext = String(file.name || "").split(".").pop()?.toLowerCase() || "png";
  const safeExt = ["jpg", "jpeg", "png", "webp", "svg"].includes(ext) ? ext : "png";
  const path = `pago-qr/${Date.now()}.${safeExt}`;

  const { error: uploadError } = await supabase.storage
    .from("ecommerce-assets")
    .upload(path, file, {
      contentType: file.type || "image/png",
      upsert: true,
    });

  if (uploadError) {
    if (/bucket not found/i.test(uploadError.message || "")) {
      throw new Error(
        "Falta el bucket ecommerce-assets. Ejecutá supabase/chapitas/64_ecommerce_config.sql.",
      );
    }
    throw new Error(uploadError.message || "No se pudo subir el QR de pago.");
  }

  const { data } = supabase.storage.from("ecommerce-assets").getPublicUrl(path);
  return data?.publicUrl || "";
}
