/** Preferencia de densidad / ancho del panel (clínica o tutor). */

export const PANEL_VISTA_AUTO = "auto";
export const PANEL_VISTA_MOBILE = "mobile";
export const PANEL_VISTA_TABLET = "tablet";
export const PANEL_VISTA_DESKTOP = "desktop";

export const PANEL_VISTAS = [
  {
    id: PANEL_VISTA_AUTO,
    label: "Automática",
    desc: "Se adapta al tamaño real de la pantalla",
  },
  {
    id: PANEL_VISTA_MOBILE,
    label: "Móvil",
    desc: "Panel compacto, una columna",
  },
  {
    id: PANEL_VISTA_TABLET,
    label: "Tablet",
    desc: "Ancho intermedio, más aire",
  },
  {
    id: PANEL_VISTA_DESKTOP,
    label: "Escritorio",
    desc: "Panel amplio, mejor aprovechamiento",
  },
];

const STORAGE_KEY = "aguara_panel_vista_v1";
const VALID = new Set(PANEL_VISTAS.map((v) => v.id));

function emptyStore() {
  return { clinica: {}, tutor: {} };
}

function readStore() {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    return {
      clinica: parsed?.clinica && typeof parsed.clinica === "object" ? parsed.clinica : {},
      tutor: parsed?.tutor && typeof parsed.tutor === "object" ? parsed.tutor : {},
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore quota / private mode */
  }
}

export function normalizePanelVista(value) {
  const id = String(value || "").trim().toLowerCase();
  return VALID.has(id) ? id : PANEL_VISTA_AUTO;
}

/**
 * @param {"clinica"|"tutor"} audience
 * @param {string} [audienceId]
 */
export function getPanelVista(audience, audienceId) {
  const store = readStore();
  const bucket = audience === "tutor" ? store.tutor : store.clinica;
  const key = audienceId || "_default";
  return normalizePanelVista(bucket[key] || bucket._default);
}

/**
 * @param {"clinica"|"tutor"} audience
 * @param {string} [audienceId]
 * @param {string} vista
 */
export function setPanelVista(audience, audienceId, vista) {
  const nextVista = normalizePanelVista(vista);
  const store = readStore();
  const bucketKey = audience === "tutor" ? "tutor" : "clinica";
  const key = audienceId || "_default";
  store[bucketKey] = { ...store[bucketKey], [key]: nextVista };
  writeStore(store);
  return nextVista;
}

export function panelShellClassName(audience, vista) {
  const mode = normalizePanelVista(vista);
  const base =
    audience === "tutor"
      ? "panel-shell panel-shell--tutor"
      : "panel-shell panel-shell--clinica";
  return `${base} panel-vista-${mode}`;
}
