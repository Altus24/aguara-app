"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { formatDate } from "@/components/clinica/ui";
import {
  IconChevronRight,
  IconEdit,
  IconEye,
  IconPaw,
  IconSearch,
  IconTrash,
  IconUser,
  IconX,
} from "@/components/panel/icons";
import { PanelAvatar, PanelBadge, panelField } from "@/components/panel/ui";
import { useAnchoredPopover } from "@/components/ui/useAnchoredPopover";

export const ESTADOS_MASCOTA = [
  { value: "todas", label: "Todos los estados", dot: "bg-slate-400" },
  { value: "activas", label: "Activas", dot: "bg-emerald-500" },
  { value: "fallecidas", label: "Fallecidas", dot: "bg-amber-500" },
];

export const ORDENES_MASCOTA = [
  { value: "recientes", label: "Más recientes" },
  { value: "antiguas", label: "Más antiguas" },
  { value: "nombre_asc", label: "Nombre (A-Z)" },
  { value: "nombre_desc", label: "Nombre (Z-A)" },
  { value: "nro_asc", label: "N° sistema (menor a mayor)" },
  { value: "nro_desc", label: "N° sistema (mayor a menor)" },
  { value: "edad_mayor", label: "Edad (mayor a menor)" },
  { value: "edad_menor", label: "Edad (menor a mayor)" },
];

