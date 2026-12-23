"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { IconCalendar } from "@/components/panel/icons";
import OptionCombobox from "@/components/ui/OptionCombobox";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const DIAS_SEMANA = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

const defaultFieldClass =
  "w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-aguara-ink outline-none accent-[#f37021] focus:border-aguara-orange focus:ring-4 focus:ring-aguara-orange/15";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function isoFromParts(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function parseIso(value) {
  const raw = String(value || "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day, iso: raw };
}

function formatDisplay(iso) {
  const parsed = parseIso(iso);
  if (!parsed) return "";
  return `${pad2(parsed.day)}/${pad2(parsed.month)}/${parsed.year}`;
}

function todayIso() {
  const now = new Date();
  return isoFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function emitChange(onChange, next, name) {
  if (!onChange) return;
  onChange({
    target: { value: next, name },
    currentTarget: { value: next, name },
  });
}

function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** Lunes = 0 … Domingo = 6 */
function mondayIndex(year, month, day) {
  const weekday = new Date(year, month - 1, day).getDay();
  return weekday === 0 ? 6 : weekday - 1;
}

/**
 * Fecha con calendario propio. Mes y año usan el mismo desplegable que raza.
 * El value interno sigue siendo YYYY-MM-DD.
 */
export default function DateCombobox({
  id,
  name,
  value = "",
  onChange,
  className,
  fieldClass,
  disabled = false,
  required = false,
  min,
  max,
  disableFuture = false,
  placeholder = "Elegí una fecha",
  "aria-label": ariaLabel,
}) {
  const rootRef = useRef(null);
  const anchorRef = useRef(null);
  const panelRef = useRef(null);
  const iso = parseIso(value)?.iso || "";
  const [open, setOpen] = useState(false);
  const selected = parseIso(iso);
  const today = parseIso(todayIso()) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
    iso: todayIso(),
  };
  const minIso = parseIso(min)?.iso || "";
  const maxIso = parseIso(max)?.iso || (disableFuture ? today.iso : "");
  const [viewYear, setViewYear] = useState(selected?.year || today.year);
  const [viewMonth, setViewMonth] = useState(selected?.month || today.month);
  const inputClassName = className || fieldClass || defaultFieldClass;
  const popoverBox = useAnchoredPopover(open, anchorRef, { maxHeight: 420 });

  const yearOptions = useMemo(() => {
    const maxYear = parseIso(maxIso)?.year || today.year;
    const minYear = parseIso(minIso)?.year || maxYear - 40;
    const years = [];
    for (let year = maxYear; year >= minYear; year -= 1) {
      years.push({ value: String(year), label: String(year) });
    }
    return years;
  }, [maxIso, minIso, today.year]);

  const monthOptions = useMemo(
    () => MESES.map((label, index) => ({ value: String(index + 1), label })),
    [],
  );

  useEffect(() => {
    if (!open) return;
    const next = parseIso(iso) || today;
    setViewYear(next.year);
    setViewMonth(next.month);
  }, [open, iso, today.year, today.month]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      const target = event.target;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      if (target instanceof Element && target.closest("[data-aguara-popover]")) {
        return;
      }
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function isDisabledDay(dayIso) {
    if (minIso && dayIso < minIso) return true;
    if (maxIso && dayIso > maxIso) return true;
    return false;
  }

  function selectDay(day) {
    const next = isoFromParts(viewYear, viewMonth, day);
    if (isDisabledDay(next)) return;
    emitChange(onChange, next, name);
    setOpen(false);
  }

  function clearDate() {
    emitChange(onChange, "", name);
    setOpen(false);
  }

  const firstOffset = mondayIndex(viewYear, viewMonth, 1);
  const totalDays = daysInMonth(viewYear, viewMonth);
  const cells = [];
  for (let i = 0; i < firstOffset; i += 1) cells.push(null);
  for (let day = 1; day <= totalDays; day += 1) cells.push(day);

  const panel =
    open && popoverBox && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={panelRef}
            data-aguara-popover=""
            className="rounded-md border border-stone-200 bg-white p-3 shadow-lg"
            style={{
              ...popoverBox,
              width: Math.max(popoverBox.width || 0, 280),
              maxHeight: undefined,
            }}
          >
            <div className="mb-3 grid grid-cols-2 gap-2">
              <OptionCombobox
                value={String(viewMonth)}
                options={monthOptions}
                placeholder="Buscar mes…"
                fieldClass={defaultFieldClass}
                aria-label="Mes"
                onChange={(e) => setViewMonth(Number(e.target.value) || viewMonth)}
              />
              <OptionCombobox
                value={String(viewYear)}
                options={yearOptions}
                placeholder="Buscar año…"
                fieldClass={defaultFieldClass}
                aria-label="Año"
                onChange={(e) => setViewYear(Number(e.target.value) || viewYear)}
              />
            </div>
            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-stone-500">
              {DIAS_SEMANA.map((dia) => (
                <span key={dia}>{dia}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, index) => {
                if (!day) {
                  return <span key={`empty-${index}`} className="h-9" />;
                }
                const dayIso = isoFromParts(viewYear, viewMonth, day);
                const disabledDay = isDisabledDay(dayIso);
                const isSelected = iso === dayIso;
                const isToday = today.iso === dayIso;
                return (
                  <button
                    key={dayIso}
                    type="button"
                    disabled={disabledDay}
                    onClick={() => selectDay(day)}
                    className={`h-9 rounded-md text-sm ${
                      isSelected
                        ? "bg-aguara-orange font-medium text-white"
                        : isToday
                          ? "bg-orange-50 text-orange-900"
                          : "text-stone-800 hover:bg-orange-50"
                    } disabled:cursor-not-allowed disabled:text-stone-300 disabled:hover:bg-transparent`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <button
                type="button"
                className="text-sm font-medium text-stone-500 hover:text-stone-700"
                onClick={clearDate}
              >
                Borrar
              </button>
              <button
                type="button"
                className="text-sm font-medium text-orange-700 hover:underline"
                onClick={() => setOpen(false)}
              >
                Cerrar
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative w-full">
      <input
        type="text"
        name={name}
        value={iso}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        readOnly
        aria-hidden="true"
        className="pointer-events-none absolute h-px w-px opacity-0"
        onChange={() => {}}
      />
      <button
        ref={anchorRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel || (iso ? formatDisplay(iso) : placeholder)}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        className={`${inputClassName} flex items-center justify-between gap-2 text-left text-base sm:text-sm disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-500`}
      >
        <span className={iso ? "text-aguara-ink" : "text-stone-400"}>
          {iso ? formatDisplay(iso) : placeholder}
        </span>
        <IconCalendar className="h-4 w-4 shrink-0 text-stone-400" aria-hidden />
      </button>
      {panel}
    </div>
  );
}
