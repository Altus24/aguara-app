"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function IconInfo({ className = "h-[18px] w-[18px]" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="9.15" fill="none" stroke="currentColor" strokeWidth="1.85" />
      <circle cx="12" cy="7.55" r="1.2" fill="currentColor" />
      <rect x="10.85" y="10.15" width="2.3" height="7.15" rx="1.15" fill="currentColor" />
    </svg>
  );
}

function canHover() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
}

function placePopover(anchor) {
  const rect = anchor.getBoundingClientRect();
  const viewportW = window.visualViewport?.width ?? window.innerWidth;
  const viewportH = window.visualViewport?.height ?? window.innerHeight;
  const offsetTop = window.visualViewport?.offsetTop ?? 0;
  const offsetLeft = window.visualViewport?.offsetLeft ?? 0;
  const width = Math.min(288, viewportW - 16);
  let left = rect.left + rect.width / 2 - width / 2;
  if (left + width > offsetLeft + viewportW - 8) left = offsetLeft + viewportW - 8 - width;
  if (left < offsetLeft + 8) left = offsetLeft + 8;

  const gap = 8;
  const spaceBelow = offsetTop + viewportH - rect.bottom - gap - 8;
  const spaceAbove = rect.top - offsetTop - gap - 8;
  const openUp = spaceBelow < 96 && spaceAbove > spaceBelow;

  return {
    position: "fixed",
    left,
    width,
    zIndex: 120,
    ...(openUp
      ? { bottom: window.innerHeight - rect.top + gap }
      : { top: rect.bottom + gap }),
  };
}

/** Icono de ayuda junto al título: hover en desktop, toque en mobile y tablet. */
/**
 * @param {{ text?: import("react").ReactNode, children?: import("react").ReactNode, label?: string, className?: string }} props
 */
export default function HelpHint({ text, children, label = "Ayuda", className = "" }) {
  const content = children ?? text;
  const tooltipId = useId();
  const btnRef = useRef(null);
  const popRef = useRef(null);
  const closeTimer = useRef(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const pinned = useRef(false);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) {
      setBox(null);
      return undefined;
    }

    function update() {
      if (!btnRef.current) return;
      setBox(placePopover(btnRef.current));
    }

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    function onKey(e) {
      if (e.key === "Escape") {
        pinned.current = false;
        setOpen(false);
      }
    }

    function onPointerDown(e) {
      const t = e.target;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      pinned.current = false;
      setOpen(false);
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (content == null || content === false || content === "") return null;

  function clearClose() {
    clearTimeout(closeTimer.current);
  }

  function scheduleClose() {
    if (pinned.current) return;
    clearClose();
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  }

  function openNow() {
    clearClose();
    setOpen(true);
  }

  return (
    <>
      <span
        ref={btnRef}
        role="button"
        tabIndex={0}
        className={`inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-800 transition hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f37021] ${className}`.trim()}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? tooltipId : undefined}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => {
          if (canHover()) openNow();
        }}
        onMouseLeave={() => {
          if (canHover()) scheduleClose();
        }}
        onFocus={() => openNow()}
        onBlur={(e) => {
          if (popRef.current?.contains(e.relatedTarget)) return;
          pinned.current = false;
          scheduleClose();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => {
            const next = !prev;
            pinned.current = next;
            return next;
          });
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (canHover()) {
            openNow();
            return;
          }
          setOpen((prev) => {
            const next = !prev;
            pinned.current = next;
            return next;
          });
        }}
      >
        <IconInfo />
      </span>
      {open && box && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popRef}
              id={tooltipId}
              role="tooltip"
              style={box}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm leading-snug text-slate-700 shadow-lg"
              onMouseEnter={() => {
                if (canHover()) openNow();
              }}
              onMouseLeave={() => {
                if (canHover()) scheduleClose();
              }}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * @param {{ as?: import("react").ElementType, title?: import("react").ReactNode, help?: import("react").ReactNode, className?: string, titleClassName?: string, children?: import("react").ReactNode }} props
 */
export function TitleWithHelp({
  as: Tag = "h3",
  title,
  help,
  className = "",
  titleClassName = "",
  children,
}) {
  return (
    <div className={`flex min-w-0 items-center gap-1.5 ${className}`.trim()}>
      {title != null ? <Tag className={titleClassName}>{title}</Tag> : children}
      {help ? <HelpHint text={help} /> : null}
      {title != null ? children : null}
    </div>
  );
}
