"use client";

import { useCallback, useRef, useState } from "react";

import HistoriaClinicaDocumento from "@/components/clinica/HistoriaClinicaDocumento";
import { exportRecetaJpeg } from "@/components/clinica/RecetaDocumento";
import {
  obtenerCliente,
  obtenerConsulta,
  obtenerPaciente,
} from "@/lib/chapitas/clinicaOps";
import { obtenerClinica } from "@/lib/chapitas/clinicas";
import { descargarBlobLocal, slugNombreArchivo } from "@/lib/chapitas/downloadFile";

async function waitForHcDocReady(hcDocRef, { timeoutMs = 6000 } = {}) {
  const start = Date.now();
  while (!hcDocRef.current) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("El documento no está listo para exportar.");
    }
    await new Promise((r) => requestAnimationFrame(r));
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const imgs = Array.from(hcDocRef.current.querySelectorAll("img"));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          }),
    ),
  );
  await new Promise((r) => setTimeout(r, 80));
}

/**
 * Export JPEG de una historia clínica (mismo documento que en Historias).
 * @param {string} clinicaId
 */
export default function useHcJpegExport(clinicaId) {
  const hcDocRef = useRef(null);
  const [hcExport, setHcExport] = useState(null);
  const [hcExportBusy, setHcExportBusy] = useState(false);
  const [hcExportError, setHcExportError] = useState("");

  const descargarConsulta = useCallback(
    async (c) => {
      if (!c?.id || !clinicaId || hcExportBusy) return;
      setHcExportBusy(true);
      setHcExportError("");
      try {
        const consultaFull = await obtenerConsulta(c.id);
        const pacienteId = consultaFull.paciente_id || c.paciente_id;
        const clienteId =
          consultaFull.cliente_id ||
          c.cliente_id ||
          consultaFull.clinica_pacientes?.cliente_id ||
          null;
        const [clinicaData, pacienteData, clienteData] = await Promise.all([
          obtenerClinica(clinicaId),
          pacienteId ? obtenerPaciente(pacienteId).catch(() => null) : Promise.resolve(null),
          clienteId ? obtenerCliente(clienteId).catch(() => null) : Promise.resolve(null),
        ]);
        const paciente =
          pacienteData ||
          consultaFull.clinica_pacientes ||
          c.clinica_pacientes ||
          null;
        const cliente = clienteData || paciente?.clinica_clientes || null;
        setHcExport({
          consulta: consultaFull,
          clinica: clinicaData,
          paciente,
          cliente,
        });
        await waitForHcDocReady(hcDocRef);
        const nombre = paciente?.nombre || c.clinica_pacientes?.nombre || "mascota";
        const filename = `historia-clinica-${slugNombreArchivo(nombre)}-${String(
          consultaFull.fecha || c.fecha || "",
        ).slice(0, 10)}.jpg`;
        const file = await exportRecetaJpeg(hcDocRef.current, filename);
        descargarBlobLocal(file, file.name);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "No se pudo descargar la historia clínica.";
        setHcExportError(msg);
        throw err;
      } finally {
        setHcExport(null);
        setHcExportBusy(false);
      }
    },
    [clinicaId, hcExportBusy],
  );

  const hcExportHost = hcExport ? (
    <div
      aria-hidden
      className="pointer-events-none fixed left-[-10000px] top-0 z-[-1] opacity-0"
    >
      <HistoriaClinicaDocumento
        ref={hcDocRef}
        clinica={hcExport.clinica}
        paciente={hcExport.paciente}
        cliente={hcExport.cliente}
        consulta={hcExport.consulta}
      />
    </div>
  ) : null;

  return {
    descargarConsulta,
    hcExportHost,
    hcExportBusy,
    hcExportError,
    setHcExportError,
  };
}
