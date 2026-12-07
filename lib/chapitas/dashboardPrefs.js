/** Preferencias de paneles del dashboard de clínica (orden + ocultos). */

export const DASHBOARD_PANEL_DEFS = [
  { id: "kpis", label: "Indicadores" },
  { id: "acciones", label: "Acciones rápidas" },
  { id: "citas_hoy", label: "Turnos de hoy" },
  { id: "en_espera", label: "Pacientes en espera" },
  { id: "alertas", label: "Alertas" },
  { id: "ingresos", label: "Ingresos rápidos" },
];

const DEFAULT_ORDER = DASHBOARD_PANEL_DEFS.map((p) => p.id);
const STORAGE_KEY = "aguara_clinica_dashboard_prefs_v1";

function emptyStore() {
  return {};
}

function readStore() {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : emptyStore();
  } catch {
    return emptyStore();
  }
}

function writeStore(store) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

function normalizePrefs(raw) {
  const known = new Set(DEFAULT_ORDER);
  const orderIn = Array.isArray(raw?.order) ? raw.order.map(String) : [];
  const hiddenIn = Array.isArray(raw?.hidden) ? raw.hidden.map(String) : [];

  const order = [];
  for (const id of orderIn) {
    if (known.has(id) && !order.includes(id)) order.push(id);
  }
  for (const id of DEFAULT_ORDER) {
    if (!order.includes(id)) order.push(id);
  }

  const hidden = hiddenIn.filter((id) => known.has(id) && order.includes(id));
  return { order, hidden: [...new Set(hidden)] };
}

export function getDashboardPrefs(clinicaId) {
  const store = readStore();
  const key = clinicaId || "_default";
  return normalizePrefs(store[key]);
}

export function setDashboardPrefs(clinicaId, prefs) {
  const key = clinicaId || "_default";
  const next = normalizePrefs(prefs);
  const store = readStore();
  store[key] = next;
  writeStore(store);
  return next;
}

export function panelLabel(id) {
  return DASHBOARD_PANEL_DEFS.find((p) => p.id === id)?.label || id;
}

export function visiblePanels(prefs) {
  const hidden = new Set(prefs.hidden || []);
  return (prefs.order || DEFAULT_ORDER).filter((id) => !hidden.has(id));
}

export function hiddenPanels(prefs) {
  const hidden = new Set(prefs.hidden || []);
  return (prefs.order || DEFAULT_ORDER).filter((id) => hidden.has(id));
}

export function movePanel(prefs, id, direction) {
  const order = [...(prefs.order || DEFAULT_ORDER)];
  const visible = visiblePanels({ ...prefs, order });
  const vi = visible.indexOf(id);
  if (vi < 0) return prefs;
  const swapWith = direction === "up" ? visible[vi - 1] : visible[vi + 1];
  if (!swapWith) return prefs;
  const a = order.indexOf(id);
  const b = order.indexOf(swapWith);
  if (a < 0 || b < 0) return prefs;
  [order[a], order[b]] = [order[b], order[a]];
  return { ...prefs, order };
}

export function hidePanel(prefs, id) {
  if (!(prefs.order || []).includes(id)) return prefs;
  const hidden = new Set(prefs.hidden || []);
  hidden.add(id);
  return { ...prefs, hidden: [...hidden] };
}

export function showPanel(prefs, id) {
  const hidden = (prefs.hidden || []).filter((x) => x !== id);
  return { ...prefs, hidden };
}
