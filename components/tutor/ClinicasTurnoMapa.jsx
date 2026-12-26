"use client";

import { useEffect, useRef, useState } from "react";

const DEFAULT_CENTER = { lat: -32.8895, lon: -68.8458 }; // Mendoza

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pinHtml(label, selected) {
  const bg = selected ? "#c2410c" : "#f37021";
  return `<div class="aguara-turno-pin-inner"><span class="aguara-turno-pin-label" style="background:${bg}">${escapeHtml(label)}</span><span class="aguara-turno-pin-tip" style="border-top-color:${bg}"></span></div>`;
}

/**
 * Mapa Leaflet con pines de clínicas filtradas y ubicación del tutor.
 */
export default function ClinicasTurnoMapa({
  clinicas = [],
  selectedId = "",
  origen = null,
  onSelect,
  className = "",
}) {
  const mapNodeRef = useRef(null);
  const mapRef = useRef(null);
  const leafletRef = useRef(null);
  const layerRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!mapNodeRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !mapNodeRef.current) return;
      leafletRef.current = L;

      if (!document.getElementById("aguara-turno-map-css")) {
        const style = document.createElement("style");
        style.id = "aguara-turno-map-css";
        style.textContent = `
          .aguara-turno-pin.leaflet-div-icon,
          .aguara-turno-me.leaflet-div-icon {
            background: transparent;
            border: none;
          }
          .aguara-turno-pin-inner {
            width: 92px;
            height: 42px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-end;
            box-sizing: border-box;
          }
          .aguara-turno-pin-label {
            max-width: 92px;
            overflow: hidden;
            text-overflow: ellipsis;
            color: #fff;
            border: 2px solid #fff;
            border-radius: 999px;
            padding: 2px 6px;
            font: 700 10px/1.1 system-ui, sans-serif;
            box-shadow: 0 1px 4px rgba(0,0,0,.25);
            white-space: nowrap;
          }
          .aguara-turno-pin-tip {
            width: 0;
            height: 0;
            border-left: 6px solid transparent;
            border-right: 6px solid transparent;
            border-top: 8px solid #f37021;
            margin-top: 1px;
            filter: drop-shadow(0 1px 1px rgba(0,0,0,.2));
          }
          .aguara-turno-me-dot {
            width: 16px;
            height: 16px;
            border-radius: 999px;
            background: #2563eb;
            border: 3px solid #fff;
            box-shadow: 0 0 0 4px rgba(37,99,235,.25);
          }
        `;
        document.head.appendChild(style);
      }

      const map = L.map(mapNodeRef.current, {
        center: [DEFAULT_CENTER.lat, DEFAULT_CENTER.lon],
        zoom: 12,
        zoomControl: true,
        scrollWheelZoom: true,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
      const refreshSize = () => map.invalidateSize();
      window.setTimeout(refreshSize, 80);
      window.setTimeout(refreshSize, 240);
      if (typeof ResizeObserver !== "undefined" && mapNodeRef.current) {
        const observer = new ResizeObserver(refreshSize);
        observer.observe(mapNodeRef.current);
        map._aguaraResizeObserver = observer;
      }
    }

    void init();

    return () => {
      cancelled = true;
      if (mapRef.current?._aguaraResizeObserver) {
        mapRef.current._aguaraResizeObserver.disconnect();
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      layerRef.current = null;
      leafletRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    if (!mapReady) return;
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!L || !map || !layer) return;

    layer.clearLayers();
    const bounds = [];

    if (
      origen &&
      Number.isFinite(origen.lat) &&
      Number.isFinite(origen.lon)
    ) {
      const meIcon = L.divIcon({
        className: "aguara-turno-me",
        html: `<div class="aguara-turno-me-dot" title="Tu ubicación"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([origen.lat, origen.lon], { icon: meIcon, zIndexOffset: 400 })
        .bindTooltip("Tu ubicación")
        .addTo(layer);
      bounds.push([origen.lat, origen.lon]);
    }

    for (const clinica of clinicas) {
      const coords = clinica._coords;
      if (!coords) continue;
      const selected = String(clinica.id) === String(selectedId);
      const icon = L.divIcon({
        className: "aguara-turno-pin",
        html: pinHtml(clinica.nombre || "Clínica", selected),
        iconSize: [92, 42],
        iconAnchor: [46, 42],
      });
      const marker = L.marker([coords.lat, coords.lon], {
        icon,
        zIndexOffset: selected ? 600 : 200,
      });
      marker.on("click", () => onSelectRef.current?.(clinica.id));
      marker.bindTooltip(clinica.nombre || "Clínica");
      marker.addTo(layer);
      bounds.push([coords.lat, coords.lon]);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
    } else {
      map.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lon], 12);
    }

    window.setTimeout(() => map.invalidateSize(), 60);
  }, [clinicas, selectedId, origen, mapReady]);

  return (
    <div
      className={`overflow-hidden rounded-xl border border-stone-200 bg-stone-100 ${className}`.trim()}
    >
      <div ref={mapNodeRef} className="h-44 w-full sm:h-56" />
    </div>
  );
}
