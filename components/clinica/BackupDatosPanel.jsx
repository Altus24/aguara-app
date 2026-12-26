"use client";

import { useRef, useState } from "react";

import { cardClass, primaryBtnClass, secondaryBtnClass } from "@/components/clinica/ui";
import { useClinicAccess } from "@/context/ClinicAccessContext";
import {
  exportarBackupClinica,
  previsualizarBackupClinica,
  restaurarBackupClinicaFaltantes,
} from "@/lib/chapitas/clinicaBackup";
import HelpHint from "@/components/shared/HelpHint";
import { confirmAccion, confirmGuardar } from "@/lib/confirmAction";

const ETIQUETAS = {
  clientes: "tutores",
  pacientes: "mascotas",
  consultas: "consultas",
  vacunas: "vacunas",
  desparasitaciones: "desparasitaciones",
  tratamientos: "tratamientos",
  recordatorios: "recordatorios",
  archivos: "archivos",
};

function resumenFaltantes(faltantes) {
  return Object.entries(faltantes || {})
    .filter(([, n]) => n > 0)
    .map(([key, n]) => `${n} ${ETIQUETAS[key] || key}`)
    .join(", ");
}

export default function BackupDatosPanel({ clinica }) {
  const { canWrite } = useClinicAccess();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [accion, setAccion] = useState("");
  const [progreso, setProgreso] = useState("");
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [preview, setPreview] = useState(null);
  const [restaurado, setRestaurado] = useState(null);

  async function handleDescargar() {
    if (busy || !clinica?.id) return;
    const ok = await confirmAccion(
      "Se va a descargar un ZIP con tutores, mascotas, historias clínicas y archivos de esta clínica. Contiene datos personales y clínicos: guardalo en un lugar seguro.",
    );
    if (!ok) return;

    setBusy(true);
    setAccion("export");
    setError("");
    setResultado(null);
    setProgreso("Preparando el backup…");
    try {
      const resumen = await exportarBackupClinica(clinica, {
        onProgress: (info) => setProgreso(info?.mensaje || "Generando backup…"),
      });
      setResultado(resumen);
      setProgreso("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar el backup.");
      setProgreso("");
    } finally {
      setBusy(false);
      setAccion("");
    }
  }

  async function handleElegirArchivo(event) {
    const file = event.target.files?.[0] || null;
    setArchivo(file);
    setPreview(null);
    setRestaurado(null);
    setError("");
    if (!file || !clinica?.id) return;

    setBusy(true);
    setAccion("preview");
    setProgreso("Leyendo el backup…");
    try {
      const info = await previsualizarBackupClinica(clinica, file);
      setPreview(info);
      setProgreso("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer el backup.");
      setProgreso("");
    } finally {
      setBusy(false);
      setAccion("");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleRestaurar() {
    if (busy || !clinica?.id || !archivo || !preview) return;
    if (!canWrite) return;
    if (!(await confirmGuardar("la recuperación de registros faltantes desde este backup"))) {
      return;
    }

    setBusy(true);
    setAccion("restore");
    setError("");
    setRestaurado(null);
    setProgreso("Recuperando registros faltantes…");
    try {
      const resumen = await restaurarBackupClinicaFaltantes(clinica, archivo, {
        onProgress: (info) => setProgreso(info?.mensaje || "Recuperando…"),
      });
      setRestaurado(resumen);
      setPreview((prev) =>
        prev
          ? {
              ...prev,
              totalFaltantes: 0,
              faltantes: Object.fromEntries(
                Object.keys(prev.faltantes || {}).map((key) => [key, 0]),
              ),
            }
          : prev,
      );
      setProgreso("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo recuperar el backup.");
      setProgreso("");
    } finally {
      setBusy(false);
      setAccion("");
    }
  }

  return (
    <div className="space-y-4">
      <div className={cardClass}>
        <div className="flex items-center gap-1.5">
          <h3 className="text-base font-semibold text-aguara-ink">Backup de datos</h3>
          <HelpHint text="Descargá una copia de los tutores, mascotas e historias clínicas de esta veterinaria, incluidos archivos, fotos y fichas dadas de baja. El archivo queda en tu computadora; Aguará no lo guarda. Incluye tablas en CSV y un JSON completo, fotos, estudios y comprobantes de vacunas, y solo datos cargados en esta clínica." />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={primaryBtnClass}
            onClick={handleDescargar}
            disabled={busy || !clinica?.id}
          >
            {accion === "export" ? "Generando backup…" : "Descargar backup"}
          </button>
        </div>

        {resultado ? (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            Se descargó {resultado.filename}. Tutores: {resultado.conteos.clientes}.
            Mascotas: {resultado.conteos.pacientes}. Consultas: {resultado.conteos.consultas}.
            Archivos: {resultado.archivosOk}
            {resultado.archivosFaltantes
              ? ` (${resultado.archivosFaltantes} no se pudieron bajar; están listados en el ZIP).`
              : "."}
          </p>
        ) : null}
      </div>

      <div className={cardClass}>
        <div className="flex items-center gap-1.5">
          <h3 className="text-base font-semibold text-aguara-ink">Recuperar backup</h3>
          <HelpHint text="Cargá un ZIP descargado desde esta misma clínica. Solo se agregan registros que hoy no están. Lo que ya existe no se modifica ni se pisa." />
        </div>

        {!canWrite ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Con el plan vencido podés descargar el backup, pero no recuperar datos
            hasta renovar el acceso.
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={handleElegirArchivo}
            disabled={busy || !clinica?.id}
          />
          <button
            type="button"
            className={secondaryBtnClass}
            onClick={() => inputRef.current?.click()}
            disabled={busy || !clinica?.id}
          >
            Elegir ZIP
          </button>
          {archivo ? (
            <p className="text-sm text-stone-600">{archivo.name}</p>
          ) : (
            <p className="text-sm text-stone-500">Ningún archivo elegido.</p>
          )}
        </div>

        {preview ? (
          <div className="mt-4 rounded-lg border border-stone-200 bg-stone-50 px-3 py-3 text-sm text-stone-700">
            {preview.totalFaltantes ? (
              <p>
                Faltan {preview.totalFaltantes} registros: {resumenFaltantes(preview.faltantes)}.
              </p>
            ) : (
              <p>Este backup no tiene registros faltantes en la clínica.</p>
            )}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={primaryBtnClass}
            onClick={handleRestaurar}
            disabled={
              busy ||
              !canWrite ||
              !archivo ||
              !preview ||
              preview.totalFaltantes === 0
            }
          >
            {accion === "restore" ? "Recuperando…" : "Recuperar faltantes"}
          </button>
          {progreso ? <p className="text-sm text-stone-500">{progreso}</p> : null}
        </div>

        {restaurado ? (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {restaurado.totalRestaurados
              ? `Se recuperaron ${restaurado.totalRestaurados} registros y ${restaurado.archivosRestaurados} archivos.`
              : "No había registros faltantes para recuperar."}
            {restaurado.errores?.length
              ? ` Algunos ítems no se pudieron recuperar (${restaurado.errores.length}).`
              : ""}
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
    </div>
  );
}
