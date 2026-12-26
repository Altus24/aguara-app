"use client";

import { useEffect, useRef, useState } from "react";

import {
  coordsDesdeMapsUrl,
  esMapsUrlCorta,
  mapsUrlDesdeCoords,
  mergeDireccionConAltura,
  reverseGeocodeCoords,
  searchDirecciones,
} from "@/lib/chapitas/clinicaCercania";
import {
  IncompleteDot,
  withIncompleteFieldClass,
} from "@/components/clinica/ui";
import HelpHint from "@/components/shared/HelpHint";
import {
  GPS_AUTO_SEND_MAX_ACCURACY_M,
  formatAccuracyLabel,
  getCurrentPositionHighAccuracy,
  isGpsAccuracyAcceptable,
} from "@/lib/chapitas/deviceGeo";

const DEFAULT_CENTER = { lat: -32.8895, lon: -68.8458 }; // Mendoza
const ZOOM_DEFAULT = 14;
const ZOOM_ADDRESS = 17;
const ZOOM_CITY = 13;

function zoomFromPlace(place) {
  if (!place) return ZOOM_ADDRESS;
  if (place.bbox) {
    const latSpan = Math.abs(place.bbox.north - place.bbox.south);
    const lonSpan = Math.abs(place.bbox.east - place.bbox.west);
    const span = Math.max(latSpan, lonSpan);
    if (span <= 0.002) return 18;
    if (span <= 0.006) return 17;
    if (span <= 0.02) return 15;
    if (span <= 0.05) return 13;
    return ZOOM_CITY;
  }
  return place.hasHouseNumber ? ZOOM_ADDRESS : ZOOM_DEFAULT;
}

/**
 * Dirección + mapa Leaflet/OSM (gratis, sin API key).
 * Leaflet se importa solo en el cliente para evitar "window is not defined" en SSR.
 */
