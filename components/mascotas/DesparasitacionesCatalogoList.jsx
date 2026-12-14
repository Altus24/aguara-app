"use client";

import { useMemo, useState } from "react";

import {
  IconCalendar,
  IconCheck,
  IconEdit,
  IconX,
} from "@/components/panel/icons";
import {
  catalogoDesparasitacionesConEstado,
  proximaFechaDesparasitacion,
} from "@/lib/chapitas/desparasitaciones";
import { confirmGuardar } from "@/lib/confirmAction";

function ActionIconBtn({ title, onClick, disabled, danger = false, children }) {
  return (
    <button
      type="button"
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition disabled:opacity-50 ${
        danger
          ? "text-stone-400 hover:bg-red-50 hover:text-red-600"
          : "text-stone-400 hover:bg-stone-100 hover:text-[#F26419]"
      }`}
      disabled={disabled}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function estadoBadge(fila) {
  const base =
    "inline-flex rounded-full px-1.5 py-px text-[10px] font-medium";
  if (!fila.ultima) {
    return (
      <span className={`${base} bg-[#F26419]/12 text-[#c44f10]`}>
        Pendiente
      </span>
    );
  }
  if (fila.vencida) {
    return <span className={`${base} bg-amber-50 text-amber-900`}>Vencida</span>;
  }
  return (
    <span className={`${base} bg-emerald-50 text-emerald-800`}>Al día</span>
  );
}

/**
 * Lista compacta del catálogo de desparasitaciones (misma densidad que vacunas).
 */
export default function DesparasitacionesCatalogoList({
  desparasitaciones = [],
  formatDate,
  fieldClass,
  primaryBtnClass: _primaryBtnClass,
  secondaryBtnClass: _secondaryBtnClass,
  canUpdateDesparasitacion = () => true,
  onRegistrar,
  onActualizarFecha,
  busy = false,
}) {
  const filas = useMemo(
    () => catalogoDesparasitacionesConEstado(desparasitaciones),
    [desparasitaciones],
  );
  const [editProducto, setEditProducto] = useState(null);
  const [editFecha, setEditFecha] = useState("");
  const [localBusy, setLocalBusy] = useState(false);
  const [error, setError] = useState("");

  const trabajando = busy || localBusy;
  const hayColocadas = filas.some((f) => f.ultima);
  const hayVencidas = filas.some((f) => f.vencida);
  const alDia = hayColocadas && !hayVencidas;

  function resetEdit() {
    setEditProducto(null);
    setEditFecha("");
  }

  async function handleGuardar(fila) {
    if (!editFecha) {
      setError("Indicá la fecha de aplicación.");
      return;
    }
    if (!(await confirmGuardar(`la fecha de “${fila.producto}”`))) return;
    setLocalBusy(true);
    setError("");
    try {
      const payload = {
        fecha: editFecha,
        proxima_fecha: proximaFechaDesparasitacion(editFecha),
      };
      const ultima = fila.ultima;
      if (ultima && canUpdateDesparasitacion(ultima)) {
        await onActualizarFecha(ultima, payload);
      } else {
        await onRegistrar({
          producto: fila.producto,
          tipo: fila.tipo || null,
          ...payload,
        });
      }
      resetEdit();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la fecha.",
      );
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {alDia ? (
        <p className="flex items-center gap-1.5 text-xs">
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800">
            Al día
          </span>
          <span className="text-stone-500">Sin desparasitaciones vencidas</span>
        </p>
      ) : null}

      <ul className="overflow-hidden rounded-xl border border-stone-200 bg-white">
        {filas.map((fila) => {
          const ultima = fila.ultima;
          const editing = editProducto === fila.producto;
          const sinColocar = !ultima;
          const editTitle = sinColocar ? "Registrar fecha" : "Editar fecha";

          return (
            <li
              key={fila.tipo || fila.producto}
              className="border-b border-stone-100 px-2.5 py-1.5 last:border-b-0"
            >
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <p className="truncate text-xs font-semibold text-aguara-ink">
                      {fila.producto}
                    </p>
                    {ultima?.origen === "clinica" ? (
                      <span className="text-[10px] text-stone-400">clínica</span>
                    ) : ultima?.origen === "tutor" ? (
                      <span className="text-[10px] text-stone-400">tutor</span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {estadoBadge(fila)}
                    {!editing && ultima ? (
                      <>
                        <span className="text-[10px] tabular-nums text-stone-500">
                          {formatDate(ultima.fecha) || "—"}
                        </span>
                        <span className="text-[10px] text-stone-400">vence</span>
                        <span
                          className={`text-[10px] tabular-nums ${
                            fila.vencida
                              ? "font-medium text-amber-800"
                              : "text-stone-500"
                          }`}
                        >
                          {formatDate(fila.vencimiento) || "—"}
                        </span>
                      </>
                    ) : null}
                    {!editing && sinColocar ? (
                      <span className="text-[10px] font-medium text-[#F26419]">
                        Sin colocar
                      </span>
                    ) : null}
                  </div>
                </div>

                {editing ? (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <input
                      type="date"
                      aria-label={`Fecha de ${fila.producto}`}
                      className={`${fieldClass} h-7 w-[7.25rem] py-0 text-[11px]`}
                      value={editFecha}
                      disabled={trabajando}
                      onChange={(e) => setEditFecha(e.target.value)}
                    />
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
                      disabled={trabajando}
                      title="Guardar"
                      aria-label="Guardar fecha"
                      onClick={() => handleGuardar(fila)}
                    >
                      <IconCheck className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                      disabled={trabajando}
                      title="Cancelar"
                      aria-label="Cancelar"
                      onClick={resetEdit}
                    >
                      <IconX className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <ActionIconBtn
                    title={editTitle}
                    disabled={trabajando}
                    onClick={() => {
                      setEditProducto(fila.producto);
                      setEditFecha(
                        ultima?.fecha
                          ? String(ultima.fecha).slice(0, 10)
                          : new Date().toISOString().slice(0, 10),
                      );
                      setError("");
                    }}
                  >
                    {sinColocar ? (
                      <IconCalendar className="h-3.5 w-3.5" />
                    ) : (
                      <IconEdit className="h-3.5 w-3.5" />
                    )}
                  </ActionIconBtn>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
