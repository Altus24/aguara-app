"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Mantiene ?tab= en la URL alineado con el panel y crea entradas de historial
 * para que el botón/gesto "atrás" del teléfono no salte a la landing.
 *
 * @param {{
 *   basePath: string,
 *   tab: string,
 *   defaultTab: string,
 *   navIds: Set<string>,
 *   aliases?: Record<string, string>,
 *   enabled?: boolean,
 *   onTabFromUrl?: (tabId: string) => void,
 * }} opts
 */
export function usePanelTabUrl({
  basePath,
  tab,
  defaultTab,
  navIds,
  aliases = {},
  enabled = true,
  onTabFromUrl,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lastWritten = useRef(null);
  const applyingFromUrl = useRef(false);
  const onTabFromUrlRef = useRef(onTabFromUrl);
  onTabFromUrlRef.current = onTabFromUrl;

  function resolveTabId(raw) {
    const mapped = aliases[raw] || raw;
    return navIds.has(mapped) ? mapped : null;
  }

  function buildHref(tabId) {
    const mapped = resolveTabId(tabId) || defaultTab;
    if (mapped === defaultTab) return basePath;
    return `${basePath}?tab=${encodeURIComponent(mapped)}`;
  }

  /** Escribe la URL del tab (push = nueva entrada para el atrás del sistema). */
  function writeTabUrl(tabId, { push = true } = {}) {
    if (typeof window === "undefined" || !enabled) return;
    const href = buildHref(tabId);
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === href) {
      lastWritten.current = resolveTabId(tabId) || defaultTab;
      return;
    }
    lastWritten.current = resolveTabId(tabId) || defaultTab;
    if (push) router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  }

  // URL → estado (atrás del sistema / deep link con ?tab=).
  useEffect(() => {
    if (!enabled) return;
    const fromUrl = resolveTabId(searchParams.get("tab")) || defaultTab;
    if (fromUrl === tab) {
      lastWritten.current = fromUrl;
      return;
    }
    applyingFromUrl.current = true;
    lastWritten.current = fromUrl;
    onTabFromUrlRef.current?.(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, enabled, defaultTab]);

  // Estado → URL (cambios de pestaña dentro del panel).
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (applyingFromUrl.current) {
      applyingFromUrl.current = false;
      lastWritten.current = tab;
      return;
    }
    if (lastWritten.current === tab) return;
    writeTabUrl(tab, { push: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, enabled, basePath, defaultTab]);

  const urlTab = resolveTabId(searchParams.get("tab")) || defaultTab;

  return {
    urlSynced: !enabled || urlTab === tab,
    buildHref,
    writeTabUrl,
    markApplyingFromUrl() {
      applyingFromUrl.current = true;
    },
  };
}

/**
 * Al entrar a una vista anidada (ficha), empuja una entrada de historial.
 * El atrás del teléfono cierra la ficha en lugar de salir del panel.
 *
 * @param {boolean} active
 * @param {() => boolean} onBack  debe devolver true si consumió el atrás
 * @param {boolean} [urlReady] false mientras la URL de la pestaña todavía no se escribió
 */
export function usePanelNestedHistoryGuard(active, onBack, urlReady = true) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const armedRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (!active) {
      armedRef.current = false;
      return undefined;
    }
    // Un pushState antes de que termine router.push pisa la navegación de pestaña.
    if (!urlReady && !armedRef.current) return undefined;

    if (!armedRef.current) {
      window.history.pushState({ aguaraPanelNested: true }, "", window.location.href);
      armedRef.current = true;
    }

    function onPopState() {
      Boolean(onBackRef.current?.());
      armedRef.current = false;
    }

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, [active, urlReady]);
}
