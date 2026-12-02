"use client";

import { useEffect, useState } from "react";

import {
  PANEL_VISTA_AUTO,
  PANEL_VISTA_DESKTOP,
  PANEL_VISTA_MOBILE,
  PANEL_VISTA_TABLET,
  normalizePanelVista,
} from "@/lib/chapitas/panelViewPrefs";

const DESKTOP_MQ = "(min-width: 1024px)";

/**
 * Decide si el panel debe usar shell móvil (drawer) o escritorio (header + pills).
 * - móvil → siempre shell móvil
 * - escritorio/tablet → siempre shell escritorio
 * - automática → según ancho real de pantalla
 */
export function usePanelShellMode(vista) {
  const mode = normalizePanelVista(vista);
  const [isWide, setIsWide] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia(DESKTOP_MQ).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia(DESKTOP_MQ);
    const onChange = () => setIsWide(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  if (mode === PANEL_VISTA_MOBILE) {
    return { mode, useMobileShell: true, useDesktopShell: false };
  }
  if (mode === PANEL_VISTA_DESKTOP || mode === PANEL_VISTA_TABLET) {
    return { mode, useMobileShell: false, useDesktopShell: true };
  }
  // auto
  return {
    mode: PANEL_VISTA_AUTO,
    useMobileShell: !isWide,
    useDesktopShell: isWide,
  };
}
