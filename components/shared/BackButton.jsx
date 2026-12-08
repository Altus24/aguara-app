"use client";

import Link from "next/link";

const baseClass =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-[#f37021]/40 hover:bg-[#fff4eb] hover:text-[#f37021] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f37021] disabled:pointer-events-none disabled:opacity-40";

export function IconArrowLeft({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 6 9 12l6 6" />
    </svg>
  );
}

/**
 * Flecha de volver atrás (icono). Usar con onClick o href.
 */
export default function BackButton({
  onClick,
  href,
  label = "Volver atrás",
  className = "",
  disabled = false,
}) {
  const classes = `${baseClass} ${className}`.trim();

  if (href && !disabled) {
    return (
      <Link href={href} className={classes} aria-label={label} title={label}>
        <IconArrowLeft />
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={classes}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <IconArrowLeft />
    </button>
  );
}
