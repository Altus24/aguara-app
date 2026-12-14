"use client";

import { startDevSwCleanup } from "@/lib/chapitas/devServiceWorker";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export function pushSupported() {
  if (typeof window === "undefined") return false;
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function notificationPermission() {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

/**
 * Espera a que el registration tenga worker activo (sin colgarse en .ready).
 * @param {ServiceWorkerRegistration} registration
 * @param {number} [timeoutMs]
 */
async function waitUntilActive(registration, timeoutMs = 10000) {
  if (registration.active) return registration.active;

  const worker = registration.installing || registration.waiting;
  if (worker) {
    await withTimeout(
      new Promise((resolve, reject) => {
        const onChange = () => {
          if (worker.state === "activated") {
            worker.removeEventListener("statechange", onChange);
            resolve(worker);
          } else if (worker.state === "redundant") {
            worker.removeEventListener("statechange", onChange);
            reject(new Error("El service worker quedó redundant. Recargá e intentá de nuevo."));
          }
        };
        worker.addEventListener("statechange", onChange);
        onChange();
      }),
      timeoutMs,
      "Se agotó el tiempo al activar el service worker. Recargá la página e intentá de nuevo.",
    );
    return registration.active || worker;
  }

  await withTimeout(
    navigator.serviceWorker.ready,
    timeoutMs,
    "Se agotó el tiempo al activar el service worker. Recargá la página e intentá de nuevo.",
  );
  return registration.active;
}

async function getRegistration() {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Este navegador no soporta notificaciones push.");
  }

  // Evita carrera con el unregister de desarrollo en PwaProvider:
  // si el cleanup aún no arrancó, lo inicia acá y espera a que termine.
  await withTimeout(
    startDevSwCleanup(),
    8000,
    "La limpieza del service worker de desarrollo tardó demasiado. Recargá e intentá de nuevo.",
  );

  let registration = await withTimeout(
    navigator.serviceWorker.getRegistration(),
    8000,
    "No se pudo consultar el service worker a tiempo.",
  );

  if (!registration) {
    registration = await withTimeout(
      navigator.serviceWorker.register("/sw.js"),
      10000,
      "No se pudo registrar el service worker a tiempo.",
    );
  }

  await waitUntilActive(registration, 12000);
  const fresh =
    (await withTimeout(
      navigator.serviceWorker.getRegistration(),
      5000,
      "No se pudo verificar el service worker a tiempo.",
    )) || registration;

  if (!fresh.active) {
    throw new Error(
      "El service worker no quedó activo. Recargá la página e intentá activar push de nuevo.",
    );
  }
  return fresh;
}

async function fetchVapidPublicKey() {
  const res = await withTimeout(
    fetch("/api/push/vapid-public-key"),
    10000,
    "No se pudo obtener la clave VAPID a tiempo.",
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.publicKey) {
    throw new Error(
      data.error === "vapid_no_configurado" || /vapid/i.test(String(data.error || ""))
        ? "Faltan las claves VAPID en el servidor (.env). Pedile a quien administra Aguará que las configure."
        : data.error || "No se pudo obtener la clave VAPID.",
    );
  }
  return data.publicKey;
}

/**
 * @param {{ audience: 'tutor'|'clinica', audienceId: string }} input
 */
export async function enablePushNotifications({ audience, audienceId }) {
  return withTimeout(
    enablePushNotificationsInner({ audience, audienceId }),
    45000,
    "La activación de notificaciones tardó demasiado. Recargá la página e intentá de nuevo.",
  );
}

async function enablePushNotificationsInner({ audience, audienceId }) {
  if (!pushSupported()) {
    throw new Error("Las notificaciones push no están disponibles en este dispositivo.");
  }
  if (!audienceId) throw new Error("Falta el destinatario de la suscripción.");

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await withTimeout(
      Notification.requestPermission(),
      20000,
      "El navegador no respondió al permiso de notificaciones. Revisá si hay un diálogo bloqueado y reintentá.",
    );
  }
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Permiso de notificaciones bloqueado en el navegador."
        : "No se otorgó permiso para notificaciones.",
    );
  }

  const registration = await getRegistration();
  const publicKey = await fetchVapidPublicKey();

  let subscription = await withTimeout(
    registration.pushManager.getSubscription(),
    8000,
    "No se pudo leer la suscripción push a tiempo.",
  );
  if (!subscription) {
    subscription = await withTimeout(
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }),
      15000,
      "No se pudo crear la suscripción push a tiempo. Recargá e intentá de nuevo.",
    );
  }

  const json = subscription.toJSON();
  const res = await withTimeout(
    fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience,
        audienceId,
        endpoint: json.endpoint,
        keys: json.keys,
      }),
    }),
    15000,
    "No se pudo guardar la suscripción en el servidor a tiempo.",
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "No se pudo guardar la suscripción push.");
  }
  return { subscription, permission: "granted" };
}

export async function disablePushNotifications() {
  if (!pushSupported()) return;
  await startDevSwCleanup().catch(() => {});
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription?.();
  if (!subscription) return;

  const endpoint = subscription.endpoint;
  try {
    await subscription.unsubscribe();
  } catch {
    /* ignore */
  }
  await fetch("/api/push/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  }).catch(() => {});
}

export async function hasActivePushSubscription() {
  if (!pushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager?.getSubscription?.();
    return Boolean(sub);
  } catch {
    return false;
  }
}

export function iosPushHint() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean(navigator.standalone);
  return isIos && !standalone;
}
