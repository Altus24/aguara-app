"use client";

import { forwardRef } from "react";

import { formatHcMedicacionParts } from "@/lib/chapitas/hcMedicacion";
import {
  accentToRgba,
  recetaConfigDeClinica,
  recetaEscalaLetra,
} from "@/lib/chapitas/recetaConfig";
import {
  etiquetaUbicacionClinica,
  normalizeZonasCobertura,
} from "@/lib/chapitas/ubicacionesAr";
import { formatDate, parseAppDate } from "@/lib/dateFormat";

function textOrEmpty(value) {
  return String(value || "").trim();
}

function formatGenero(sexo) {
  const s = String(sexo || "").trim().toLowerCase();
  if (s === "hembra") return "Hembra";
  if (s === "macho") return "Macho";
  const raw = String(sexo || "").trim();
  if (/^hembra$/i.test(raw)) return "Hembra";
  if (/^macho$/i.test(raw)) return "Macho";
  return textOrEmpty(sexo);
}

function formatEspecie(especie) {
  const s = String(especie || "").trim().toLowerCase();
  if (s === "perro" || s === "canino") return "Canino";
  if (s === "gato" || s === "felino") return "Felino";
  return textOrEmpty(especie);
}

/** Edad legible a partir de fecha de nacimiento. */
function formatEdad(fechaNacimiento) {
  const birth = parseAppDate(fechaNacimiento);
  if (!birth) return "";
  const now = new Date();
  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return "";
  if (years === 0) {
    if (months <= 0) return "menos de 1 mes";
    return months === 1 ? "1 mes" : `${months} meses`;
  }
  if (years === 1 && months === 0) return "1 año";
  if (months === 0) return `${years} años`;
  const yLabel = years === 1 ? "1 año" : `${years} años`;
  const mLabel = months === 1 ? "1 mes" : `${months} meses`;
  return `${yLabel} y ${mLabel}`;
}

function parseFirmadoPor(firmadoPor) {
  const raw = String(firmadoPor || "").trim();
  if (!raw) return { nombre: "", matricula: "" };
  const parts = raw.split(/\s·\s|\s·\sMat\.?\s*|Mat\.?\s*/i).filter(Boolean);
  if (parts.length >= 2) {
    return { nombre: parts[0].trim(), matricula: parts[parts.length - 1].trim() };
  }
  const matMatch = /Mat\.?\s*(.+)$/i.exec(raw);
  if (matMatch) {
    return {
      nombre: raw.replace(/\s*·?\s*Mat\.?\s*.+$/i, "").trim() || "",
      matricula: matMatch[1].trim(),
    };
  }
  return { nombre: raw, matricula: "" };
}

function direccionMembrete(clinica) {
  if (clinica?.sin_local_comercial) {
    const zonas =
      normalizeZonasCobertura(clinica.zonas_cobertura).join(", ") ||
      etiquetaUbicacionClinica(clinica);
    const parts = ["Solo atención a domicilio"];
    if (zonas) parts.push(zonas);
    if (clinica?.provincia && !String(zonas).includes(String(clinica.provincia))) {
      parts.push(clinica.provincia);
    }
    return parts.filter(Boolean).join(", ");
  }
  return [clinica?.direccion, clinica?.ciudad, clinica?.provincia]
    .map((v) => textOrEmpty(v))
    .filter(Boolean)
    .join(", ");
}

function LabeledValue({ label, value, fontSize }) {
  const v = textOrEmpty(value);
  if (!v) return null;
  return (
    <p className="leading-snug text-stone-800" style={{ fontSize }}>
      <span className="font-semibold text-stone-900">{label}:</span> {v}
    </p>
  );
}

/**
 * Plantilla visual de receta (A4-ish) para vista previa y export JPEG.
 */