export function EstadoMascotaBadge({ paciente }) {
  const [tone, dot, label] = paciente.fallecido
    ? ["yellow", "bg-amber-500", "Fallecido/a"]
    : paciente.sin_permiso
      ? ["gray", "bg-slate-400", "Sin permiso"]
      : ["green", "bg-emerald-500", "Activa"];
  return (
    <PanelBadge tone={tone}>
      <span className={`mr-1.5 h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {label}
    </PanelBadge>
  );
}

export function BuscadorMascotasMobile({
  value,
  onChange,
  placeholder,
  label = "Buscar mascotas",
}) {
  const inputRef = useRef(null);
  return (
    <div className="relative">
      <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className={`${panelField} h-11 pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden`}
      />
      {value ? (
        <button
          type="button"
          aria-label="Limpiar búsqueda"
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <IconX />
        </button>
      ) : null}
    </div>
  );
}

function FiltroChip({ label, value, options, onChange, icon, placeholder }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const box = useAnchoredPopover(open, buttonRef, { maxHeight: 320 });
  const selected = options.find((o) => String(o.value) === String(value));

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      if (buttonRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) {
        return;
      }
      setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  let menuStyle = null;
  if (open && box) {
    const width = Math.min(240, window.innerWidth - 16);
    menuStyle = {
      ...box,
      width,
      left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)),
    };
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}: ${selected?.label || ""}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm"
      >
        {icon}
        {placeholder || selected?.label}
        <IconChevronRight className="h-3 w-3 rotate-90 text-slate-400" />
      </button>
      {menuStyle
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="listbox"
              aria-label={label}
              style={menuStyle}
              className="overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
            >
              {options.map((option) => {
                const isSelected = String(option.value) === String(value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(option.value);
                      setOpen(false);
                      buttonRef.current?.focus();
                    }}
                    className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm ${
                      isSelected ? "bg-[#fff4eb] font-medium text-[#d85a12]" : "text-slate-700"
                    }`}
                  >
                    {option.dot ? (
                      <span className={`h-2 w-2 rounded-full ${option.dot}`} aria-hidden />
                    ) : null}
                    {option.label}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function FiltrosMascotasMobile({
  especies,
  especie,
  onEspecie,
  estado,
  onEstado,
}) {
  const estadoActual = ESTADOS_MASCOTA.find((e) => e.value === estado) || ESTADOS_MASCOTA[0];
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden">
      <FiltroChip
        label="Especie"
        value={especie}
        onChange={onEspecie}
        placeholder={especie === "todas" ? "Especie" : null}
        icon={<IconPaw className="h-3.5 w-3.5 text-slate-500" />}
        options={[
          { value: "todas", label: "Todas las especies" },
          ...especies.map((e) => ({ value: e, label: e })),
        ]}
      />
      <FiltroChip
        label="Estado"
        value={estado}
        onChange={onEstado}
        icon={<span className={`h-2 w-2 rounded-full ${estadoActual.dot}`} aria-hidden />}
        placeholder={estado === "todas" ? "Estado" : null}
        options={ESTADOS_MASCOTA}
      />
    </div>
  );
}

const cardActionBtn =
  "flex h-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

export function MascotaCardMobile({
  paciente: p,
  edad,
  clienteId,
  readOnly,
  onVer,
  onEditar,
  onTutor,
  onEliminar,
}) {
  const nombre = p.nombre || "mascota";
  const tutorNombre = p.clinica_clientes?.nombre_completo || "";
  const tel = p.clinica_clientes?.telefono || "";
  const especieRaza = [p.especie?.trim(), p.raza?.trim()].filter(Boolean).join(" • ") || "—";
  const edadTexto = p.fecha_nacimiento
    ? `Edad: ${edad} • Nac: ${formatDate(p.fecha_nacimiento)}`
    : `Edad: ${edad}`;
  const activa = !p.fallecido && !p.sin_permiso;

  return (
    <li className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white px-4 pt-4 pb-1.5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="relative shrink-0">
          <PanelAvatar name={p.nombre} tone="blue" src={p.foto_url || null} className="!h-11 !w-11" />
          {p.foto_url ? (
            <span
              className="absolute -bottom-0.5 -right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white text-slate-600 ring-1 ring-slate-200"
              aria-hidden
            >
              <IconPaw className="h-2.5 w-2.5" />
            </span>
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="truncate text-base font-semibold text-slate-900">{p.nombre || "—"}</p>
            {activa ? (
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                role="img"
                aria-label="Activa"
                title="Activa"
              />
            ) : null}
          </div>
          {p.nro_sistema || !activa ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              {p.nro_sistema ? (
                <p className="truncate text-xs text-slate-500">{p.nro_sistema}</p>
              ) : null}
              {!activa ? <EstadoMascotaBadge paciente={p} /> : null}
            </div>
          ) : null}
        </div>
        <div className="min-w-0 max-w-[45%] text-right">
          <div className="flex min-w-0 items-center justify-end gap-1.5 text-sm text-slate-600">
            <IconUser className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {clienteId && tutorNombre ? (
              <button
                type="button"
                className="truncate hover:text-[#f37021] hover:underline"
                title={tutorNombre}
                onClick={onTutor}
              >
                {tutorNombre}
              </button>
            ) : (
              <span className="truncate" title={tutorNombre || undefined}>
                {tutorNombre || "—"}
              </span>
            )}
          </div>
          {tel ? <p className="truncate text-xs tabular-nums text-slate-500">{tel}</p> : null}
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-1 text-sm text-slate-600">
        <p className="truncate">{especieRaza}</p>
        <p className="truncate tabular-nums">{edadTexto}</p>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1 border-t border-slate-100 pt-1.5">
        <button
          type="button"
          className={cardActionBtn}
          title="Ver ficha"
          aria-label={`Ver ${nombre}`}
          onClick={onVer}
        >
          <IconEye className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          className={cardActionBtn}
          title="Editar ficha"
          aria-label={`Editar ${nombre}`}
          onClick={onEditar}
        >
          <IconEdit className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          className={cardActionBtn}
          title="Ver perfil del tutor"
          aria-label={`Ver tutor de ${nombre}`}
          disabled={!clienteId}
          onClick={onTutor}
        >
          <IconUser className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          className={cardActionBtn}
          title="Eliminar mascota"
          aria-label={`Eliminar ${nombre}`}
          disabled={readOnly}
          onClick={onEliminar}
        >
          <IconTrash className="h-4 w-4 shrink-0" />
        </button>
      </div>
    </li>
  );
}
