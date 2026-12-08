/** Iconos minimalistas para la ficha de mascota. */

function Svg({ children, className = "h-3.5 w-3.5" }) {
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

export function IconEspecie({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="13.5" r="5.5" />
      <circle cx="7" cy="7" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="5.5" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="17" cy="7" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="9" cy="9.5" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9.5" r="1.3" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconRaza({ className }) {
  return (
    <Svg className={className}>
      <path d="M4 18c2-4 4.5-6 8-6s6 2 8 6" />
      <circle cx="12" cy="8" r="3" />
    </Svg>
  );
}

export function IconSexo({ className }) {
  return (
    <Svg className={className}>
      <circle cx="10" cy="10" r="4.5" />
      <path d="M13.5 6.5 18 2M14.5 2h3.5V5.5" />
    </Svg>
  );
}

export function IconCastrado({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 3 4.5 6.5v4.2c0 4.1 2.9 7.6 7.5 8.8 4.6-1.2 7.5-4.7 7.5-8.8V6.5L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  );
}

export function IconNacimiento({ className }) {
  return (
    <Svg className={className}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </Svg>
  );
}

export function IconColor({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconChip({ className }) {
  return (
    <Svg className={className}>
      <rect x="7" y="8" width="10" height="8" rx="1.5" />
      <path d="M4 10v4M20 10v4M2 12h2M20 12h2" />
    </Svg>
  );
}

export function IconSistema({ className }) {
  return (
    <Svg className={className}>
      <rect x="4" y="3.5" width="16" height="17" rx="2" />
      <path d="M8 8h8M8 12h5M8 16h8" />
    </Svg>
  );
}

export function IconId({ className }) {
  return (
    <Svg className={className}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="12" r="2" />
      <path d="M13 10.5h4.5M13 13.5h3" />
    </Svg>
  );
}

export function IconQr({ className }) {
  return (
    <Svg className={className}>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <path d="M13 13h3v3h-3zM18 13h2M13 18h2M18 16v3h2" />
    </Svg>
  );
}

export function IconWhatsApp({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12.04 2C6.58 2 2.15 6.4 2.15 11.82c0 1.96.52 3.8 1.44 5.4L2 22l4.96-1.52a9.9 9.9 0 0 0 5.08 1.36h.01c5.46 0 9.89-4.4 9.89-9.82S17.5 2 12.04 2Zm0 17.9h-.01a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-2.94.9.9-2.86-.2-.3a8.05 8.05 0 0 1-1.24-4.3c0-4.45 3.65-8.07 8.14-8.07 2.17 0 4.22.84 5.76 2.37a8.02 8.02 0 0 1 2.38 5.72c0 4.46-3.65 8.08-8.14 8.08Zm4.46-6.04c-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.24-.63.79-.78.95-.14.16-.29.18-.53.06-.24-.12-1.02-.37-1.94-1.2-.72-.63-1.2-1.42-1.34-1.66-.14-.24-.02-.37.11-.49.11-.11.24-.29.36-.43.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.16 0-.43.06-.65.3-.22.24-.86.84-.86 2.04s.88 2.37 1 2.53c.12.16 1.73 2.64 4.2 3.7.59.25 1.05.4 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.44-.59 1.64-1.15.2-.57.2-1.05.14-1.15-.06-.1-.22-.16-.46-.28Z" />
    </svg>
  );
}

export function IconTutor({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5.5 19c1.2-3.2 3.5-4.8 6.5-4.8s5.3 1.6 6.5 4.8" />
    </Svg>
  );
}

export function IconClinica({ className }) {
  return (
    <Svg className={className}>
      <path d="M4 20V5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5V20" />
      <path d="M10 20v-5h4v5M9 8h2v2H9V8Zm4 0h2v2h-2V8Zm-4 4h2v2H9v-2Zm4 0h2v2h-2v-2Z" />
    </Svg>
  );
}

export function IconEdad({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5v5l3 1.8" />
    </Svg>
  );
}

export function IconPeso({ className }) {
  return (
    <Svg className={className}>
      <path d="M8 7.5h8l1.5 3.5H6.5L8 7.5Z" />
      <rect x="5" y="11" width="14" height="8" rx="1.5" />
      <path d="M12 7.5V5.5" />
    </Svg>
  );
}

export function IconTemperamento({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 20s-7-4.2-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.8-7 10-7 10Z" />
    </Svg>
  );
}

export function IconEnfermedad({ className }) {
  return (
    <Svg className={className}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v8M8 12h8" />
    </Svg>
  );
}

export function IconAlergias({ className }) {
  return (
    <Svg className={className}>
      <path d="M12 3 4 19h16L12 3Z" />
      <path d="M12 10v4M12 16.5h.01" />
    </Svg>
  );
}

export function IconMedicacion({ className }) {
  return (
    <Svg className={className}>
      <path d="M9 8.5a4 4 0 0 1 5.7 0l4.8 4.8a4 4 0 0 1-5.7 5.7L9 14.2a4 4 0 0 1 0-5.7Z" />
      <path d="m10.5 14 3.5-3.5" />
    </Svg>
  );
}

export function IconNotas({ className }) {
  return (
    <Svg className={className}>
      <path d="M7 4h8l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
      <path d="M15 4v4h4M9 12h6M9 16h4" />
    </Svg>
  );
}

export function IconPencil({ className = "h-3.5 w-3.5" }) {
  return (
    <Svg className={className}>
      <path d="M13.5 5.5 18 10l-9.5 9.5H4v-4.5L13.5 5.5Z" />
      <path d="m11.5 7.5 4 4" />
    </Svg>
  );
}
