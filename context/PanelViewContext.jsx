"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  PANEL_VISTA_AUTO,
  getPanelVista,
  normalizePanelVista,
  setPanelVista as persistPanelVista,
} from "@/lib/chapitas/panelViewPrefs";

const PanelViewContext = createContext({
  audience: null,
  audienceId: null,
  vista: PANEL_VISTA_AUTO,
  setVista: () => {},
  bindAudience: () => {},
});

function applyDocumentVista(vista) {
  if (typeof document === "undefined") return;
  const mode = normalizePanelVista(vista);
  if (mode === PANEL_VISTA_AUTO) {
    document.documentElement.removeAttribute("data-panel-vista");
  } else {
    document.documentElement.setAttribute("data-panel-vista", mode);
  }
}

export function PanelViewProvider({ children }) {
  const [audience, setAudience] = useState(null);
  const [audienceId, setAudienceId] = useState(null);
  const [vista, setVistaState] = useState(PANEL_VISTA_AUTO);

  const bindAudience = useCallback((nextAudience, nextId) => {
    const safeAudience = nextAudience === "tutor" ? "tutor" : nextAudience === "clinica" ? "clinica" : null;
    setAudience(safeAudience);
    setAudienceId(nextId || null);
    if (!safeAudience) {
      setVistaState(PANEL_VISTA_AUTO);
      applyDocumentVista(PANEL_VISTA_AUTO);
      return;
    }
    const stored = getPanelVista(safeAudience, nextId);
    setVistaState(stored);
    applyDocumentVista(stored);
  }, []);

  const setVista = useCallback(
    (next, opts = {}) => {
      const targetAudience =
        opts.audience === "tutor" || opts.audience === "clinica" ? opts.audience : audience;
      const targetId =
        opts.audienceId !== undefined && opts.audienceId !== null ? opts.audienceId : audienceId;
      if (!targetAudience) {
        throw new Error("No hay sesión de clínica o tutor para guardar la vista.");
      }
      if (targetAudience !== audience || targetId !== audienceId) {
        setAudience(targetAudience);
        setAudienceId(targetId || null);
      }
      const saved = persistPanelVista(targetAudience, targetId, next);
      setVistaState(saved);
      applyDocumentVista(saved);
      return saved;
    },
    [audience, audienceId],
  );

  useEffect(() => {
    applyDocumentVista(vista);
    return () => {
      if (typeof document !== "undefined") {
        document.documentElement.removeAttribute("data-panel-vista");
      }
    };
  }, [vista]);

  const value = useMemo(
    () => ({ audience, audienceId, vista, setVista, bindAudience }),
    [audience, audienceId, vista, setVista, bindAudience],
  );

  return <PanelViewContext.Provider value={value}>{children}</PanelViewContext.Provider>;
}

export function usePanelView() {
  return useContext(PanelViewContext);
}

/** Enlaza el panel activo (clínica/tutor) con la preferencia guardada. */
export function useBindPanelView(audience, audienceId) {
  const { bindAudience } = usePanelView();
  useEffect(() => {
    if (!audienceId) return undefined;
    bindAudience(audience, audienceId);
    return () => bindAudience(null, null);
  }, [audience, audienceId, bindAudience]);
}
