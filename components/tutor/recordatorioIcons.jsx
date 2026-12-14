/** Iconos minimalistas para tipos de recordatorio del tutor. */

function Svg({ children, className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

/** Vacuna */
export function IconVacuna({ className }) {
  return (
    <Svg className={className}>
      <path d="M14 3l7 7" />
      <path d="M16.5 5.5 14.5 7.5M19.5 8.5 17.5 10.5" />
      <path d="M13 8.5 4.5 17a2.1 2.1 0 0 0 3 3L16 11.5" />
      <path d="M5 19 3 21M11 10l2 2" />
    </Svg>
  );
}

/** Control / chequeo */
export function IconControl({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4.2l2.5 1.5" />
    </Svg>
  );
}

/** Desparasitación */
export function IconDesparasitacion({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 20s-7-4.2-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.8-7 10-7 10Z" />
      <path d="M9.5 11.5h5M12 9v5" />
    </Svg>
  );
}

/** Medicación */
export function IconMedicacionRec({ className }) {
  return (
    <Svg className={className}>
      <path d="M9 8.5a4 4 0 0 1 5.7 0l4.8 4.8a4 4 0 0 1-5.7 5.7L9 14.2a4 4 0 0 1 0-5.7Z" />
      <path d="m10.5 14 3.5-3.5" />
    </Svg>
  );
}

/** Turno / cita */
export function IconTurno({ className }) {
  return (
    <Svg className={className}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="M8 14h3M13 14h3M8 17h8" />
    </Svg>
  );
}

/** Otro / genérico */
export function IconRecordatorio({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 3a6 6 0 0 1 6 6c0 2.4-1.2 4.1-2.5 5.3-.7.6-1.2 1.4-1.3 2.2H9.8c-.1-.8-.6-1.6-1.3-2.2C7.2 13.1 6 11.4 6 9a6 6 0 0 1 6-6Z" />
      <path d="M10 20h4" />
    </Svg>
  );
}