export default function MapLocationPicker({
  address = "",
  onAddressChange,
  mapsUrl = "",
  onMapsUrlChange,
  provinciaHint = "Mendoza",
  fieldClass = "",
  id = "maps-address",
  disabled = false,
  required = false,
}) {
  const mapNodeRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const leafletRef = useRef(null);
  const reverseSeq = useRef(0);
  const searchSeq = useRef(0);
  const searchTimer = useRef(null);
  const pasteTimer = useRef(null);
  const abortRef = useRef(null);
  const skipSearchRef = useRef(false);
  const setCoordsRef = useRef(null);

  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState("info");
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [accuracyM, setAccuracyM] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showCoords, setShowCoords] = useState(false);
  const [latInput, setLatInput] = useState("");
  const [lonInput, setLonInput] = useState("");
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");

  const initialCoords = coordsDesdeMapsUrl(mapsUrl) || null;
  const [pin, setPin] = useState(() => initialCoords);

  useEffect(() => {
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      if (pasteTimer.current) clearTimeout(pasteTimer.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    const fromUrl = coordsDesdeMapsUrl(mapsUrl);
    if (!fromUrl) return;
    setPin((prev) => {
      if (
        prev &&
        Math.abs(prev.lat - fromUrl.lat) < 1e-7 &&
        Math.abs(prev.lon - fromUrl.lon) < 1e-7
      ) {
        return prev;
      }
      return fromUrl;
    });
    setLatInput(String(fromUrl.lat));
    setLonInput(String(fromUrl.lon));
  }, [mapsUrl]);

  // Init Leaflet solo en cliente (dynamic import).
  useEffect(() => {
    let cancelled = false;
    const start = pin || DEFAULT_CENTER;

    async function init() {
      if (!mapNodeRef.current || mapRef.current) return;
      try {
        const L = (await import("leaflet")).default;
        await import("leaflet/dist/leaflet.css");
        if (cancelled || !mapNodeRef.current) return;
        leafletRef.current = L;

        // Sin CSS transform: en el zoom de Leaflet los transform anidados hacen “bailar” el pin.
        // La punta queda en el borde inferior; iconAnchor apunta ahí.
        if (!document.getElementById("aguara-leaflet-pin-css")) {
          const style = document.createElement("style");
          style.id = "aguara-leaflet-pin-css";
          style.textContent = `
            .aguara-map-pin.leaflet-div-icon {
              background: transparent;
              border: none;
            }
            .aguara-map-pin-inner {
              width: 36px;
              height: 40px;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: flex-end;
              box-sizing: border-box;
            }
            .aguara-map-pin-label {
              background: #f37021;
              color: #fff;
              border: 2px solid #fff;
              border-radius: 999px;
              padding: 2px 6px;
              font: 700 10px/1.1 system-ui, sans-serif;
              box-shadow: 0 1px 4px rgba(0,0,0,.25);
              white-space: nowrap;
            }
            .aguara-map-pin-tip {
              width: 0;
              height: 0;
              border-left: 6px solid transparent;
              border-right: 6px solid transparent;
              border-top: 8px solid #f37021;
              margin-top: 1px;
              filter: drop-shadow(0 1px 1px rgba(0,0,0,.2));
            }
          `;
          document.head.appendChild(style);
        }

        const pinIcon = L.divIcon({
          className: "aguara-map-pin",
          html: `<div class="aguara-map-pin-inner"><span class="aguara-map-pin-label">Pin</span><span class="aguara-map-pin-tip"></span></div>`,
          iconSize: [36, 40],
          iconAnchor: [18, 40],
        });

        const map = L.map(mapNodeRef.current, {
          center: [start.lat, start.lon],
          zoom: pin ? ZOOM_ADDRESS : ZOOM_DEFAULT,
          zoomControl: true,
          // Zoom con rueda centrado en el cursor; el marker sigue la lat/lng fija.
          scrollWheelZoom: true,
        });
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);

        map.on("click", (event) => {
          if (disabled) return;
          void setCoordsRef.current?.(event.latlng.lat, event.latlng.lng, {
            source: "click",
            recenter: false,
          });
        });

        if (pin) {
          markerRef.current = L.marker([pin.lat, pin.lon], {
            icon: pinIcon,
            draggable: !disabled,
          }).addTo(map);
          markerRef.current.on("dragend", () => {
            const ll = markerRef.current?.getLatLng();
            if (!ll) return;
            void setCoordsRef.current?.(ll.lat, ll.lng, {
              source: "click",
              recenter: false,
            });
          });
        }

        mapRef.current = map;
        mapRef.current._aguaraPinIcon = pinIcon;
        setMapReady(true);
        setMapError("");
        window.setTimeout(() => map.invalidateSize(), 80);
      } catch (err) {
        if (cancelled) return;
        setMapError(
          err instanceof Error ? err.message : "No se pudo cargar el mapa.",
        );
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markerRef.current = null;
      setMapReady(false);
    };
    // Solo montaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync marker.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !mapReady) return;

    if (!pin) {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      return;
    }

    const pinIcon = map._aguaraPinIcon;
    if (!markerRef.current) {
      markerRef.current = L.marker([pin.lat, pin.lon], {
        icon: pinIcon,
        draggable: !disabled,
      }).addTo(map);
      markerRef.current.on("dragend", () => {
        const ll = markerRef.current?.getLatLng();
        if (!ll) return;
        void setCoordsRef.current?.(ll.lat, ll.lng, {
          source: "click",
          recenter: false,
        });
      });
    } else {
      const cur = markerRef.current.getLatLng();
      if (
        !cur ||
        Math.abs(cur.lat - pin.lat) > 1e-9 ||
        Math.abs(cur.lng - pin.lon) > 1e-9
      ) {
        markerRef.current.setLatLng([pin.lat, pin.lon]);
      }
      if (markerRef.current.dragging) {
        if (disabled) markerRef.current.dragging.disable();
        else markerRef.current.dragging.enable();
      }
    }
  }, [pin, disabled, mapReady]);

  function setStatusMsg(message, tone = "info") {
    setStatus(message);
    setStatusTone(tone);
  }

  function emitAddress(patch) {
    if (typeof onAddressChange === "function") onAddressChange(patch);
  }

  function emitMapsUrl(url) {
    if (typeof onMapsUrlChange === "function") onMapsUrlChange(url);
  }

  function focusOn(lat, lon, { zoomTo } = {}) {
    setPin({ lat, lon });
    setLatInput(String(lat));
    setLonInput(String(lon));
    const map = mapRef.current;
    if (!map) return;
    if (zoomTo != null) map.setView([lat, lon], zoomTo, { animate: true });
    else map.panTo([lat, lon], { animate: true });
  }

  function applyPlace(place, { addressText, keepQuery } = {}) {
    if (!place) return;
    skipSearchRef.current = true;
    const query = keepQuery || address || "";
    const street = mergeDireccionConAltura(place.direccion || "", query);
    const text =
      addressText ||
      [street, place.ciudad, place.provincia].filter(Boolean).join(", ") ||
      place.label ||
      street;
    focusOn(place.lat, place.lon, { zoomTo: zoomFromPlace(place) });
    setSuggestions([]);
    setShowSuggestions(false);
    emitMapsUrl(place.maps_url || mapsUrlDesdeCoords(place.lat, place.lon));
    emitAddress({
      address: text,
      direccion: street || text,
      ciudad: place.ciudad || "",
      provincia: place.provincia || provinciaHint || "",
      maps_url: place.maps_url || mapsUrlDesdeCoords(place.lat, place.lon),
    });
  }

  async function setCoords(lat, lon, opts = {}) {
    const {
      source,
      mapsUrlOverride,
      skipReverse = false,
      accuracy = null,
      recenter = true,
      zoomTo = null,
    } = opts;
    const nextUrl = mapsUrlOverride || mapsUrlDesdeCoords(lat, lon);
    setPin({ lat, lon });
    setLatInput(String(lat));
    setLonInput(String(lon));
    emitMapsUrl(nextUrl);
    setAccuracyM(accuracy);

    const map = mapRef.current;
    if (map) {
      if (zoomTo != null) map.setView([lat, lon], zoomTo, { animate: true });
      else if (recenter) map.panTo([lat, lon], { animate: true });
    }

    if (source === "click") setStatusMsg("Ubicación marcada. Buscando dirección…", "info");
    if (source === "geo") setStatusMsg("Ubicación GPS obtenida. Buscando dirección…", "info");
    if (source === "paste") setStatusMsg("Coordenadas del link detectadas. Buscando dirección…", "info");
    if (source === "manual") setStatusMsg("Coordenadas aplicadas. Buscando dirección…", "info");

    if (skipReverse) return;

    const seq = ++reverseSeq.current;
    setBusy(true);
    setBusyLabel("Geocodificando…");
    try {
      const rev = await reverseGeocodeCoords(lat, lon);
      if (seq !== reverseSeq.current) return;
      if (!rev) {
        setStatusMsg(
          "Pin guardado, pero no se pudo obtener la dirección. Completala a mano si hace falta.",
          "warn",
        );
        return;
      }
      skipSearchRef.current = true;
      const street = mergeDireccionConAltura(rev.direccion || "", address || "");
      const text =
        [street, rev.ciudad, rev.provincia].filter(Boolean).join(", ") ||
        rev.label ||
        street;
      emitAddress({
        address: text,
        direccion: street || text,
        ciudad: rev.ciudad || "",
        provincia: rev.provincia || provinciaHint || "",
        maps_url: nextUrl,
      });
      if (
        accuracy != null &&
        Number.isFinite(accuracy) &&
        !isGpsAccuracyAcceptable(accuracy, GPS_AUTO_SEND_MAX_ACCURACY_M)
      ) {
        setStatusMsg(
          `GPS con precisión baja (${formatAccuracyLabel(accuracy) || `±${Math.round(accuracy)} m`}). Ajustá el pin en el mapa.`,
          "warn",
        );
      } else {
        setStatusMsg("Dirección actualizada desde el mapa.", "ok");
      }
    } catch {
      if (seq !== reverseSeq.current) return;
      setStatusMsg("Pin guardado. No se pudo completar el reverse geocoding.", "warn");
    } finally {
      if (seq === reverseSeq.current) {
        setBusy(false);
        setBusyLabel("");
      }
    }
  }

  setCoordsRef.current = setCoords;

  async function runSearch(query, { announceEmpty = false } = {}) {
    if (abortRef.current) abortRef.current.abort();
    const q = String(query || "").trim();
    if (q.length < 3) {
      setSuggestions([]);
      setSearching(false);
      setShowSuggestions(false);
      if (announceEmpty) {
        setStatusMsg("Escribí al menos 3 caracteres para buscar la dirección.", "warn");
      }
      return;
    }
    const seq = ++searchSeq.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setStatusMsg("");
    try {
      const hits = await searchDirecciones(q, {
        limit: 6,
        signal: controller.signal,
        provincia: provinciaHint,
      });
      if (seq !== searchSeq.current) return;
      setSuggestions(hits);
      setShowSuggestions(true);
      if (!hits.length && announceEmpty) {
        setStatusMsg(
          "No encontramos esa dirección. Probá con más detalle o marcá el mapa.",
          "warn",
        );
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (seq !== searchSeq.current) return;
      setSuggestions([]);
      if (announceEmpty) setStatusMsg("No se pudo buscar ahora. Intentá de nuevo.", "warn");
    } finally {
      if (seq === searchSeq.current) setSearching(false);
    }
  }

  function scheduleSearch(query) {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    const q = String(query || "").trim();
    if (q.length < 3) {
      setSuggestions([]);
      setSearching(false);
      setShowSuggestions(false);
      return;
    }
    searchTimer.current = setTimeout(() => {
      void runSearch(q);
    }, 350);
  }

  function handleAddressInput(value) {
    emitAddress({ address: value, direccion: value });
    if (skipSearchRef.current) {
      skipSearchRef.current = false;
      return;
    }
    scheduleSearch(value);
  }

  function handleBuscarDireccion() {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    void runSearch(address, { announceEmpty: true });
  }

  function handleSelectSuggestion(place) {
    applyPlace(place, { keepQuery: address });
    setStatusMsg(
      place.hasHouseNumber
        ? "Dirección seleccionada. Podés arrastrar el pin o tocar el mapa para ajustar."
        : "Dirección aproximada. Acercá el mapa y tocá el punto exacto.",
      place.hasHouseNumber ? "ok" : "warn",
    );
  }

  function handleCentrarPin() {
    if (!pin || !mapRef.current) return;
    mapRef.current.panTo([pin.lat, pin.lon], { animate: true });
  }

  async function handleUsarGps() {
    if (disabled) return;
    setBusy(true);
    setBusyLabel("Obteniendo GPS…");
    setStatusMsg("Mejorando precisión del GPS…", "info");
    try {
      const fix = await getCurrentPositionHighAccuracy({
        timeoutMs: 15000,
        targetAccuracy: 40,
        minWait: 1500,
        onUpdate: (partial) => {
          setPin({ lat: partial.lat, lon: partial.lon });
          mapRef.current?.panTo([partial.lat, partial.lon], { animate: true });
          setAccuracyM(partial.accuracy);
          const label = formatAccuracyLabel(partial.accuracy);
          setStatusMsg(label ? `Mejorando GPS… ${label}` : "Mejorando GPS…", "info");
        },
      });
      await setCoords(fix.lat, fix.lon, {
        source: "geo",
        mapsUrlOverride: fix.mapsUrl,
        accuracy: fix.accuracy,
        recenter: true,
        zoomTo: ZOOM_ADDRESS,
      });
    } catch {
      setStatusMsg(
        "No se pudo obtener el GPS. Permití la ubicación o marcá el mapa.",
        "warn",
      );
      setBusy(false);
      setBusyLabel("");
    }
  }

  function handleMapsUrlInput(raw) {
    emitMapsUrl(raw);
    if (pasteTimer.current) clearTimeout(pasteTimer.current);
    pasteTimer.current = setTimeout(() => {
      void handleMapsUrlParsed(raw);
    }, 450);
  }

  async function handleMapsUrlParsed(raw) {
    if (disabled) return;
    const trimmed = String(raw || "").trim();
    if (!trimmed) return;
    if (esMapsUrlCorta(trimmed)) {
      setStatusMsg(
        "Ese link es corto y no trae coordenadas. Abrilo y pegá la URL completa (con @lat,lon o ?q=).",
        "warn",
      );
      return;
    }
    const coords = coordsDesdeMapsUrl(trimmed);
    if (!coords) return;
    const current = pin;
    if (
      current &&
      Math.abs(current.lat - coords.lat) < 1e-5 &&
      Math.abs(current.lon - coords.lon) < 1e-5
    ) {
      setPin(coords);
      mapRef.current?.panTo([coords.lat, coords.lon], { animate: true });
      return;
    }
    await setCoords(coords.lat, coords.lon, {
      source: "paste",
      mapsUrlOverride: trimmed,
      recenter: true,
      zoomTo: ZOOM_ADDRESS,
    });
  }

  function handleApplyManualCoords() {
    const lat = Number(String(latInput).trim().replace(",", "."));
    const lon = Number(String(lonInput).trim().replace(",", "."));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      setStatusMsg("Ingresá latitud y longitud válidas (ej. -32.8895, -68.8458).", "warn");
      return;
    }
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      setStatusMsg("Latitud debe estar entre -90 y 90; longitud entre -180 y 180.", "warn");
      return;
    }
    void setCoords(lat, lon, { source: "manual", recenter: true, zoomTo: ZOOM_ADDRESS });
  }

  const statusClass =
    statusTone === "warn"
      ? "text-amber-800"
      : statusTone === "ok"
        ? "text-emerald-700"
        : "text-stone-600";
  const hasPin = Boolean(pin);
  const addressIncomplete = required && !String(address || "").trim();

  return (
    <div className="space-y-3">
      <div className="relative">
        <label
          htmlFor={id}
          className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
        >
          <IncompleteDot show={addressIncomplete} />
          Dirección{" "}
          {required ? "*" : <span className="font-normal text-stone-500">(opcional)</span>}
          <HelpHint text="Escribí para buscar, acercá con +/−, tocá el mapa o arrastrá el pin." />
        </label>
        <div className="flex gap-2">
          <input
            id={id}
            type="text"
            required={required}
            disabled={disabled}
            value={address}
            autoComplete="off"
            onChange={(e) => handleAddressInput(e.target.value)}
            onFocus={() => {
              if (suggestions.length) setShowSuggestions(true);
            }}
            onBlur={() => {
              setTimeout(() => setShowSuggestions(false), 160);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleBuscarDireccion();
              }
            }}
            className={withIncompleteFieldClass(fieldClass, addressIncomplete)}
            placeholder="Empezá a escribir la dirección…"
          />
          <button
            type="button"
            disabled={disabled || searching || String(address || "").trim().length < 3}
            onClick={handleBuscarDireccion}
            className="shrink-0 rounded-lg bg-[#f37021] px-4 text-sm font-medium text-white hover:bg-[#d85a12] disabled:opacity-50"
          >
            {searching ? "Buscando…" : "Buscar"}
          </button>
        </div>
        {searching ? (
          <p className="mt-1 text-xs text-stone-500">Buscando direcciones…</p>
        ) : null}
        {showSuggestions && suggestions.length ? (
          <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
            {suggestions.map((item) => (
              <li key={`${item.lat},${item.lon},${item.label}`}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-stone-800 hover:bg-stone-50"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelectSuggestion(item)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => void handleUsarGps()}
          className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          Usar mi ubicación
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setShowCoords((v) => !v)}
          className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {showCoords ? "Ocultar coordenadas" : "Poner coordenadas"}
        </button>
      </div>

      {showCoords ? (
        <div className="grid gap-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor={`${id}-lat`} className="mb-1 block text-xs font-medium text-stone-700">
              Latitud
            </label>
            <input
              id={`${id}-lat`}
              inputMode="decimal"
              disabled={disabled}
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className={fieldClass}
              placeholder="-32.8895"
            />
          </div>
          <div>
            <label htmlFor={`${id}-lon`} className="mb-1 block text-xs font-medium text-stone-700">
              Longitud
            </label>
            <input
              id={`${id}-lon`}
              inputMode="decimal"
              disabled={disabled}
              value={lonInput}
              onChange={(e) => setLonInput(e.target.value)}
              className={fieldClass}
              placeholder="-68.8458"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={handleApplyManualCoords}
              className="h-10 w-full rounded-lg bg-[#f37021] px-3 text-xs font-medium text-white hover:bg-[#d85a12] disabled:opacity-50 sm:w-auto"
            >
              Aplicar
            </button>
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor={`${id}-maps`} className="mb-1 block text-sm font-medium text-stone-800">
          Link de Google Maps <span className="font-normal text-stone-500">(opcional)</span>
        </label>
        <input
          id={`${id}-maps`}
          type="url"
          disabled={disabled}
          value={mapsUrl}
          onChange={(e) => handleMapsUrlInput(e.target.value)}
          onBlur={(e) => void handleMapsUrlParsed(e.target.value)}
          className={fieldClass}
          placeholder="https://maps.google.com/… o marcá el punto abajo"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
        <div className="relative h-52 w-full sm:h-64">
          <div
            ref={mapNodeRef}
            className={`absolute inset-0 z-0 h-full w-full ${disabled ? "pointer-events-none opacity-70" : ""}`}
          />
          {!mapReady && !mapError ? (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-stone-50/80">
              <p className="text-xs font-medium text-stone-600">Cargando mapa…</p>
            </div>
          ) : null}
          {mapError ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-stone-50 p-4 text-center">
              <p className="max-w-sm text-sm text-amber-900">{mapError}</p>
            </div>
          ) : null}
          {busy ? (
            <div className="pointer-events-none absolute left-2 top-2 z-[1000] rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-stone-700 shadow-sm">
              {busyLabel || "Procesando…"}
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-3 py-2">
          <p className="text-xs text-stone-500">
            {hasPin
              ? `${pin.lat.toFixed(5)}, ${pin.lon.toFixed(5)}${
                  accuracyM != null && Number.isFinite(accuracyM)
                    ? ` · GPS ${formatAccuracyLabel(accuracyM) || ""}`
                    : ""
                }`
              : "Sin pin todavía"}
          </p>
          <div className="flex items-center gap-3">
            {hasPin ? (
              <button
                type="button"
                disabled={disabled || !mapReady}
                onClick={handleCentrarPin}
                className="text-xs font-semibold text-stone-600 hover:text-stone-900 disabled:opacity-50"
              >
                Centrar pin
              </button>
            ) : null}
            {hasPin ? (
              <a
                href={mapsUrl || mapsUrlDesdeCoords(pin.lat, pin.lon)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#f37021] hover:text-[#d85a12]"
              >
                Abrir en Maps
              </a>
            ) : null}
          </div>
        </div>
      </div>
      {status ? <p className={`text-xs ${statusClass}`}>{status}</p> : null}
    </div>
  );
}
