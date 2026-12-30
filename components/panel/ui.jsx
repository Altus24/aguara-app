"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import BackButton from "@/components/shared/BackButton";
import HelpHint from "@/components/shared/HelpHint";

/** Panel clínica — diseño común — acento Aguará naranja #f37021 */

export const panelPrimaryBtn =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#f37021] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[#d85a12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f37021] disabled:pointer-events-none disabled:opacity-50";

export const panelSecondaryBtn =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400 disabled:pointer-events-none disabled:opacity-50";

export const panelField =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 outline-none transition accent-[#f37021] focus:border-[#f37021] focus:ring-2 focus:ring-[#f37021]/20";

function merge(...parts) {
  return parts.filter(Boolean).join(" ");
}

const KPI_TONE = {
  blue: {
    card: "bg-[#fff4eb] border-orange-100",
    icon: "bg-orange-100 text-[#f37021]",
  },
  green: {
    card: "bg-emerald-50 border-emerald-100",
    icon: "bg-emerald-100 text-emerald-600",
  },
  purple: {
    card: "bg-violet-50 border-violet-100",
    icon: "bg-violet-100 text-violet-600",
  },
  red: {
    card: "bg-red-50 border-red-100",
    icon: "bg-red-100 text-red-600",
  },
  yellow: {
    card: "bg-amber-50 border-amber-100",
    icon: "bg-amber-100 text-amber-600",
  },
};

const BADGE_TONE = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  yellow: "bg-amber-50 text-amber-800 ring-amber-600/20",
  blue: "bg-[#fff4eb] text-[#d85a12] ring-[#f37021]/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  gray: "bg-slate-100 text-slate-600 ring-slate-500/15",
  orange: "bg-orange-50 text-orange-800 ring-orange-600/20",
};

const AVATAR_TONE = {
  blue: "bg-[#fff4eb] text-[#f37021]",
  green: "bg-emerald-50 text-emerald-600",
  purple: "bg-violet-50 text-violet-600",
  red: "bg-red-50 text-red-600",
  yellow: "bg-amber-50 text-amber-700",
  gray: "bg-slate-100 text-slate-600",
  orange: "bg-orange-50 text-orange-700",
};

export function PanelPageHeader({ title, subtitle, action, onBack, actionInline = false }) {
  return (
    <div
      className={
        actionInline
          ? "flex items-start justify-between gap-4"
          : "flex flex-wrap items-start justify-between gap-4"
      }
    >
      <div className={merge("flex min-w-0 items-start gap-3", actionInline && "flex-1")}>
        {onBack ? <BackButton onClick={onBack} className="mt-0.5" /> : null}
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {title}
            </h1>
            {subtitle ? <HelpHint text={subtitle} label={`Ayuda: ${title}`} /> : null}
          </div>
        </div>
      </div>
      {action ? (
        <div className={actionInline ? "shrink-0" : "w-full min-w-0 sm:w-auto"}>{action}</div>
      ) : null}
    </div>
  );
}

