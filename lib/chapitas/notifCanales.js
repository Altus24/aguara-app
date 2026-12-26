export const CANAL_OPTS = [
  { id: "app", label: "App / notificación en el celular" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "email", label: "Mail" },
];

const CANAL_IDS = new Set(CANAL_OPTS.map((opt) => opt.id));

/** Normaliza la lista de canales; si queda vacía, usa App. */
export function normalizeNotifCanales(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const id = String(raw || "").trim();
    if (!CANAL_IDS.has(id) || out.includes(id)) continue;
    out.push(id);
  }
  return out.length ? out : ["app"];
}

export function labelsFromCanales(list) {
  const set = new Set(normalizeNotifCanales(list));
  const labels = CANAL_OPTS.filter((opt) => set.has(opt.id)).map((opt) => opt.label);
  return labels.length ? labels.join(" · ") : "—";
}

export function toggleCanal(list, id) {
  const current = Array.isArray(list) ? list : [];
  return current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
}
