import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  DEFAULT_QR_ESTILO,
  estiloSinPx,
  loadQrEstilo,
  loadQrPlantillas,
  getActivePlantillaId,
  normalizeQrEstilo,
} from "@/lib/chapitas/qrEstilo";
import {
  loadAllTiradaConfigs,
  normalizeTiradaConfig,
} from "@/lib/chapitas/tiradaConfig";

const LS_ESTILO = "aguara_qr_estilo_v4";
const LS_PLANTILLAS = "aguara_qr_plantillas_v1";
const LS_ACTIVA = "aguara_qr_plantilla_activa_v1";
const LS_TIRADAS = "aguara_tirada_config_v1";

/** @typedef {{
 *   estilo: object,
 *   plantillas: Array<{id: string, nombre: string, estilo: object, actualizado_en?: string|null}>,
 *   plantilla_activa_id: string|null,
 *   tiradas: Record<string, {cantidad: number, plantilla_id: string|null}>
 * }} AdminQrConfigSnapshot */

function persistEstiloRaw(estilo) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LS_ESTILO, JSON.stringify(estiloSinPx(estilo)));
}

function persistPlantillasRaw(list) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LS_PLANTILLAS, JSON.stringify(list));
}

function persistActivaRaw(id) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(LS_ACTIVA, id);
  else window.localStorage.removeItem(LS_ACTIVA);
}

function persistTiradasRaw(map) {
  if (typeof window === "undefined") return;
  const toSave = {};
  for (const [key, value] of Object.entries(map || {})) {
    toSave[String(key)] = {
      cantidad: value.cantidad,
      plantilla_id: value.plantilla_id ?? null,
    };
  }
  if (!Object.keys(toSave).length) {
    window.localStorage.removeItem(LS_TIRADAS);
    return;
  }
  window.localStorage.setItem(LS_TIRADAS, JSON.stringify(toSave));
}

export function snapshotAdminQrConfigFromLocal() {
  /** @type {AdminQrConfigSnapshot} */
  const snap = {
    estilo: estiloSinPx(loadQrEstilo()),
    plantillas: loadQrPlantillas().map((p) => ({
      id: p.id,
      nombre: p.nombre,
      estilo: estiloSinPx(p.estilo || {}),
      actualizado_en: p.actualizado_en || null,
    })),
    plantilla_activa_id: getActivePlantillaId(),
    tiradas: {},
  };
  const tiradas = loadAllTiradaConfigs();
  for (const [key, value] of Object.entries(tiradas)) {
    snap.tiradas[String(key)] = {
      cantidad: value.cantidad,
      plantilla_id: value.plantilla_id ?? null,
    };
  }
  return snap;
}

export function applyAdminQrConfigToLocal(raw) {
  const snap = normalizeAdminQrConfig(raw);
  // Escritura directa: no usar save* (evitar persist remoto recursivo al hidratar).
  persistEstiloRaw(snap.estilo);
  persistPlantillasRaw(snap.plantillas);
  persistActivaRaw(snap.plantilla_activa_id);
  persistTiradasRaw(snap.tiradas);
  return snap;
}

export function normalizeAdminQrConfig(raw = {}) {
  const estilo = normalizeQrEstilo(raw.estilo || DEFAULT_QR_ESTILO);
  const plantillas = Array.isArray(raw.plantillas)
    ? raw.plantillas
        .map((item) => ({
          id: String(item?.id || `tpl_${Math.random().toString(36).slice(2, 9)}`),
          nombre: String(item?.nombre || "Sin nombre").slice(0, 60),
          estilo: estiloSinPx(item?.estilo || {}),
          actualizado_en: item?.actualizado_en || null,
        }))
        .filter((p) => p.nombre)
    : [];
  const tiradas = {};
  if (raw.tiradas && typeof raw.tiradas === "object") {
    for (const [key, value] of Object.entries(raw.tiradas)) {
      const n = normalizeTiradaConfig(value || {});
      tiradas[String(key)] = {
        cantidad: n.cantidad,
        plantilla_id: n.plantilla_id,
      };
    }
  }
  return {
    estilo: estiloSinPx(estilo),
    plantillas,
    plantilla_activa_id: raw.plantilla_activa_id
      ? String(raw.plantilla_activa_id)
      : null,
    tiradas,
  };
}

