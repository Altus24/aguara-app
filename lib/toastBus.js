const listeners = new Set();
let seq = 0;

export function subscribeToast(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(toast) {
  listeners.forEach((listener) => listener(toast));
}

/**
 * Toast flotante (no desplaza el layout).
 * @param {{ message: string, variant?: 'success'|'error'|'info', durationMs?: number }} opts
 */
export function showToast({ message, variant = 'success', durationMs = 3200 } = {}) {
  const text = String(message || '').trim();
  if (!text || typeof window === 'undefined') return;
  if (listeners.size === 0) return;
  seq += 1;
  emit({
    id: seq,
    message: text,
    variant,
    durationMs: Number(durationMs) > 0 ? Number(durationMs) : 3200,
  });
}

export function showSuccessToast(message, durationMs) {
  showToast({ message, variant: 'success', durationMs });
}

export function showErrorToast(message, durationMs) {
  showToast({ message, variant: 'error', durationMs });
}
