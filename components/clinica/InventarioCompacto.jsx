"use client";

import {
  IconBox,
  IconCalendar,
  IconCard,
  IconEdit,
  IconTrash,
} from "@/components/panel/icons";
import { PanelBadge } from "@/components/panel/ui";
import BackButton from "@/components/shared/BackButton";
import { money } from "@/lib/chapitas/clinicaOps";

function IconAlerta({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4M12 17h.01" />
    </svg>
  );
}

function IconRelojArena({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 3h12M6 21h12" />
      <path d="M7.5 3v3.5c0 2 2 3.5 4.5 5.5 2.5-2 4.5-3.5 4.5-5.5V3" />
      <path d="M7.5 21v-3.5c0-2 2-3.5 4.5-5.5 2.5 2 4.5 3.5 4.5 5.5V21" />
    </svg>
  );
}

const RESUMEN_TONE = {
  orange: {
    card: "border-orange-200 bg-[#fff4eb]",
    icon: "bg-orange-100 text-[#f37021]",
  },
  red: {
    card: "border-red-200 bg-red-50",
    icon: "bg-red-100 text-red-600",
    active: "ring-2 ring-red-500",
  },
  yellow: {
    card: "border-amber-200 bg-amber-50",
    icon: "bg-amber-100 text-amber-600",
    active: "ring-2 ring-amber-500",
  },
};

function ResumenCard({ label, value, tone, icon, active, onClick }) {
  const styles = RESUMEN_TONE[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${label}: ${value}`}
      className={`flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl border px-1.5 py-3 text-center shadow-sm transition hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f37021]/50 @2xl:py-4 ${styles.card} ${
        active ? styles.active : ""
      }`}
    >
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-full ${styles.icon}`}
        aria-hidden
      >
        {icon}
      </span>
      <span className="text-lg font-semibold leading-none tabular-nums text-slate-900 @2xl:text-2xl">
        {value}
      </span>
      <span className="max-w-full text-[11px] font-medium leading-tight text-slate-700 @sm:text-xs @2xl:text-sm">
        {label}
      </span>
    </button>
  );
}

export function InventarioResumenCompacto({ total, bajo, vencimientos, tab, onTab }) {
  return (
    <div className="grid grid-cols-3 gap-2 @md:gap-3 @2xl:gap-4">
      <ResumenCard
        label="Total ítems"
        value={total}
        tone="orange"
        icon={<IconBox className="h-[18px] w-[18px]" />}
        onClick={() => onTab("todos")}
      />
      <ResumenCard
        label="Bajo stock"
        value={bajo}
        tone="red"
        icon={<IconAlerta className="h-[18px] w-[18px]" />}
        active={tab === "bajo"}
        onClick={() => onTab("bajo")}
      />
      <ResumenCard
        label="Próximos venc."
        value={vencimientos}
        tone="yellow"
        icon={<IconRelojArena className="h-[18px] w-[18px]" />}
        active={tab === "vencimiento"}
        onClick={() => onTab("vencimiento")}
      />
    </div>
  );
}

export function InventarioTabsCompactas({ tabs, tab, onTab }) {
  return (
    <div className="flex overflow-x-auto border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => {
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            aria-pressed={active}
            onClick={() => onTab(t.id)}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-b-2 px-1.5 py-2 text-[13px] font-medium transition @sm:gap-1.5 @sm:px-3 @sm:text-sm ${
              active
                ? "border-[#f37021] text-[#f37021]"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums ${
                active ? "bg-[#fff4eb] text-[#d85a12]" : "bg-slate-100 text-slate-600"
              }`}
            >
              {t.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function InventarioFiltroHeader({ tab, count, onBack }) {
  const esBajo = tab === "bajo";
  return (
    <div className="flex items-center gap-3">
      <BackButton onClick={onBack} label="Volver a todos los productos" className="!h-9 !w-9" />
      <h2 className="min-w-0 text-base font-semibold text-slate-900">
        {esBajo ? "Bajo stock" : "Próximos vencimientos"}
      </h2>
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
          esBajo ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
        }`}
      >
        {count}
      </span>
    </div>
  );
}

