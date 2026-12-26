"use client";

import { useEffect, useState } from "react";

import HelpHint from "@/components/shared/HelpHint";
import EscaneoMapa from "@/components/tutor/EscaneoMapa";
import { listarEscaneosMascota } from "@/lib/chapitas/tutorPortal";
import { formatDateTime } from "@/lib/dateFormat";

function fuenteLabel(fuente) {
  if (fuente === "gps") return "GPS";
  if (fuente === "ip") return "Aprox. (IP)";
  return fuente || "—";
}

export default function EscaneosMascotaSection({ mascotaId, embedded = false }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!mascotaId) {
        setItems([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const rows = await listarEscaneosMascota(mascotaId, { limit: 20 });
        if (!cancelled) {
          setItems(rows);
          setSelectedId(rows[0]?.id || null);
        }
      } catch {
        if (!cancelled) {
          setItems([]);
          setSelectedId(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mascotaId]);

  const selected = items.find((row) => row.id === selectedId) || null;
  const shellClass = embedded
    ? "space-y-3"
    : "space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5";

  return (
    <section className={shellClass}>
      <div className="flex items-center gap-1.5">
        {embedded ? (
          <h3 className="text-base font-semibold text-aguara-ink">Escaneos del QR</h3>
        ) : (
          <h2 className="text-lg font-semibold text-aguara-ink">Escaneos del QR</h2>
        )}
        <HelpHint text="Historial de veces que alguien abrió el identificador, con ubicación cuando está disponible." />
      </div>

      {loading ? (
        <p className="text-sm text-stone-500">Cargando escaneos…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-stone-500">Todavía no hay escaneos registrados.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <ul className="divide-y divide-stone-100 rounded-xl border border-stone-100">
            {items.map((row) => {
              const active = row.id === selectedId;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={`flex w-full flex-col gap-0.5 px-3 py-3 text-left transition ${
                      active ? "bg-aguara-cream/50" : "hover:bg-stone-50"
                    }`}
                  >
                    <span className="text-sm font-medium text-aguara-ink">
                      {formatDateTime(row.creado_en)}
                    </span>
                    <span className="text-xs text-stone-600">
                      {row.ubicacion_label || "Sin etiqueta de zona"} · {fuenteLabel(row.fuente_geo)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div>
            {selected ? (
              <EscaneoMapa
                lat={selected.latitud}
                lon={selected.longitud}
                mapsUrl={selected.maps_url}
                label={selected.ubicacion_label || "Ubicación del escaneo"}
              />
            ) : (
              <p className="text-sm text-stone-500">Elegí un escaneo para ver el mapa.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