const RecetaDocumento = forwardRef(function RecetaDocumento(
  {
    clinica,
    paciente,
    cliente,
    medicacion,
    diagnostico,
    firmaImagen,
    firmadoPor,
    fechaHoy,
    config: configOverride,
  },
  ref,
) {
  const vet = parseFirmadoPor(firmadoPor);
  const medParts = formatHcMedicacionParts(medicacion);
  const dx = textOrEmpty(diagnostico);
  const cfg = configOverride || recetaConfigDeClinica(clinica);
  const scale = recetaEscalaLetra();
  const fs = (px) => `${Math.round(px * scale)}px`;
  const telefono = textOrEmpty(clinica?.telefono);
  const logoUrl = clinica?.logo_url || null;
  const fecha = fechaHoy || formatDate(new Date());
  const headerLogoSize = Number(cfg.logo_tamano) || 110;
  const direccion = direccionMembrete(clinica);
  const accent = cfg.color_acento;
  const cardBg = accentToRgba(accent, 0.07);
  const showLeftHeader = cfg.mostrar_logo || cfg.mostrar_nombre_clinica;
  const showRightHeader =
    (cfg.mostrar_telefono && telefono) || (cfg.mostrar_direccion && direccion);
  const pacienteMeta = [
    formatEspecie(paciente?.especie),
    formatGenero(paciente?.sexo),
    textOrEmpty(paciente?.raza),
    formatEdad(paciente?.fecha_nacimiento),
    paciente?.peso != null && paciente?.peso !== ""
      ? `${paciente.peso} kg`
      : "",
  ].filter(Boolean);
  const showWatermark = Boolean(cfg.mostrar_marca_agua && logoUrl);

  return (
    <div
      ref={ref}
      className="relative box-border bg-white text-stone-900"
      style={{
        width: 794,
        minHeight: 1123,
        padding: "40px 48px 36px",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      {/* Encabezado 2 columnas */}
      <div
        className="mb-5 flex items-start justify-between gap-6 pb-3"
        style={{ borderBottom: `2.5px solid ${accent}` }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {cfg.mostrar_logo ? (
            logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={clinica?.nombre || "Logo"}
                crossOrigin="anonymous"
                className="shrink-0 object-contain"
                style={{ width: headerLogoSize, height: headerLogoSize }}
              />
            ) : (
              <div
                className="flex shrink-0 items-center justify-center rounded-full border border-stone-200 bg-stone-50 text-center font-semibold text-stone-600"
                style={{
                  width: headerLogoSize,
                  height: headerLogoSize,
                  padding: 6,
                  fontSize: fs(11),
                }}
              >
                {textOrEmpty(clinica?.nombre) || "Logo"}
              </div>
            )
          ) : null}
          {cfg.mostrar_nombre_clinica ? (
            <p
              className="min-w-0 font-bold leading-tight"
              style={{ color: accent, fontSize: fs(20) }}
            >
              {textOrEmpty(clinica?.nombre) || "Clínica"}
            </p>
          ) : null}
          {!showLeftHeader ? <span className="block min-h-[1px] w-full" /> : null}
        </div>

        <div
          className="max-w-[280px] shrink-0 text-right leading-snug text-stone-700"
          style={{ fontSize: fs(13) }}
        >
          {cfg.mostrar_telefono && telefono ? (
            <p className="font-semibold text-stone-900">Tel: {telefono}</p>
          ) : null}
          {cfg.mostrar_direccion && direccion ? (
            <p className={cfg.mostrar_telefono && telefono ? "mt-1" : ""}>{direccion}</p>
          ) : null}
          {!showRightHeader ? <span className="invisible">.</span> : null}
        </div>
      </div>

      {/* Tarjeta tutor / paciente */}
      <div
        className="mb-7 grid grid-cols-2 gap-0 overflow-hidden rounded-xl"
        style={{ backgroundColor: cardBg }}
      >
        <div className="space-y-1.5 border-r border-stone-200/80 px-4 py-3.5">
          <LabeledValue label="Tutor" value={cliente?.nombre_completo} fontSize={fs(14)} />
          <LabeledValue label="DNI" value={cliente?.dni} fontSize={fs(14)} />
          <LabeledValue label="Domicilio" value={cliente?.direccion} fontSize={fs(14)} />
        </div>
        <div className="space-y-1.5 px-4 py-3.5">
          <p className="leading-snug text-stone-800" style={{ fontSize: fs(14) }}>
            <span className="font-semibold text-stone-900">Paciente:</span>{" "}
            <span className="font-bold text-stone-900">
              {textOrEmpty(paciente?.nombre) || "—"}
            </span>
          </p>
          {pacienteMeta.length ? (
            <p className="leading-snug text-stone-600" style={{ fontSize: fs(13) }}>
              {pacienteMeta.join(" · ")}
            </p>
          ) : null}
        </div>
      </div>

      {/* Cuerpo Rp/ */}
      <div className="relative min-h-[460px]">
        {showWatermark ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt=""
            aria-hidden
            crossOrigin="anonymous"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 object-contain"
            style={{
              width: 360,
              height: 360,
              opacity: 0.05,
            }}
          />
        ) : null}

        <div className="relative z-[1]">
          <div className="flex items-start gap-4">
            <p
              className="shrink-0 pt-0.5 font-bold leading-none"
              style={{ color: accent, fontSize: fs(34) }}
            >
              Rp/
            </p>
            <div className="min-w-0 flex-1 pt-1">
              {medParts.length ? (
                <ul
                  className="m-0 flex w-full list-none flex-col gap-3 p-0 font-normal text-stone-900"
                  style={{ fontSize: fs(15) }}
                >
                  {medParts.map((item, i) => {
                    const titulo = /[.!?…]$/.test(item.titulo)
                      ? item.titulo
                      : `${item.titulo}.`;
                    const detalle = item.detalle
                      ? /[.!?…]$/.test(item.detalle)
                        ? item.detalle
                        : `${item.detalle}.`
                      : "";
                    const linea = detalle ? `${titulo} ${detalle}` : titulo;
                    return (
                      <li
                        key={`${i}-${item.titulo.slice(0, 24)}`}
                        className="grid w-full grid-cols-[1.25em_minmax(0,1fr)] items-start gap-x-2 leading-snug"
                      >
                        <span className="text-center" aria-hidden>
                          •
                        </span>
                        <span className="min-w-0">{linea}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-stone-500" style={{ fontSize: fs(14) }}>
                  Sin medicación indicada.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pie: diagnóstico + fecha a la izquierda, firma a la derecha */}
      <div className="mt-6 flex items-end justify-between gap-8">
        <div
          className="min-w-0 max-w-[340px] space-y-2 leading-snug text-stone-700"
          style={{ fontSize: fs(13) }}
        >
          {dx ? (
            <p className="leading-relaxed text-stone-900" style={{ fontSize: fs(15) }}>
              <span className="font-semibold">Diagnóstico:</span> {dx}
            </p>
          ) : null}
          <p className="text-stone-900" style={{ fontSize: fs(15) }}>
            <span className="font-semibold">Fecha:</span> {fecha}
          </p>
          {cfg.texto_pie ? (
            <p className="text-stone-500" style={{ fontSize: fs(11) }}>
              {cfg.texto_pie}
            </p>
          ) : null}
          {cfg.leyenda_uso_veterinario ? (
            <p
              className="font-semibold tracking-wide text-stone-800"
              style={{ fontSize: fs(12) }}
            >
              USO VETERINARIO
            </p>
          ) : null}
        </div>

        <div
          className="w-56 shrink-0 text-center leading-snug text-stone-800"
          style={{ fontSize: fs(13) }}
        >
          {firmaImagen ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={firmaImagen}
              alt="Firma"
              crossOrigin="anonymous"
              className="mx-auto mb-1 object-contain"
              style={{ height: 64, maxWidth: 200 }}
            />
          ) : (
            <div className="mx-auto mb-2 h-14 w-44 border-b border-stone-400" />
          )}
          {vet.nombre ? <p className="font-medium text-stone-900">{vet.nombre}</p> : null}
          {cfg.etiqueta_profesional ? <p>{cfg.etiqueta_profesional}</p> : null}
          {vet.matricula ? <p>M.P: {vet.matricula}</p> : null}
        </div>
      </div>
    </div>
  );
});

export default RecetaDocumento;

/**
 * Next/Turbopack inyecta hojas CSS cross-origin; html-to-image falla al leer cssRules.
 * Deshabilitamos temporalmente las que no se pueden leer.
 */
function withReadableStylesheets(run) {
  const disabled = [];
  for (const sheet of Array.from(document.styleSheets || [])) {
    try {
      // eslint-disable-next-line no-unused-expressions
      sheet.cssRules;
    } catch {
      if (!sheet.disabled) {
        sheet.disabled = true;
        disabled.push(sheet);
      }
    }
  }
  return Promise.resolve()
    .then(run)
    .finally(() => {
      for (const sheet of disabled) {
        sheet.disabled = false;
      }
    });
}

/**
 * Genera un File JPEG a partir del nodo DOM de la receta.
 * @param {HTMLElement} node
 * @param {string} [fileName]
 */
export async function exportRecetaJpeg(node, fileName = "receta.jpg") {
  if (!node) throw new Error("No hay documento de receta para exportar.");

  const { toJpeg } = await import("html-to-image");
  const dataUrl = await withReadableStylesheets(() =>
    toJpeg(node, {
      quality: 0.95,
      pixelRatio: 2,
      cacheBust: true,
      skipFonts: true,
      backgroundColor: "#ffffff",
      fontEmbedCSS: "",
    }),
  );

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], fileName, { type: "image/jpeg" });
}

export { formatGenero, parseFirmadoPor };
