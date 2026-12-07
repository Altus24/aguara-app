/**
 * Geolocalización del dispositivo para escaneos / compartir ubicación.
 * Spec: watchPosition + enableHighAccuracy + espera a precisión objetivo o timeout.
 */

/** Precisión (m) a partir de la cual no auto-enviamos GPS al tutor. */
export const GPS_AUTO_SEND_MAX_ACCURACY_M = 80;
/** Precisión (m) a partir de la cual avisamos “salí al aire libre”. */
export const GPS_LOW_ACCURACY_HINT_M = 60;

/**
 * @param {GeolocationPosition} pos
 * @returns {{ lat: number, lon: number, accuracy: number|null, mapsUrl: string }}
 */
function mapPosition(pos) {
  const lat = pos.coords.latitude;
  const lon = pos.coords.longitude;
  const accuracy =
    pos.coords.accuracy != null && Number.isFinite(pos.coords.accuracy)
      ? pos.coords.accuracy
      : null;
  return {
    lat,
    lon,
    accuracy,
    mapsUrl: `https://maps.google.com/?q=${lat},${lon}`,
  };
}

/**
 * Compara dos fixes mapeados y elige el de menor accuracy (mejor precisión).
 * Si accuracy es null, se considera peor que cualquier número finito.
 * @param {{ accuracy: number|null }|null} current
 * @param {{ accuracy: number|null }} candidate
 */
function isBetterFix(current, candidate) {
  if (!current) return true;
  const a = current.accuracy;
  const b = candidate.accuracy;
  if (b == null || !Number.isFinite(b)) return false;
  if (a == null || !Number.isFinite(a)) return true;
  return b < a;
}

/**
 * Obtiene la mejor posición GPS posible dentro de un tiempo máximo.
 * Usa watchPosition y espera hasta alcanzar targetAccuracy o agotar timeoutMs.
 *
 * @param {object} [opts]
 * @param {number} [opts.timeoutMs=15000] - Tiempo máximo total de espera
 * @param {number} [opts.targetAccuracy=40] - Precisión objetivo en metros
 * @param {number} [opts.minWait=1500] - Tiempo mínimo antes de aceptar un buen fix
 * @param {(fix: { lat: number, lon: number, accuracy: number|null, mapsUrl: string }) => void} [opts.onUpdate]
 * @returns {Promise<{ lat: number, lon: number, accuracy: number|null, mapsUrl: string }>}
 */
export function getCurrentPositionHighAccuracy({
  timeoutMs = 15000,
  targetAccuracy = 40,
  minWait = 1500,
  onUpdate,
} = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("geolocation_no_disponible"));
      return;
    }

    const startedAt = Date.now();
    /** @type {{ lat: number, lon: number, accuracy: number|null, mapsUrl: string }|null} */
    let bestFix = null;
    let settled = false;
    let watchId = null;
    let maxTimer = null;
    let safetyTimer = null;
    let minWaitTimer = null;

    const cleanup = () => {
      if (watchId != null && navigator.geolocation) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {
          /* ignore */
        }
        watchId = null;
      }
      if (maxTimer != null) {
        clearTimeout(maxTimer);
        maxTimer = null;
      }
      if (safetyTimer != null) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      if (minWaitTimer != null) {
        clearTimeout(minWaitTimer);
        minWaitTimer = null;
      }
    };

    const finishResolve = (fix) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(fix);
    };

    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err || new Error("geolocation_fallo"));
    };

    const emitUpdate = (fix) => {
      if (typeof onUpdate === "function") {
        try {
          onUpdate(fix);
        } catch {
          /* ignore UI errors */
        }
      }
    };

    const tryAcceptBest = () => {
      if (!bestFix) return false;
      const elapsed = Date.now() - startedAt;
      const accuracyOk =
        bestFix.accuracy != null &&
        Number.isFinite(bestFix.accuracy) &&
        bestFix.accuracy <= targetAccuracy;

      if (!accuracyOk) return false;

      if (elapsed >= minWait) {
        finishResolve(bestFix);
        return true;
      }

      if (minWaitTimer == null) {
        minWaitTimer = setTimeout(() => {
          minWaitTimer = null;
          if (bestFix) finishResolve(bestFix);
        }, Math.max(0, minWait - elapsed));
      }
      return false;
    };

    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const mapped = mapPosition(pos);
          if (isBetterFix(bestFix, mapped)) {
            bestFix = mapped;
            emitUpdate(bestFix);
          }
          tryAcceptBest();
        },
        (err) => {
          if (bestFix) {
            finishResolve(bestFix);
            return;
          }
          finishReject(err || new Error("geolocation_fallo"));
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: timeoutMs,
        },
      );
    } catch (err) {
      finishReject(err || new Error("geolocation_fallo"));
      return;
    }

    maxTimer = setTimeout(() => {
      if (bestFix) {
        finishResolve(bestFix);
        return;
      }
      finishReject(new Error("geolocation_timeout"));
    }, timeoutMs);

    safetyTimer = setTimeout(() => {
      if (bestFix) {
        finishResolve(bestFix);
        return;
      }
      finishReject(new Error("geolocation_timeout"));
    }, timeoutMs + 2000);
  });
}

/**
 * Alias usado al compartir ubicación (misma API / opciones).
 * @param {object} [opts]
 */
export function getPreciseDevicePosition(opts = {}) {
  return getCurrentPositionHighAccuracy({
    timeoutMs: opts.timeoutMs ?? 15000,
    targetAccuracy: opts.targetAccuracy ?? 40,
    minWait: opts.minWait ?? 1500,
    onUpdate: opts.onUpdate,
  });
}

/** Alias documentado / legacy. */
export function getPrecisePosition(opts = {}) {
  return getPreciseDevicePosition(opts);
}

export function formatAccuracyLabel(accuracyMeters) {
  if (accuracyMeters == null || !Number.isFinite(accuracyMeters)) return null;
  if (accuracyMeters < 1000) return `±${Math.round(accuracyMeters)} m`;
  return `±${(accuracyMeters / 1000).toFixed(1)} km`;
}

export function isGpsAccuracyAcceptable(
  accuracyMeters,
  maxMeters = GPS_AUTO_SEND_MAX_ACCURACY_M,
) {
  return (
    accuracyMeters != null &&
    Number.isFinite(accuracyMeters) &&
    accuracyMeters <= maxMeters
  );
}
