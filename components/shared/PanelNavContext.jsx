"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import BackButton from "@/components/shared/BackButton";

const PanelNavContext = createContext(null);

/**
 * Historial liviano de pestañas + reset de vistas anidadas (ficha, detalle).
 * La flecha "Volver" solo vuelve al inicio de la pestaña actual, no al dashboard.
 */
export function useTabHistory(homeTab = "dashboard") {
  const [tabHistory, setTabHistory] = useState([]);
  const historyRef = useRef([]);

  const pushHistory = useCallback((fromTab, toTab) => {
    if (!fromTab || fromTab === toTab) return;
    historyRef.current = [...historyRef.current, fromTab];
    setTabHistory(historyRef.current);
  }, []);

  const clearHistory = useCallback(() => {
    historyRef.current = [];
    setTabHistory([]);
  }, []);

  const popHistory = useCallback(() => {
    if (historyRef.current.length === 0) return null;
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    setTabHistory(historyRef.current);
    return prev;
  }, []);

  const canGoBack = tabHistory.length > 0;

  return {
    homeTab,
    tabHistory,
    canGoBack,
    pushHistory,
    popHistory,
    clearHistory,
  };
}

export function PanelNavProvider({ value, children, resetTick = 0 }) {
  const nestedResetRef = useRef(null);
  const nestedGenRef = useRef(0);
  const [hasNestedView, setHasNestedView] = useState(false);
  /** false = la ficha trae Volver en la misma fila que sus acciones. */
  const [chromeBack, setChromeBack] = useState(true);

  const setNestedView = useCallback((config) => {
    if (!config) {
      nestedGenRef.current += 1;
      nestedResetRef.current = null;
      setHasNestedView(false);
      setChromeBack(true);
      return () => {};
    }
    const gen = ++nestedGenRef.current;
    nestedResetRef.current = typeof config.reset === "function" ? config.reset : null;
    setHasNestedView(Boolean(config.active));
    setChromeBack(config.chromeBack !== false);
    return () => {
      // No borrar un registro más nuevo (padre/hijo que re-registran en cascada).
      if (nestedGenRef.current !== gen) return;
      nestedResetRef.current = null;
      setHasNestedView(false);
      setChromeBack(true);
    };
  }, []);

  const resetNestedView = useCallback(() => {
    const reset = nestedResetRef.current;
    if (typeof reset !== "function") return false;
    return Boolean(reset());
  }, []);

  // Re-click de la misma pestaña / “inicio”: resetear ficha sin remount ni refetch.
  useEffect(() => {
    if (!resetTick) return;
    resetNestedView();
  }, [resetTick, resetNestedView]);

  const goBack = useCallback(() => {
    if (resetNestedView()) return;
    if (typeof value?.goBack === "function") value.goBack();
  }, [resetNestedView, value]);

  const ctx = useMemo(
    () => ({
      ...value,
      goBack,
      hasNestedView,
      setNestedView,
      resetNestedView,
      canGoBack: hasNestedView,
      /** Mostrar Volver flotante del panel (si false, la ficha lo pone en su toolbar). */
      showChromeBack: hasNestedView && chromeBack,
    }),
    [value, goBack, hasNestedView, chromeBack, setNestedView, resetNestedView],
  );

  return <PanelNavContext.Provider value={ctx}>{children}</PanelNavContext.Provider>;
}

export function usePanelNav() {
  return useContext(PanelNavContext);
}

/**
 * Registra si la sección tiene una vista anidada (ficha/detalle)
 * y cómo volver al listado / inicio de la pestaña.
 * @param {boolean} active
 * @param {() => boolean} reset
 * @param {{ chromeBack?: boolean }} [options] chromeBack:false = Volver va en la toolbar de la ficha
 */
export function usePanelNestedView(active, reset, options = {}) {
  const nav = usePanelNav();
  const resetRef = useRef(reset);
  resetRef.current = reset;
  const chromeBack = options.chromeBack !== false;

  useEffect(() => {
    if (!nav?.setNestedView) return undefined;
    return nav.setNestedView({
      active: Boolean(active),
      chromeBack,
      reset: () => Boolean(resetRef.current?.()),
    });
  }, [nav, active, chromeBack]);
}

/** Flecha conectada a la vista anidada de la pestaña. */
export function PanelBackButton({ className = "" }) {
  const nav = usePanelNav();
  if (!nav?.showChromeBack) return null;
  return <BackButton onClick={nav.goBack} className={className} />;
}

/** Fila desktop encima del contenido del panel. */
export function PanelBackBar() {
  const nav = usePanelNav();
  if (!nav?.showChromeBack) return null;
  return (
    <div className="mb-4 flex items-center gap-2">
      <BackButton onClick={nav.goBack} />
      <span className="text-sm text-slate-500">Volver</span>
    </div>
  );
}
