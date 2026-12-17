let pending = null;
const listeners = new Set();

export function subscribeFotoPerfilCrop(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(state) {
  listeners.forEach((listener) => listener(state));
}

/**
 * Abre el editor de foto de perfil (zoom / mover).
 * @param {File} file
 * @returns {Promise<File|null>} archivo recortado, o null si cancela
 */
export function requestFotoPerfilCrop(file) {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!file) return Promise.resolve(null);

  // Sin UI montada: no bloqueamos el flujo de subida.
  if (listeners.size === 0) {
    return Promise.resolve(file);
  }

  return new Promise((resolve) => {
    if (pending) {
      pending.resolve(null);
    }
    pending = { resolve };
    emit({ open: true, file });
  });
}

/** @param {File|null} value */
export function answerFotoPerfilCrop(value) {
  if (pending) {
    pending.resolve(value || null);
    pending = null;
  }
  emit(null);
}
