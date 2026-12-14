"use client";

/** Promesa compartida: en dev el PWA limpia SWs viejos; push debe esperar. */
let cleanupPromise = null;

/**
 * En desarrollo desregistra SWs previos (cache Turbopack) una sola vez.
 * En producción no hace nada.
 * @returns {Promise<void>}
 */
export function startDevSwCleanup() {
  if (typeof window === "undefined") return Promise.resolve();
  if (process.env.NODE_ENV !== "development") return Promise.resolve();
  if (cleanupPromise) return cleanupPromise;

  cleanupPromise = (async () => {
    if (!("serviceWorker" in navigator)) return;
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("aguara-shell"))
          .map((k) => caches.delete(k).catch(() => false)),
      );
    }
  })();

  return cleanupPromise;
}

/** @returns {Promise<void>} */
export function waitForDevSwCleanup() {
  if (process.env.NODE_ENV !== "development") return Promise.resolve();
  return cleanupPromise || Promise.resolve();
}
