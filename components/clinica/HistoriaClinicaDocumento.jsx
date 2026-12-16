"use client";

import { forwardRef } from "react";

import { parseFirmadoPor } from "@/components/clinica/RecetaDocumento";
import { formatHcMedicacionDisplay } from "@/lib/chapitas/hcMedicacion";
import {
  accentToRgba,
  recetaConfigDeClinica,
  recetaEscalaLetra,
} from "@/lib/chapitas/recetaConfig";
import {
  etiquetaUbicacionClinica,
  normalizeZonasCobertura,
} from "@/lib/chapitas/ubicacionesAr";
import { formatDate, formatDateTime, parseAppDate } from "@/lib/dateFormat";

function textOrEmpty(value) {
  return String(value || "").trim();
}

function formatGenero(sexo) {
  const s = String(sexo || "").trim().toLowerCase();
  if (s === "hembra") return "Hembra";
  if (s === "macho") return "Macho";
  return textOrEmpty(sexo);
}

function formatEspecie(especie) {
  const s = String(especie || "").trim().toLowerCase();
  if (s === "perro" || s === "canino") return "Canino";
  if (s === "gato" || s === "felino") return "Felino";
  return textOrEmpty(especie);
}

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

function Section({ title, children, accent, fontSize }) {
  if (!children) return null;
  return (
    <div className="space-y-1.5">
      <p className="font-bold uppercase tracking-wide" style={{ color: accent, fontSize }}>
        {title}
      </p>
      <div className="whitespace-pre-wrap leading-relaxed text-stone-800">{children}</div>
    </div>
  );
}

function Vital({ label, value }) {
  const v = textOrEmpty(value);
  if (!v) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1 text-stone-800">
      <span className="font-semibold text-stone-900">{label}:</span> {v}
    </span>
  );
}

/**
 * Historia clínica en formato documento (A4) para exportar a JPEG.
 */
