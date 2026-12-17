"use client";

import { useEffect, useMemo, useState } from "react";

import {
  IconCalendar,
  IconCheck,
  IconEdit,
  IconX,
} from "@/components/panel/icons";
import {
  DESPARASITACION_VIGENCIA_DIAS,
  catalogoDesparasitacionesConEstado,
  proximaFechaDesparasitacion,
} from "@/lib/chapitas/desparasitaciones";
import { formatDate as formatDateApp } from "@/lib/dateFormat";
import { confirmGuardar } from "@/lib/confirmAction";

/** Muestra DD/MM/YY; el value interno sigue siendo YYYY-MM-DD. */
function DatePickerDdMmYy({
  value,
  onChange,
  disabled = false,
  "aria-label": ariaLabel,
  min = undefined,
}) {
  const iso = value ? String(value).slice(0, 10) : "";
  const label = iso ? formatDateApp(iso) : "DD/MM/YY";

  return (
    <div
      className={`relative flex h-7 w-[6.75rem] items-center gap-1 overflow-hidden rounded-md border border-stone-200 bg-white px-1.5 text-[11px] ${
        disabled ? "opacity-60" : ""
      }`}
    >
      <IconCalendar
        className="pointer-events-none h-3.5 w-3.5 shrink-0 text-stone-400"
        aria-hidden
      />
      <span
        className={`pointer-events-none min-w-0 truncate tabular-nums ${
          iso ? "text-aguara-ink" : "text-stone-400"
        }`}
      >
        {label}
      </span>
      <input
        type="date"
        disabled={disabled}
        value={iso}
        min={min}
        onChange={(e) => {
          let next = e.target.value;
          if (next && min && next < min) next = min;
          onChange(next || "");
        }}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* ignore */
          }
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={ariaLabel || "Elegir fecha"}
      />
    </div>
  );
}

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
  vigenciaDias = DESPARASITACION_VIGENCIA_DIAS,
  onGuardarVigencia = null,
}) {
  const diasEfectivos = useMemo(() => {
    const n = Number(vigenciaDias);
    return Number.isFinite(n) && n >= 1 && n <= 730
      ? Math.round(n)
      : DESPARASITACION_VIGENCIA_DIAS;
  }, [vigenciaDias]);

  const filas = useMemo(
    () => catalogoDesparasitacionesConEstado(desparasitaciones),
    [desparasitaciones],
  );
  const [editProducto, setEditProducto] = useState(null);
  const [editFecha, setEditFecha] = useState("");
  const [editProxima, setEditProxima] = useState("");
  const [proximaManual, setProximaManual] = useState(false);
  const [vigenciaDraft, setVigenciaDraft] = useState(String(diasEfectivos));
  const [localBusy, setLocalBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setVigenciaDraft(String(diasEfectivos));
  }, [diasEfectivos]);

  const trabajando = busy || localBusy;
  const hayColocadas = filas.some((f) => f.ultima);
  const hayVencidas = filas.some((f) => f.vencida);
  const alDia = hayColocadas && !hayVencidas;

  function resetEdit() {
    setEditProducto(null);
    setEditFecha("");
    setEditProxima("");
    setProximaManual(false);
  }

  function aplicarFechaAplicacion(value) {
    setEditFecha(value);
    if (!proximaManual) {
      setEditProxima(proximaFechaDesparasitacion(value, diasEfectivos) || "");
    }
  }

  async function handleGuardarVigencia() {
    if (!onGuardarVigencia) return;
    const n = Number(vigenciaDraft);
    if (!Number.isFinite(n) || n < 1 || n > 730) {
      setError("La vigencia debe ser entre 1 y 730 días.");
      return;
    }
    if (!(await confirmGuardar("la vigencia de desparasitación de esta mascota"))) {
      return;
    }
    setLocalBusy(true);
    setError("");
    try {
      await onGuardarVigencia(Math.round(n));
      if (editProducto && editFecha && !proximaManual) {
        setEditProxima(
          proximaFechaDesparasitacion(editFecha, Math.round(n)) || "",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la vigencia.",
      );
    } finally {
      setLocalBusy(false);
    }
  }

  async function handleGuardar(fila) {
    if (!editFecha) {
      setError("Indicá la fecha de aplicación.");
      return;
    }
    const proxima =
      editProxima || proximaFechaDesparasitacion(editFecha, diasEfectivos);
    if (!proxima) {
      setError("Indicá la fecha de vencimiento.");
      return;
    }
    if (proxima < editFecha) {
      setError("El vencimiento no puede ser anterior a la aplicación.");
      return;
    }
    if (!(await confirmGuardar(`la fecha de “${fila.producto}”`))) return;
    setLocalBusy(true);
    setError("");
    try {
      const payload = {
        fecha: editFecha,
        proxima_fecha: proxima,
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
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
        <span className="rounded-full bg-stone-100 px-2 py-0.5 font-medium">
          Interna / externa
        </span>
        <label className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="shrink-0">Vence a</span>
          <input
            type="number"
            min={1}
            max={730}
            inputMode="numeric"
            aria-label="Días de vigencia de desparasitación"
            className={`${fieldClass} h-7 w-14 py-0 text-center text-[11px]`}
            value={vigenciaDraft}
            disabled={trabajando || !onGuardarVigencia}
            onChange={(e) => setVigenciaDraft(e.target.value)}
          />
          <span>días</span>
        </label>
        {onGuardarVigencia && String(vigenciaDraft) !== String(diasEfectivos) ? (
          <button
            type="button"
            className="rounded-md bg-stone-900 px-2 py-1 text-[10px] font-medium text-white disabled:opacity-50"
            disabled={trabajando}
            onClick={handleGuardarVigencia}
          >
            Guardar vigencia
          </button>
        ) : null}
      </div>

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
              <div className="flex items-start gap-2">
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

                  {editing ? (
                    <div className="mt-1.5 flex flex-wrap items-end gap-2">
                      <label className="space-y-0.5">
                        <span className="block text-[10px] text-stone-500">
                          Aplicación
                        </span>
                        <DatePickerDdMmYy
                          aria-label={`Fecha de ${fila.producto}`}
                          value={editFecha}
                          disabled={trabajando}
                          onChange={aplicarFechaAplicacion}
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="block text-[10px] text-stone-500">
                          Vencimiento
                        </span>
                        <DatePickerDdMmYy
                          aria-label={`Vencimiento de ${fila.producto}`}
                          value={editProxima}
                          disabled={trabajando}
                          min={editFecha || undefined}
                          onChange={(next) => {
                            setProximaManual(true);
                            setEditProxima(next);
                          }}
                        />
                      </label>
                      <div className="flex items-center gap-0.5 pb-px">
                        <button
                          type="button"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
                          disabled={trabajando}
                          title="Guardar (crea recordatorio)"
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
                      <p className="basis-full text-[10px] text-stone-400">
                        Se crea un recordatorio para la fecha de vencimiento.
                      </p>
                    </div>
                  ) : null}
                </div>

                {!editing ? (
                  <ActionIconBtn
                    title={editTitle}
                    disabled={trabajando}
                    onClick={() => {
                      const fechaAplicacion = ultima?.fecha
                        ? String(ultima.fecha).slice(0, 10)
                        : new Date().toISOString().slice(0, 10);
                      const proxima =
                        ultima?.proxima_fecha
                          ? String(ultima.proxima_fecha).slice(0, 10)
                          : proximaFechaDesparasitacion(
                              fechaAplicacion,
                              diasEfectivos,
                            ) || "";
                      setEditProducto(fila.producto);
                      setEditFecha(fechaAplicacion);
                      setEditProxima(proxima);
                      setProximaManual(Boolean(ultima?.proxima_fecha));
                      setError("");
                    }}
                  >
                    {sinColocar ? (
                      <IconCalendar className="h-3.5 w-3.5" />
                    ) : (
                      <IconEdit className="h-3.5 w-3.5" />
                    )}
                  </ActionIconBtn>
                ) : null}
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
