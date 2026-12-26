import { createClient } from "@supabase/supabase-js";

import { enviarEmailAviso } from "@/lib/chapitas/enviarEmailAviso";
import { enviarWhatsAppAviso } from "@/lib/chapitas/enviarWhatsAppAviso";
import { normalizeNotifCanales } from "@/lib/chapitas/notifCanales";
import { sendPushToAudience } from "@/lib/chapitas/webPush";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase no configurado para notificaciones.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function leerDestinatario(audience, audienceId) {
  const supabase = getSupabaseAdmin();
  if (audience === "clinica") {
    let { data, error } = await supabase
      .from("clinicas")
      .select("id, email, telefono, notif_canales")
      .eq("id", audienceId)
      .maybeSingle();
    if (error && /notif_canales|schema cache|does not exist/i.test(error.message || "")) {
      ({ data, error } = await supabase
        .from("clinicas")
        .select("id, email, telefono")
        .eq("id", audienceId)
        .maybeSingle());
    }
    if (error) throw new Error(error.message || "No se pudo leer la clínica.");
    return data
      ? {
          email: data.email,
          telefono: data.telefono,
          canales: normalizeNotifCanales(data.notif_canales),
        }
      : null;
  }

  let { data, error } = await supabase
    .from("tutores")
    .select("id, email, telefono, recordatorio_canales")
    .eq("id", audienceId)
    .maybeSingle();
  if (error && /recordatorio_canales|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("tutores")
      .select("id, email, telefono")
      .eq("id", audienceId)
      .maybeSingle());
  }
  if (error) throw new Error(error.message || "No se pudo leer el tutor.");
  return data
    ? {
        email: data.email,
        telefono: data.telefono,
        canales: normalizeNotifCanales(data.recordatorio_canales),
      }
    : null;
}

/**
 * Envía push + mail + WhatsApp según los canales del destinatario.
 * El aviso in-app ya se insertó antes; acá no se bloquea el flujo si un canal falla.
 * @param {{ audience: 'tutor'|'clinica', audienceId: string, title: string, body?: string, url?: string, tag?: string }} payload
 */
export async function enviarNotificacionAudiencia(payload) {
  const audience = payload?.audience === "clinica" ? "clinica" : "tutor";
  const audienceId = String(payload?.audienceId || "").trim();
  const title = String(payload?.title || "").trim() || "Aguará";
  if (!audienceId) return { skipped: "sin_destinatario" };

  const dest = await leerDestinatario(audience, audienceId);
  if (!dest) return { skipped: "no_encontrado" };

  const canales = dest.canales;
  const result = {
    push: { skipped: "canal_app" },
    email: { skipped: "canal_email" },
    whatsapp: { skipped: "canal_whatsapp" },
  };

  const jobs = [];

  // Tutor: el push se mantiene como hasta ahora. Clínica: solo si eligió App.
  const mandarPush = audience === "tutor" || canales.includes("app");
  if (mandarPush) {
    jobs.push(
      sendPushToAudience({
        audience,
        audienceId,
        title,
        body: payload.body || "",
        url: payload.url,
        tag: payload.tag,
      })
        .then((push) => {
          result.push = push;
        })
        .catch((err) => {
          result.push = { error: err?.message || "push" };
        }),
    );
  }

  if (canales.includes("email") && dest.email) {
    jobs.push(
      enviarEmailAviso({
        to: dest.email,
        subject: title,
        body: payload.body || "",
        url: payload.url,
      })
        .then((email) => {
          result.email = email;
        })
        .catch((err) => {
          console.warn("[notif email]", err?.message || err);
          result.email = { error: err?.message || "email" };
        }),
    );
  }

  if (canales.includes("whatsapp") && dest.telefono) {
    jobs.push(
      enviarWhatsAppAviso({
        to: dest.telefono,
        title,
        body: payload.body || "",
        url: payload.url,
      })
        .then((whatsapp) => {
          result.whatsapp = whatsapp;
        })
        .catch((err) => {
          console.warn("[notif whatsapp]", err?.message || err);
          result.whatsapp = { error: err?.message || "whatsapp" };
        }),
    );
  }

  await Promise.all(jobs);
  return result;
}