const HistoriaClinicaDocumento = forwardRef(function HistoriaClinicaDocumento(
  {
    clinica,
    paciente,
    cliente,
    consulta,
    config: configOverride,
  },
  ref,
) {
  const cfg = configOverride || recetaConfigDeClinica(clinica);
  const scale = recetaEscalaLetra();
  const fs = (px) => `${Math.round(px * scale)}px`;
  const telefono = textOrEmpty(clinica?.telefono);
  const logoUrl = clinica?.logo_url || null;
  const headerLogoSize = Number(cfg.logo_tamano) || 110;
  const direccion = direccionMembrete(clinica);
  const accent = cfg.color_acento;
  const cardBg = accentToRgba(accent, 0.07);
  const showLeftHeader = cfg.mostrar_logo || cfg.mostrar_nombre_clinica;
  const showRightHeader =
    (cfg.mostrar_telefono && telefono) || (cfg.mostrar_direccion && direccion);
  const showWatermark = Boolean(cfg.mostrar_marca_agua && logoUrl);

  const firmadoPor =
    consulta?.firmado_por ||
    consulta?.clinica_veterinarios?.nombre ||
    "";
  const vet = parseFirmadoPor(firmadoPor);
  const firmaImagen =
    consulta?.firma_imagen || consulta?.clinica_veterinarios?.firma_digital || null;

  const pacienteMeta = [
    formatEspecie(paciente?.especie),
    formatGenero(paciente?.sexo),
    textOrEmpty(paciente?.raza),
    formatEdad(paciente?.fecha_nacimiento),
  ].filter(Boolean);

  const fechaConsulta = consulta?.fecha
    ? formatDateTime(consulta.fecha)
    : formatDate(new Date());

  const peso =
    consulta?.peso != null && consulta?.peso !== ""
      ? `${consulta.peso} kg`
      : paciente?.peso != null && paciente?.peso !== ""
        ? `${paciente.peso} kg`
        : "";
  const temperatura =
    consulta?.temperatura != null && consulta?.temperatura !== ""
      ? `${consulta.temperatura} °C`
      : "";
  const medicacion = formatHcMedicacionDisplay(consulta?.medicacion) || "";

  const bodyFs = fs(14);
  const titleFs = fs(11);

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

      <div
        className="mb-5 grid grid-cols-2 gap-0 overflow-hidden rounded-xl"
        style={{ backgroundColor: cardBg }}
      >
        <div className="space-y-1.5 border-r border-stone-200/80 px-4 py-3.5">
          <p className="leading-snug text-stone-800" style={{ fontSize: bodyFs }}>
            <span className="font-semibold text-stone-900">Tutor:</span>{" "}
            {textOrEmpty(cliente?.nombre_completo) || "—"}
          </p>
          {cliente?.dni ? (
            <p className="leading-snug text-stone-800" style={{ fontSize: bodyFs }}>
              <span className="font-semibold text-stone-900">DNI:</span> {cliente.dni}
            </p>
          ) : null}
          {cliente?.direccion ? (
            <p className="leading-snug text-stone-800" style={{ fontSize: bodyFs }}>
              <span className="font-semibold text-stone-900">Domicilio:</span>{" "}
              {cliente.direccion}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5 px-4 py-3.5">
          <p className="leading-snug text-stone-800" style={{ fontSize: bodyFs }}>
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
          <p className="leading-snug text-stone-800" style={{ fontSize: bodyFs }}>
            <span className="font-semibold text-stone-900">Fecha:</span> {fechaConsulta}
          </p>
        </div>
      </div>

      <p
        className="mb-4 font-bold leading-tight"
        style={{ color: accent, fontSize: fs(20) }}
      >
        Historia clínica
      </p>

      <div className="relative space-y-4" style={{ fontSize: bodyFs }}>
        {showWatermark ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt=""
            aria-hidden
            crossOrigin="anonymous"
            className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 object-contain"
            style={{ width: 320, height: 320, opacity: 0.05 }}
          />
        ) : null}

        {(peso ||
          temperatura ||
          consulta?.tllc ||
          consulta?.fc ||
          consulta?.fr) && (
          <div className="relative z-[1] flex flex-wrap gap-2" style={{ fontSize: fs(12) }}>
            <Vital label="Peso" value={peso} />
            <Vital label="Temp." value={temperatura} />
            <Vital label="TLLC" value={consulta?.tllc} />
            <Vital label="FC" value={consulta?.fc != null ? `${consulta.fc}` : ""} />
            <Vital label="FR" value={consulta?.fr != null ? `${consulta.fr}` : ""} />
          </div>
        )}

        <div className="relative z-[1] space-y-4">
          <Section title="Motivo" accent={accent} fontSize={titleFs}>
            {textOrEmpty(consulta?.motivo) || "—"}
          </Section>
          <Section title="Anamnesis" accent={accent} fontSize={titleFs}>
            {textOrEmpty(consulta?.anamnesis) || null}
          </Section>
          <Section title="Examen físico" accent={accent} fontSize={titleFs}>
            {textOrEmpty(consulta?.examen_fisico) || null}
          </Section>
          <Section title="Diagnóstico" accent={accent} fontSize={titleFs}>
            {textOrEmpty(consulta?.diagnostico) || "—"}
          </Section>
          <Section title="Tratamiento" accent={accent} fontSize={titleFs}>
            {textOrEmpty(consulta?.tratamiento) || null}
          </Section>
          <Section title="Medicación" accent={accent} fontSize={titleFs}>
            {medicacion || null}
          </Section>
          <Section title="Observaciones" accent={accent} fontSize={titleFs}>
            {textOrEmpty(consulta?.observaciones) || null}
          </Section>
        </div>
      </div>

      <div className="mt-8 flex items-end justify-between gap-8">
        <div
          className="min-w-0 max-w-[340px] space-y-2 leading-snug text-stone-700"
          style={{ fontSize: fs(13) }}
        >
          {cfg.texto_pie ? (
            <p className="text-stone-500" style={{ fontSize: fs(11) }}>
              {cfg.texto_pie}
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

export default HistoriaClinicaDocumento;
