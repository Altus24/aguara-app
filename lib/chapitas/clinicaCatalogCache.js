/**
 * Cache en memoria de catálogos de clínica (clientes / vets / servicios)
 * para no refetcharlos en cada apertura de ficha.
 */

const TTL_MS = 60_000;
const store = new Map();

function keyOf(clinicaId, kind) {
  return `${clinicaId}:${kind}`;
}

export function getClinicaCatalogCache(clinicaId, kind) {
  if (!clinicaId) return null;
  const hit = store.get(keyOf(clinicaId, kind));
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) {
    store.delete(keyOf(clinicaId, kind));
    return null;
  }
  return hit.data;
}

export function setClinicaCatalogCache(clinicaId, kind, data) {
  if (!clinicaId) return data;
  store.set(keyOf(clinicaId, kind), { at: Date.now(), data });
  return data;
}

export function invalidateClinicaCatalogCache(clinicaId, kind = null) {
  if (!clinicaId) {
    store.clear();
    return;
  }
  if (kind) {
    store.delete(keyOf(clinicaId, kind));
    return;
  }
  for (const k of store.keys()) {
    if (k.startsWith(`${clinicaId}:`)) store.delete(k);
  }
}

export async function loadCached(clinicaId, kind, loader) {
  const cached = getClinicaCatalogCache(clinicaId, kind);
  if (cached != null) return cached;
  const data = await loader();
  return setClinicaCatalogCache(clinicaId, kind, data);
}
