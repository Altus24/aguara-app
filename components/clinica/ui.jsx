import HelpHint from "@/components/shared/HelpHint";

export {
  formatDate,
  formatDateTime,
  formatTime,
} from "@/lib/dateFormat";

export const fieldClass =
  "w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-aguara-ink outline-none accent-[#f37021] focus:border-aguara-orange focus:ring-4 focus:ring-aguara-orange/15";

/** Borde/rojo suave para campos requeridos vacíos (se quita al completar). */
export const incompleteFieldAccentClass =
  "border-red-300/80 bg-red-50/50 focus:border-red-400 focus:ring-red-200/40";

export const incompleteGroupBoxClass =
  "rounded-xl border border-red-300/80 bg-red-50/40";

export function isBlankValue(value) {
  if (value == null) return true;
  if (typeof value === "string") return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function withIncompleteFieldClass(baseClass, incomplete) {
  if (!incomplete) return baseClass;
  return `${baseClass} ${incompleteFieldAccentClass}`;
}

export function IncompleteDot({ show = false, className = "" }) {
  if (!show) return null;
  return (
    <span
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-red-500 ${className}`.trim()}
      title="Dato pendiente"
      aria-hidden
    />
  );
}

export const cardClass = "rounded-2xl border border-stone-200 bg-white p-5 sm:p-6";

export const primaryBtnClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-aguara-orange px-4 text-sm font-medium text-white hover:bg-aguara-orange-deep disabled:opacity-60";

export const secondaryBtnClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:border-stone-400 disabled:opacity-60";

export function Field({ label, id, children, className = "", incomplete = false, help }) {
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
      >
        <IncompleteDot show={incomplete} />
        {label}
        {help ? <HelpHint text={help} /> : null}
      </label>
      {children}
    </div>
  );
}

export const ESTADO_COLORS = {
  pendiente: "bg-yellow-100 text-yellow-900",
  confirmada: "bg-orange-100 text-orange-900",
  en_espera: "bg-amber-100 text-amber-900",
  en_atencion: "bg-violet-100 text-violet-900",
  finalizada: "bg-stone-100 text-stone-700",
  no_asistio: "bg-stone-200 text-stone-700",
  cancelada: "bg-red-100 text-red-800",
  lista_espera: "bg-amber-50 text-amber-900",
};

export function ClinicaLogoMark({ logoUrl, nombre, size = 40, className = "" }) {
  if (!logoUrl) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logoUrl}
      alt={nombre ? `Logo de ${nombre}` : "Logo de la clínica"}
      width={size}
      height={size}
      className={`shrink-0 rounded-lg border border-stone-200 bg-white object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function EstadoBadge({ estado, label }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ESTADO_COLORS[estado] || "bg-stone-100 text-stone-700"}`}
    >
      {label || estado}
    </span>
  );
}
