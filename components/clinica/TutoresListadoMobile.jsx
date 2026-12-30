"use client";

import {
  IconEdit,
  IconEye,
  IconIdCard,
  IconMail,
  IconPaw,
  IconPhone,
  IconTrash,
} from "@/components/panel/icons";
import { PanelBadge } from "@/components/panel/ui";

const AVATAR_TONES = [
  "bg-amber-100 text-amber-700",
  "bg-orange-100 text-orange-700",
  "bg-teal-100 text-teal-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
  "bg-rose-100 text-rose-700",
];

const datoIcon = "h-3.5 w-3.5 shrink-0 text-slate-400";

const cardActionBtn =
  "flex h-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

function iniciales(nombre) {
  const partes = String(nombre || "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "?";
  const primera = partes[0].charAt(0);
  const segunda = partes.length > 1 ? partes[1].charAt(0) : partes[0].charAt(1);
  return `${primera}${segunda}`.toUpperCase();
}

function tonoAvatar(id) {
  let hash = 0;
  for (const ch of String(id || "")) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function textoMascotas(mascotas) {
  const n = mascotas.length;
  if (n !== 1) return `${n} mascotas`;
  return mascotas[0] ? `1 mascota (${mascotas[0]})` : "1 mascota";
}

function Dato({ icon, children, title, onClick }) {
  return (
    <div className="flex max-w-full flex-[1_1_calc(50%-0.375rem)] items-center gap-1.5" title={title}>
      {icon}
      {onClick ? (
        <button
          type="button"
          className="truncate text-left hover:text-[#f37021] hover:underline"
          onClick={onClick}
        >
          {children}
        </button>
      ) : (
        <span className="truncate">{children}</span>
      )}
    </div>
  );
}

export function TutorCardMobile({
  cliente: c,
  mascotas = [],
  readOnly,
  onVer,
  onEditar,
  onMascotas,
  onEliminar,
}) {
  const nombre = c.nombre_completo || "cliente";
  const vinculado = Boolean(c.tutor_id);
  const datos = [
    c.dni ? { key: "dni", icon: <IconIdCard className={datoIcon} />, texto: `DNI ${c.dni}` } : null,
    c.telefono
      ? { key: "telefono", icon: <IconPhone className={datoIcon} />, texto: c.telefono }
      : null,
    c.email ? { key: "email", icon: <IconMail className={datoIcon} />, texto: c.email } : null,
  ].filter(Boolean);
  const resumenMascotas = textoMascotas(mascotas);

  return (
    <li className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white px-4 pt-4 pb-1.5 shadow-sm">
      <div className="flex items-center gap-3">
        <span
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${tonoAvatar(c.id)}`}
          aria-hidden
        >
          {iniciales(c.nombre_completo)}
        </span>
        <p className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">
          {c.nombre_completo || "—"}
        </p>
        <span className="shrink-0">
          <PanelBadge tone={vinculado ? "green" : "gray"}>
            <span
              className={`mr-1.5 h-1.5 w-1.5 rounded-full ${vinculado ? "bg-emerald-500" : "bg-slate-400"}`}
              aria-hidden
            />
            {vinculado ? "Vinculado" : "Local"}
          </PanelBadge>
        </span>
      </div>

      <div className="mt-3 flex flex-1 flex-wrap content-start gap-x-3 gap-y-1.5 text-[13px] text-slate-600">
        {datos.map((d) => (
          <Dato key={d.key} icon={d.icon} title={d.texto}>
            {d.texto}
          </Dato>
        ))}
        <Dato
          icon={<IconPaw className={datoIcon} />}
          title={resumenMascotas}
          onClick={mascotas.length > 0 ? onMascotas : undefined}
        >
          {resumenMascotas}
        </Dato>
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
          disabled={readOnly}
          onClick={onEditar}
        >
          <IconEdit className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          className={cardActionBtn}
          title="Ver mascotas"
          aria-label={`Ver mascotas de ${nombre}`}
          disabled={mascotas.length === 0}
          onClick={onMascotas}
        >
          <IconPaw className="h-4 w-4 shrink-0" />
        </button>
        <button
          type="button"
          className={cardActionBtn}
          title="Eliminar tutor"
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
