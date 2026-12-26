"use client";

import { useState } from "react";

import { parseTemperamentos } from "@/components/mascotas/MascotaRegistroFields";
import { IconPencil } from "@/components/shared/petProfileIcons";
import { quitarMedicacionRepetida } from "@/lib/chapitas/medicacionTexto";
import { parseAppDate } from "@/lib/dateFormat";

function pad2(n) {
  return String(n).padStart(2, "0");
}

/** DD/MM/YYYY para el perfil. */
export function formatFechaNacimientoPerfil(value) {
  const date = parseAppDate(value);
  if (!date) return null;
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatEdadLarga(fechaNacimiento) {
  const born = parseAppDate(fechaNacimiento);
  if (!born) return null;
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  let months = now.getMonth() - born.getMonth();
  if (now.getDate() < born.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return null;
  if (years <= 0 && months <= 0) return "< 1 mes";
  const parts = [];
  if (years > 0) parts.push(years === 1 ? "1 año" : `${years} años`);
  if (months > 0) parts.push(months === 1 ? "1 mes" : `${months} meses`);
  return parts.join(", ");
}

export function etiquetaCastrado(castrado, sexo) {
  const hembra = String(sexo || "").toLowerCase() === "hembra";
  const base = hembra ? "Castrada" : String(sexo || "").toLowerCase() === "macho" ? "Castrado" : "Castrado/a";
  if (castrado === true || castrado === "si") return `${base}: Sí`;
  if (castrado === false || castrado === "no") return `${base}: No`;
  return `${base}: No sé`;
}

function displayValue(value) {
  if (value == null) return "—";
  const text = String(value).trim();
  return text || "—";
}

function pesoPill(peso) {
  if (peso == null || peso === "") return null;
  const n = Number(peso);
  if (!Number.isFinite(n)) return `${peso} kg`;
  return `${n} kg`;
}

function IconCopy({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function IconWarning({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 9v4.5" />
      <path d="M12 17h.01" />
      <path d="M10.3 4.7 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.7a2 2 0 0 0-3.4 0Z" />
    </svg>
  );
}

function IconCheck({ className = "h-3.5 w-3.5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m5 12 5 5 9-9" />
    </svg>
  );
}

function Pill({ children, className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium leading-none ${className}`}
    >
      {children}
    </span>
  );
}

function IdentField({ label, value, valueClassName = "text-aguara-ink", copyValue = null }) {
  const [copied, setCopied] = useState(false);
  const empty = value == null || (typeof value === "string" && !value.trim());

  async function handleCopy() {
    if (!copyValue) return;
    try {
      await navigator.clipboard.writeText(String(copyValue));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="rounded-xl bg-white px-3 py-2.5 shadow-[0_1px_0_rgba(28,25,23,0.04)] ring-1 ring-[#efe4d4]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-400">{label}</p>
      <div className="mt-1 flex min-h-[1.25rem] items-center justify-between gap-2">
        <p className={`min-w-0 truncate text-sm font-semibold tabular-nums ${empty ? "font-medium text-stone-400" : valueClassName}`}>
          {empty ? "—" : value}
        </p>
        {copyValue && !empty ? (
          <button
            type="button"
            onClick={() => void handleCopy()}
            title={copied ? "Copiado" : "Copiar"}
            aria-label={copied ? "Copiado" : `Copiar ${label}`}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-stone-400 transition hover:bg-stone-50 hover:text-aguara-ink"
          >
            {copied ? <IconCheck className="h-3.5 w-3.5 text-emerald-600" /> : <IconCopy />}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ClinicalCell({ label, value, className = "" }) {
  return (
    <div className={className}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-stone-400">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-aguara-ink">{displayValue(value)}</p>
    </div>
  );
}

/**
 * Cabecera visual del perfil de mascota (clínica y tutor).
 * Conserva foto, datos clínicos, identificadores y aviso de atención.
 */
export default function MascotaPerfilCabecera({
  nombre,
  fotoUrl,
  especie,
  raza,
  sexo,
  peso,
  castrado,
  temperamento,
  fechaNacimiento,
  color,
  enfermedad,
  alergias,
  otrosDatos,
  medicacion = undefined,
  nroSistema,
  identificadorQr,
  chip,
  fallecido = false,
  extraBadges = null,
  juntoNombre = null,
  onEdit = null,
  onFotoClick = null,
  uploadingFoto = false,
  canChangeFoto = true,
  atencion = null,
  extraRight = null,
  extraHeader = null,
}) {
  const temperamentos = parseTemperamentos(temperamento);
  const edadLarga = formatEdadLarga(fechaNacimiento);
  const nacLabel = formatFechaNacimientoPerfil(fechaNacimiento);
  const edadPill = edadLarga
    ? `Edad: ${edadLarga}${nacLabel ? ` (nac: ${nacLabel})` : ""}`
    : nacLabel
      ? `Nac: ${nacLabel}`
      : null;
  const colorTexto = String(color || "").trim();
  const identidad = [especie, raza, sexo, pesoPill(peso)].filter(
    (v) => v != null && String(v).trim(),
  );
  const fotoLabel = uploadingFoto
    ? "Subiendo…"
    : fotoUrl
      ? "Cambiar foto"
      : "Agregar foto";

  const atencionTexto = String(atencion?.text || "").trim();
  const showAtencion = Boolean(atencion && (atencionTexto || atencion.emptyLabel));

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl bg-[#F9EEDD] px-4 py-4 sm:px-5 sm:py-5">
        {onEdit ? (
          <button
            type="button"
            title="Editar"
            aria-label="Editar datos de la mascota"
            className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-xl bg-white/90 text-stone-500 shadow-sm ring-1 ring-black/5 transition hover:bg-white hover:text-[#F26419] sm:right-4 sm:top-4"
            onClick={onEdit}
          >
            <IconPencil className="h-4 w-4" />
          </button>
        ) : null}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative mx-auto w-[8.5rem] shrink-0 overflow-hidden rounded-2xl bg-white/50 sm:mx-0 sm:w-[9.25rem]">
            {fotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotoUrl} alt="" className="aspect-square w-full object-cover" />
            ) : (
              <span className="grid aspect-square w-full place-items-center bg-[#f3efe6] text-4xl font-semibold text-[#F26419]">
                {nombre?.charAt(0)?.toUpperCase() || "·"}
              </span>
            )}
            {canChangeFoto && onFotoClick ? (
              <button
                type="button"
                disabled={uploadingFoto}
                onClick={onFotoClick}
                className="absolute inset-x-0 bottom-0 bg-black/45 px-2 py-1.5 text-center text-[11px] font-medium text-white disabled:opacity-70"
              >
                {fotoLabel}
              </button>
            ) : null}
          </div>

          <div className={`min-w-0 flex-1 ${extraHeader ? "" : "pr-10"}`}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pr-10">
              <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-[2rem]">
                {nombre || "Sin nombre"}
              </h1>
              {juntoNombre}
            </div>

            {identidad.length ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {identidad.map((item) => (
                  <Pill key={item} className="bg-white text-stone-600 ring-1 ring-white/80">
                    {item}
                  </Pill>
                ))}
              </div>
            ) : null}

            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill className="bg-[#d7ead3] text-[#2f6b3a]">{etiquetaCastrado(castrado, sexo)}</Pill>
              {temperamentos.length ? (
                <Pill className="bg-[#f3e0b8] text-[#8a5b12]">
                  Temperamento: {temperamentos.join(", ")}
                </Pill>
              ) : null}
              {edadPill ? <Pill className="bg-[#d7e6f4] text-[#2b5d86]">{edadPill}</Pill> : null}
              {colorTexto ? (
                <Pill className="bg-[#e9e0f3] text-[#5f4387]">Color: {colorTexto}</Pill>
              ) : null}
              {fallecido ? (
                <Pill className="bg-stone-200 text-stone-700">Fallecido/a</Pill>
              ) : null}
              {extraBadges}
            </div>
          </div>

          {extraHeader ? (
            <div className="w-full shrink-0 sm:ml-auto sm:w-[15.5rem] sm:pr-10">
              {extraHeader}
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(16.5rem,0.85fr)]">
        <section className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <h2 className="text-base font-semibold text-slate-900">Datos clínicos y de salud</h2>
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-stone-400">
            Información médica y de salud
          </p>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <ClinicalCell label="Enfermedades" value={enfermedad} />
            <ClinicalCell label="Alergias" value={alergias} />
            <ClinicalCell label="Medicación" value={medicacion} />
          </div>
          <div className="mt-4">
            <ClinicalCell
              label="Otros datos / observaciones de interés"
              value={quitarMedicacionRepetida(otrosDatos, medicacion)}
            />
          </div>

          {showAtencion ? (
            atencion.onClick ? (
              <button
                type="button"
                onClick={atencion.onClick}
                className="mt-4 flex w-full items-start gap-2.5 rounded-xl bg-[#fde8d4] px-3.5 py-3 text-left transition hover:bg-[#fcdcc0]"
              >
                <span className="mt-0.5 text-[#c45c12]">
                  <IconWarning />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[#9a4310]">
                    {atencion.title || "Atención en consulta:"}
                  </span>
                  <span className="mt-0.5 block whitespace-pre-wrap text-sm leading-snug text-stone-700">
                    {atencionTexto || atencion.emptyLabel}
                  </span>
                </span>
              </button>
            ) : (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#fde8d4] px-3.5 py-3">
                <span className="mt-0.5 text-[#c45c12]">
                  <IconWarning />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#9a4310]">
                    {atencion.title || "Atención en consulta:"}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm leading-snug text-stone-700">
                    {atencionTexto}
                  </p>
                </div>
              </div>
            )
          ) : null}
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl bg-[#F9EEDD] p-4 sm:p-5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-500">
              Datos identificatorios
            </h2>
            <div className="mt-3 space-y-2.5">
              <IdentField
                label="ID de sistema"
                value={nroSistema}
                copyValue={nroSistema}
              />
              <IdentField
                label="Identificador QR"
                value={identificadorQr}
                valueClassName="text-[#F26419]"
                copyValue={identificadorQr}
              />
              <IdentField label="Número de chip" value={chip} />
            </div>
          </section>
          {extraRight}
        </div>
      </div>
    </div>
  );
}
