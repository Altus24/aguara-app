"use client";

/**
 * Mapa embebido del punto de escaneo (OpenStreetMap / Google Maps link).
 * @param {{
 *   lat?: number|null,
 *   lon?: number|null,
 *   mapsUrl?: string|null,
 *   label?: string|null,
 *   className?: string,
 * }} props
 */
export default function EscaneoMapa({
  lat = null,
  lon = null,
  mapsUrl = null,
  label = null,
  className = "",
}) {
  const hasCoords =
    lat != null &&
    lon != null &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lon));
  const nLat = hasCoords ? Number(lat) : null;
  const nLon = hasCoords ? Number(lon) : null;

  const embedUrl = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${nLon - 0.012}%2C${nLat - 0.008}%2C${nLon + 0.012}%2C${nLat + 0.008}&layer=mapnik&marker=${nLat}%2C${nLon}`
    : null;

  const externalUrl =
    mapsUrl ||
    (hasCoords ? `https://maps.google.com/?q=${nLat},${nLon}` : null);

  if (!embedUrl && !externalUrl) {
    return (
      <p className={`text-sm text-stone-500 ${className}`.trim()}>
        Sin ubicación en mapa para este escaneo.
      </p>
    );
  }

  return (
    <div className={`overflow-hidden rounded-xl border border-stone-200 bg-white ${className}`.trim()}>
      {label ? (
        <p className="border-b border-stone-100 px-3 py-2 text-xs font-medium text-stone-600">
          {label}
        </p>
      ) : null}
      {embedUrl ? (
        <iframe
          title="Mapa del escaneo"
          src={embedUrl}
          className="h-52 w-full border-0 sm:h-64"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : null}
      {externalUrl ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-3 py-2">
          <p className="text-xs text-stone-500">
            {hasCoords ? `${nLat.toFixed(5)}, ${nLon.toFixed(5)}` : "Ver ubicación"}
          </p>
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#f37021] hover:text-[#d85a12]"
          >
            Abrir en Maps
          </a>
        </div>
      ) : null}
    </div>
  );
}