export function PanelCard({ children, className = "", title, action }) {
  return (
    <section
      className={merge(
        "rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6",
        className,
      )}
    >
      {title || action ? (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="text-base font-semibold text-slate-900">{title}</h2> : <span />}
          {action ? <div className="shrink-0">{action}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function PanelKpiCard({
  label,
  value,
  hint,
  help,
  tone = "blue",
  icon,
  children,
  onClick,
  centeredUntilXl = false,
}) {
  const styles = KPI_TONE[tone] || KPI_TONE.blue;
  const iconNode = icon ?? children;
  const clickable = typeof onClick === "function";
  const Comp = clickable ? "button" : "div";
  // Achica montos largos para que entren en una tarjeta de media pantalla.
  const valueChars = Math.max(String(value ?? "").length, 6);
  // Mantiene el ícono de ayuda pegado a la última palabra del rótulo.
  const labelCut = typeof label === "string" ? label.lastIndexOf(" ") + 1 : 0;
  const labelHead = labelCut ? label.slice(0, labelCut) : null;
  const labelTail = labelCut ? label.slice(labelCut) : label;

  return (
    <Comp
      type={clickable ? "button" : undefined}
      onClick={clickable ? onClick : undefined}
      className={merge(
        "@container h-full min-w-0 rounded-xl border text-left shadow-sm",
        styles.card,
        clickable
          ? "cursor-pointer transition hover:brightness-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f37021]/40"
          : null,
      )}
    >
      {centeredUntilXl ? (
        <div className="flex h-full flex-col items-center gap-2 p-3 text-center sm:p-5 xl:hidden">
          <div
            className={merge(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-11 sm:w-11",
              styles.icon,
            )}
            aria-hidden={!icon}
          >
            {iconNode}
          </div>
          <p
            className="max-w-full font-semibold tabular-nums leading-none tracking-tight break-words text-slate-900"
            style={{ fontSize: `clamp(0.875rem, ${(140 / valueChars).toFixed(2)}cqi, 1.5rem)` }}
          >
            {value}
          </p>
          <div className="w-full min-w-0">
            <p className="text-[13px] font-medium leading-snug break-words text-slate-700 sm:text-sm">
              {help ? (
                <>
                  {labelHead}
                  <span className="whitespace-nowrap">
                    {labelTail}
                    <HelpHint
                      text={help}
                      label={`Ayuda: ${label}`}
                      className="-my-1 ml-0.5 align-middle"
                    />
                  </span>
                </>
              ) : (
                label
              )}
            </p>
            {hint ? (
              <p className="mt-1 text-xs leading-snug break-words text-slate-500">{hint}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {/* Muy angosta: ícono y número arriba, texto a ancho completo.
          Angosta: ícono + número apilados. Ancha: número a la derecha. */}
      <div
        className={merge(
          "h-full flex-col gap-2 p-3 @min-[12rem]:flex-row @min-[12rem]:items-center @min-[12rem]:gap-2.5 @min-[22rem]:gap-4 @min-[22rem]:p-5",
          centeredUntilXl ? "hidden xl:flex" : "flex",
        )}
      >
        <div className="flex items-center justify-between gap-2 @min-[12rem]:min-w-10 @min-[12rem]:shrink-0 @min-[12rem]:flex-col @min-[12rem]:items-center @min-[12rem]:gap-1 @min-[22rem]:min-w-11">
          {iconNode ? (
            <div
              className={merge(
                "flex h-10 w-10 items-center justify-center rounded-full @min-[22rem]:h-11 @min-[22rem]:w-11",
                styles.icon,
              )}
              aria-hidden={!icon}
            >
              {iconNode}
            </div>
          ) : (
            <div
              className={merge(
                "h-10 w-10 rounded-full @min-[22rem]:h-11 @min-[22rem]:w-11",
                styles.icon,
              )}
              aria-hidden
            />
          )}
          <p className="whitespace-nowrap text-lg font-semibold tabular-nums leading-none tracking-tight text-slate-900 @min-[22rem]:hidden">
            {value}
          </p>
        </div>
        <div className="min-w-0 flex-1 @min-[12rem]:pt-0.5 @min-[22rem]:pt-0">
          <p className="flex items-center gap-1 text-[13px] font-medium leading-snug break-words text-slate-700 @min-[22rem]:text-sm @min-[22rem]:text-slate-800">
            <span className="min-w-0">{label}</span>
            {help ? <HelpHint text={help} label={`Ayuda: ${label}`} /> : null}
          </p>
          {hint ? (
            <p className="mt-1 text-xs leading-snug break-words text-slate-500">{hint}</p>
          ) : null}
        </div>
        <p className="hidden shrink-0 text-2xl font-semibold tabular-nums tracking-tight text-slate-900 @min-[22rem]:block @min-[28rem]:text-3xl">
          {value}
        </p>
      </div>
    </Comp>
  );
}

export function PanelBadge({ children, tone = "gray" }) {
  const styles = BADGE_TONE[tone] || BADGE_TONE.gray;
  return (
    <span
      className={merge(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        styles,
      )}
    >
      {children}
    </span>
  );
}

const PANEL_MODAL_SIZE = {
  md: "max-w-lg",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

export function PanelModal({ open, title, help, onClose, children, footer, size = "md", hideHeader = false }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key !== "Escape") return;
      if (document.getElementById("confirm-host-title")) return;
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      const top = dialogs[dialogs.length - 1];
      if (top && dialogRef.current && top !== dialogRef.current) return;
      onClose?.();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const widthClass = PANEL_MODAL_SIZE[size] || PANEL_MODAL_SIZE.md;
  const bodyMaxH = size === "md" ? "max-h-[min(70vh,32rem)]" : "max-h-[min(85vh,48rem)]";
  const showHeader = !hideHeader && (title || title === "");

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        aria-label="Close dialog"
        onClick={() => onClose?.()}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? "panel-modal-title" : undefined}
        className={merge(
          // flex + max-h: en pantallas bajas (celular apaisado) el cuerpo se achica y scrollea.
          "relative z-10 flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-xl border border-slate-200 bg-white shadow-xl",
          widthClass,
        )}
      >
        {showHeader ? (
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            {title ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <h2 id="panel-modal-title" className="text-lg font-semibold text-slate-900">
                  {title}
                </h2>
                {help ? <HelpHint text={help} /> : null}
              </div>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => onClose?.()}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        ) : null}
        <div className={`${bodyMaxH} overflow-y-auto px-5 py-4 text-sm text-slate-700`}>
          {children}
        </div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function PanelAvatar({ name, tone = "blue", src = null, className = "" }) {
  const initial = (name?.trim()?.charAt(0) || "?").toUpperCase();
  const styles = AVATAR_TONE[tone] || AVATAR_TONE.blue;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name || ""}
        title={name}
        className={merge(
          "h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200",
          className,
        )}
      />
    );
  }
  return (
    <span
      className={merge(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        styles,
        className,
      )}
      title={name}
      aria-hidden={!name}
    >
      {initial}
    </span>
  );
}

export function PanelEmpty({ message }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path
            d="M4 7h16M4 12h10M4 17h6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <p className="max-w-sm text-sm text-slate-500">{message}</p>
    </div>
  );
}

export function PanelSearch({ value, onChange, placeholder = "Search…" }) {
  return (
    <div className="relative">
      <svg
        viewBox="0 0 24 24"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3-3" strokeLinecap="round" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        className={merge(panelField, "pl-9")}
      />
    </div>
  );
}