function isEmptyRemoteConfig(raw) {
  if (!raw || typeof raw !== "object") return true;
  if (Object.keys(raw).length === 0) return true;
  const hasPlantillas = Array.isArray(raw.plantillas) && raw.plantillas.length > 0;
  const hasTiradas =
    raw.tiradas &&
    typeof raw.tiradas === "object" &&
    Object.keys(raw.tiradas).length > 0;
  const hasEstilo = Boolean(raw.estilo && typeof raw.estilo === "object");
  return !hasPlantillas && !hasTiradas && !hasEstilo;
}

function hasMeaningfulLocal(snap) {
  if (!snap) return false;
  if (snap.plantillas?.length) return true;
  if (Object.keys(snap.tiradas || {}).length) return true;
  if (snap.plantilla_activa_id) return true;
  try {
    return (
      JSON.stringify(estiloSinPx(snap.estilo || {})) !==
      JSON.stringify(estiloSinPx(DEFAULT_QR_ESTILO))
    );
  } catch {
    return false;
  }
}

export async function fetchAdminQrConfig() {
  const { data, error } = await supabase
    .from("admin_qr_config")
    .select("config, actualizado_en")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    if (/admin_qr_config|schema cache|does not exist/i.test(error.message || "")) {
      return null;
    }
    throw new Error(error.message || "No se pudo cargar la config del admin.");
  }
  if (!data) return null;
  return {
    config: normalizeAdminQrConfig(data.config || {}),
    actualizado_en: data.actualizado_en || null,
    rawEmpty: isEmptyRemoteConfig(data.config || {}),
  };
}

export async function saveAdminQrConfig(snapshotInput) {
  const config = normalizeAdminQrConfig(
    snapshotInput || snapshotAdminQrConfigFromLocal(),
  );
  const { data, error } = await supabase
    .from("admin_qr_config")
    .upsert(
      {
        id: 1,
        config,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("config, actualizado_en")
    .single();

  if (error) {
    if (/admin_qr_config|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "Falta la tabla admin_qr_config. Ejecutá supabase/chapitas/83_admin_qr_config.sql en Supabase.",
      );
    }
    throw new Error(error.message || "No se pudo guardar la config del admin.");
  }
  return {
    config: normalizeAdminQrConfig(data?.config || config),
    actualizado_en: data?.actualizado_en || null,
  };
}

/**
 * Trae la config compartida a esta PC.
 * Si el servidor está vacío y hay datos locales, migra local → remoto una vez.
 */
export async function hydrateAdminQrConfig() {
  const local = snapshotAdminQrConfigFromLocal();
  let remote;
  try {
    remote = await fetchAdminQrConfig();
  } catch (err) {
    // Sin tabla / sin red: seguir con local.
    return {
      config: local,
      source: "local",
      error: err instanceof Error ? err.message : String(err),
    };
  }

  if (!remote) {
    return { config: local, source: "local", missingTable: true };
  }

  if (remote.rawEmpty && hasMeaningfulLocal(local)) {
    const saved = await saveAdminQrConfig(local);
    applyAdminQrConfigToLocal(saved.config);
    return { config: saved.config, source: "migrated", actualizado_en: saved.actualizado_en };
  }

  if (!remote.rawEmpty) {
    applyAdminQrConfigToLocal(remote.config);
    return {
      config: remote.config,
      source: "remote",
      actualizado_en: remote.actualizado_en,
    };
  }

  return { config: local, source: "local", actualizado_en: remote.actualizado_en };
}

/** Guarda el estado actual de localStorage en Supabase (todas las PCs). */
export async function persistAdminQrConfig() {
  const saved = await saveAdminQrConfig(snapshotAdminQrConfigFromLocal());
  return saved;
}

let persistTimer = null;

/** Debounce para mutaciones en cadena. */
export function schedulePersistAdminQrConfig(delayMs = 400) {
  if (typeof window === "undefined") return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    void persistAdminQrConfig().catch((err) => {
      console.error("[adminQrConfig] persist", err);
    });
  }, delayMs);
}
