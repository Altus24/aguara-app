"use client";

import { useEffect, useState } from "react";

import { usePanelView } from "@/context/PanelViewContext";
import {
  PANEL_VISTA_DESKTOP,
  PANEL_VISTA_MOBILE,
  PANEL_VISTA_TABLET,
} from "@/lib/chapitas/panelViewPrefs";

/** Debajo de xl la agenda de escritorio queda justa (sidebar + 7 columnas). */
const COMPACT_MQ = "(max-width: 1279px)";

/**
 * Agenda compacta (día / semana en lista / mes) para móvil y tablet.
 * Respeta la preferencia de vista del panel.
 */
export function useAgendaCompacta() {
  const { vista } = usePanelView();
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia(COMPACT_MQ);
    const onChange = () => setNarrow(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  if (vista === PANEL_VISTA_MOBILE || vista === PANEL_VISTA_TABLET) return true;
  if (vista === PANEL_VISTA_DESKTOP) return false;
  return narrow;
}
