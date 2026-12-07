"use client";

import { formatHcMedicacionDisplay } from "@/lib/chapitas/hcMedicacion";
import { parsePedidosEstudio } from "@/lib/chapitas/pedidoEstudio";
import { formatDateTime, secondaryBtnClass } from "@/components/tutor/ui";

export function archivoConsultaPorTipo(archivos, consultaId, tipos) {
  const wanted = new Set((tipos || []).map((t) => String(t).toLowerCase()));
  return (
    (archivos || []).find(
      (a) =>
        a.consulta_id === consultaId &&
        wanted.has(String(a.tipo || "").toLowerCase()) &&
        a.url,
    ) || null
  );
}

export function archivosConsultaPorTipo(archivos, consultaId, tipos) {
  const wanted = new Set((tipos || []).map((t) => String(t).toLowerCase()));
  return (archivos || []).filter(
    (a) =>
      a.consulta_id === consultaId &&
      wanted.has(String(a.tipo || "").toLowerCase()) &&
      a.url,
  );
}

export function IconVer({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconDescargar({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 21h14" />
    </svg>
  );
}

/**
 * Fila de consulta al estilo ficha tutor: fecha · clínica, Motivo/Dx, badges R/E, descarga y ojo.
 */
export function ConsultaHistorialRow({
  consulta,
  archivos = [],
  titlePrefix = "",
  metaSuffix = null,
  showTratamiento = true,
  onOpen,
  onDownload = null,
  actionSlot = null,
}) {
  const recetasArchivo = archivosConsultaPorTipo(archivos, consulta.id, ["receta"]);
  const estudiosArchivo = archivosConsultaPorTipo(archivos, consulta.id, [
    "pedido_estudio",
    "estudio",
  ]);

  return (
    <li className="py-1">
      <div className="flex items-start gap-2 rounded-xl px-1 py-3 transition hover:bg-[#FFF1E8]/70 sm:px-2">
        <button
          type="button"
          onClick={() => onOpen?.(consulta)}
          className="min-w-0 flex-1 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F26419]"
        >
          <p className="font-medium text-aguara-ink">
            {titlePrefix}
            {formatDateTime(consulta.fecha)}
            {consulta.clinicas?.nombre ? ` · ${consulta.clinicas.nombre}` : ""}
          </p>
          {metaSuffix ? <div className="mt-0.5">{metaSuffix}</div> : null}
          <p className="mt-1 text-stone-600">Motivo: {consulta.motivo || "—"}</p>
          <p className="text-stone-600">Diagnóstico: {consulta.diagnostico || "—"}</p>
          {showTratamiento && consulta.tratamiento ? (
            <p className="text-stone-600">Tratamiento: {consulta.tratamiento}</p>
          ) : null}
        </button>
        <div className="flex shrink-0 items-center gap-0.5 pt-0.5 sm:gap-1">
          {recetasArchivo.map((archivo, idx) => (
            <a
              key={archivo.id || `receta-${idx}`}
              href={archivo.url}
              target="_blank"
              rel="noreferrer"
              download={archivo.nombre || "receta.jpg"}
              className="grid size-8 place-items-center rounded-full bg-[#FFF1E8] text-xs font-bold text-[#F26419] hover:bg-[#ffe4d1]"
              aria-label={
                recetasArchivo.length > 1
                  ? `Ver o descargar receta ${idx + 1}`
                  : "Ver o descargar receta"
              }
              title={
                recetasArchivo.length > 1 ? `Receta ${idx + 1}` : "Receta"
              }
              onClick={(e) => e.stopPropagation()}
            >
              {recetasArchivo.length > 1 ? `R${idx + 1}` : "R"}
            </a>
          ))}
          {estudiosArchivo.map((archivo, idx) => (
            <a
              key={archivo.id || `estudio-${idx}`}
              href={archivo.url}
              target="_blank"
              rel="noreferrer"
              download={archivo.nombre || "pedido-estudio.jpg"}
              className="grid size-8 place-items-center rounded-full bg-[#FFF1E8] text-xs font-bold text-[#F26419] hover:bg-[#ffe4d1]"
              aria-label={
                estudiosArchivo.length > 1
                  ? `Ver o descargar pedido de estudio ${idx + 1}`
                  : "Ver o descargar pedido de estudio"
              }
              title={
                estudiosArchivo.length > 1
                  ? `Pedido de estudio ${idx + 1}`
                  : "Pedido de estudio"
              }
              onClick={(e) => e.stopPropagation()}
            >
              {estudiosArchivo.length > 1 ? `E${idx + 1}` : "E"}
            </a>
          ))}
          {actionSlot}
          {typeof onDownload === "function" ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDownload(consulta);
              }}
              className="grid size-8 place-items-center rounded-full text-[#F26419] hover:bg-[#FFF1E8]"
              aria-label="Descargar consulta"
              title="Descargar consulta"
            >
              <IconDescargar className="h-5 w-5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onOpen?.(consulta)}
            className="grid size-8 place-items-center rounded-full text-[#F26419] hover:bg-[#FFF1E8]"
            aria-label="Ver historia clínica"
            title="Ver historia clínica"
          >
            <IconVer className="h-5 w-5" />
          </button>
        </div>
      </div>
    </li>
  );
}

export function ConsultaHistorialList({
  consultas,
  archivos = [],
  emptyText = "Sin consultas registradas.",
  onOpen,
  onDownload = null,
  titlePrefixFor,
  metaSuffixFor,
  actionSlotFor,
  showTratamiento = true,
}) {
  if (!consultas?.length) {
    return <p className="mt-2 text-sm text-stone-500">{emptyText}</p>;
  }
  return (
    <ul className="mt-3 divide-y divide-stone-100">
      {consultas.map((c) => (
        <ConsultaHistorialRow
          key={c.id}
          consulta={c}
          archivos={archivos}
          titlePrefix={titlePrefixFor?.(c) || ""}
          metaSuffix={metaSuffixFor?.(c) || null}
          showTratamiento={showTratamiento}
          onOpen={onOpen}
          onDownload={onDownload}
          actionSlot={actionSlotFor?.(c) || null}
        />
      ))}
    </ul>
  );
}

function HcLecturaBlock({ label, value, tone = "stone" }) {
  const box =
    tone === "orange"
      ? "border-[#F26419]/20 bg-[#FFF1E8]/50"
      : "border-stone-200 bg-stone-50";
  return (
    <div className={`rounded-xl border px-3 py-3 ${box}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</p>
      <p className="mt-1.5 whitespace-pre-line text-sm text-aguara-ink">{value || "—"}</p>
    </div>
  );
}

function HcLecturaParam({ label, value }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-3">
      <p className="text-xs font-medium text-stone-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-aguara-ink">{value || "—"}</p>
    </div>
  );
}

/** Modal de lectura completa de una HC (compartido clínica / tutor / mascota). */
export function ConsultaHcLecturaModal({
  consulta,
  perfilNombre,
  perfilPeso = null,
  archivos = [],
  onClose,
}) {
  if (!consulta) return null;

  const medicacionTxt = formatHcMedicacionDisplay(consulta.medicacion) || "";
  const vet = consulta.clinica_veterinarios;
  const clinicaNombre = consulta.clinicas?.nombre || null;
  const tempParam =
    consulta.temperatura != null ? `${consulta.temperatura} °C` : null;
  const tempLabel =
    consulta.temperatura == null
      ? "—"
      : Number(consulta.temperatura) >= 37.5 && Number(consulta.temperatura) <= 39.2
        ? `Normal (${tempParam})`
        : tempParam;
  const pesoParam =
    consulta.peso != null
      ? `${consulta.peso} kg`
      : perfilPeso != null
        ? `${perfilPeso} kg`
        : null;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-start justify-center overflow-y-auto bg-black/45 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hc-lectura-title"
      onClick={onClose}
    >
      <div
        className="my-4 w-full max-w-3xl space-y-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F26419]">Historia clínica</p>
            <h2
              id="hc-lectura-title"
              className="mt-0.5 text-xl font-semibold tracking-tight text-aguara-ink"
            >
              {perfilNombre || consulta.clinica_pacientes?.nombre || "Mascota"}
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              {formatDateTime(consulta.fecha)}
              {clinicaNombre ? ` · ${clinicaNombre}` : ""}
              {vet?.nombre
                ? ` · ${vet.nombre}${vet.matricula ? ` · Mat. ${vet.matricula}` : ""}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                consulta.cerrada
                  ? "bg-stone-100 text-stone-700"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {consulta.cerrada ? "Firmada" : "Borrador"}
            </span>
            <button type="button" className={secondaryBtnClass} onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>

        <section className="space-y-3">
          <h3 className="text-base font-semibold text-aguara-ink">
            Motivo, anamnesis y examen físico
          </h3>
          <HcLecturaBlock label="Motivo de consulta" value={consulta.motivo} />
          <HcLecturaBlock label="Anamnesis" value={consulta.anamnesis} />
          <HcLecturaBlock label="Examen físico" value={consulta.examen_fisico} />
          {consulta.observaciones ? (
            <HcLecturaBlock label="Observaciones" value={consulta.observaciones} />
          ) : null}
        </section>

        <section className="space-y-3">
          <h3 className="text-base font-semibold text-aguara-ink">Parámetros</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <HcLecturaParam label="Temperatura" value={tempLabel} />
            <HcLecturaParam label="Peso" value={pesoParam} />
            <HcLecturaParam label="Mucosas" value={consulta.mucosas} />
            <HcLecturaParam label="TLLC" value={consulta.tllc} />
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-base font-semibold text-aguara-ink">Diagnóstico</h3>
          <HcLecturaBlock
            label="Diagnóstico"
            value={
              consulta.diagnostico
                ? `${consulta.diagnostico}${
                    consulta.incluir_diagnostico_receta ? "" : ""
                  }`
                : null
            }
          />
          {consulta.incluir_uso_veterinario_receta ? (
            <p className="text-xs text-stone-500">
              Leyenda USO VETERINARIO incluida en la receta.
            </p>
          ) : null}
          {parsePedidosEstudio(consulta).map((pedido, idx, arr) => (
            <HcLecturaBlock
              key={`pedido-hc-${idx}`}
              label={arr.length > 1 ? `Pedido de estudio ${idx + 1}` : "Pedido de estudio"}
              value={`${pedido.texto}${
                pedido.incluir_diagnostico ? " · (incluye diagnóstico)" : ""
              }`}
            />
          ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <HcLecturaBlock label="Tratamiento" value={consulta.tratamiento} />
            <HcLecturaBlock label="Medicación" value={medicacionTxt} tone="orange" />
          </div>
        </section>

        {consulta.cerrada || consulta.firmado_por || consulta.firma_imagen ? (
          <section className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-4">
            <h3 className="text-base font-semibold text-aguara-ink">Firma</h3>
            {consulta.firmado_por ? (
              <p className="text-sm text-stone-700">Firmado por: {consulta.firmado_por}</p>
            ) : null}
            {consulta.cerrado_en ? (
              <p className="text-sm text-stone-500">
                Cerrada: {formatDateTime(consulta.cerrado_en)}
              </p>
            ) : null}
            {consulta.firma_imagen ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={consulta.firma_imagen}
                alt="Firma del veterinario"
                className="mt-2 max-h-24 rounded-lg border border-stone-200 bg-white object-contain p-2"
              />
            ) : null}
          </section>
        ) : null}

        {archivos.length > 0 ? (
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-aguara-ink">
              Archivos de esta consulta
            </h3>
            <ul className="divide-y divide-stone-100 text-sm">
              {archivos.map((a) => (
                <li key={a.id} className="py-2.5">
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[#F26419] hover:underline"
                  >
                    {a.nombre}
                  </a>
                  <p className="text-stone-500">
                    {a.tipo || "archivo"}
                    {a.creado_en ? ` · ${formatDateTime(a.creado_en)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