const ESTADO_DOT = {
  red: "bg-red-500",
  yellow: "bg-amber-500",
  green: "bg-emerald-500",
};

const VENC_TONE = {
  red: "bg-red-50 text-red-700",
  yellow: "bg-amber-100 text-amber-800",
  green: "bg-emerald-50 text-emerald-700",
};

const actionBtn =
  "flex h-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-[#fff4eb] hover:text-[#f37021]";

function fechaCorta(fecha) {
  return String(fecha || "—").replace(/^(\d{2}\/\d{2}\/)\d{2}(\d{2})$/, "$1$2");
}

export function ProductoCardCompacta({
  producto: p,
  categoria,
  proveedor,
  estado,
  fecha,
  venc,
  onEditar,
  onEliminar,
}) {
  const unidad = p.unidad || "u";
  const nombre = p.nombre || "producto";

  return (
    <li className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white px-3.5 pt-3.5 pb-1.5 shadow-sm @2xl:px-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold leading-snug break-words text-slate-900">
            {p.nombre}
          </p>
          <p className="mt-0.5 text-xs break-words text-slate-600">
            {categoria?.nombre || "Sin categoría"} · {proveedor?.nombre || "Sin asignar"}
          </p>
        </div>
        <span className="shrink-0 whitespace-nowrap">
          <PanelBadge tone={estado.tone}>
            <span
              className={`mr-1.5 h-1.5 w-1.5 rounded-full ${ESTADO_DOT[estado.tone] || "bg-slate-400"}`}
              aria-hidden
            />
            {estado.label}
          </PanelBadge>
        </span>
      </div>

      <dl className="mt-3 grid flex-1 grid-cols-[minmax(0,0.8fr)_minmax(0,1.15fr)_minmax(0,1.05fr)] gap-2 text-xs">
        <div className="min-w-0">
          <dt className="text-slate-500">Stock:</dt>
          <dd
            className={`mt-1 font-semibold tabular-nums break-words ${
              estado.tone === "red" ? "text-red-600" : "text-slate-900"
            }`}
          >
            {Number(p.stock) || 0} {unidad}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-slate-500">Vencimiento</dt>
          <dd className="mt-1 flex items-center gap-1 font-medium tabular-nums text-slate-900">
            <IconCalendar className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="min-w-0 truncate">{fechaCorta(fecha)}</span>
          </dd>
          <dd className="mt-1">
            {venc ? (
              <span
                className={`inline-block max-w-full rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-tight ${
                  VENC_TONE[venc.tone] || VENC_TONE.green
                }`}
              >
                {venc.label}
              </span>
            ) : (
              <span className="text-slate-400">Sin fecha</span>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-slate-500">Venta</dt>
          <dd className="mt-1 flex items-start gap-1 font-semibold tabular-nums text-slate-900">
            <IconCard className="mt-px h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="min-w-0 break-words">{p.precio != null ? money(p.precio) : "—"}</span>
          </dd>
          {p.ganancia_porcentaje != null ? (
            <dd className="mt-0.5 tabular-nums text-emerald-700">
              (+{Number(p.ganancia_porcentaje)}%)
            </dd>
          ) : null}
        </div>
      </dl>

      <div className="mt-3 grid grid-cols-2 gap-1 border-t border-slate-100 pt-1.5">
        <button
          type="button"
          className={actionBtn}
          title="Editar"
          aria-label={`Editar ${nombre}`}
          onClick={onEditar}
        >
          <IconEdit className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          className={`${actionBtn} hover:!bg-red-50 hover:!text-red-600`}
          title="Eliminar"
          aria-label={`Eliminar ${nombre}`}
          onClick={onEliminar}
        >
          <IconTrash className="h-4 w-4 shrink-0" />
        </button>
      </div>
    </li>
  );
}
