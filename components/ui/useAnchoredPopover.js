"use client";

import { useLayoutEffect, useState } from "react";

/** Posición fija bajo (o sobre) el ancla, para portales fuera de overflow. */
export function useAnchoredPopover(open, anchorRef, { maxHeight = 280, gap = 4 } = {}) {
  const [box, setBox] = useState(null);

  useLayoutEffect(() => {
    if (!open) {
      setBox(null);
      return undefined;
    }

    function update() {
      const el = anchorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.visualViewport?.height ?? window.innerHeight;
      const viewportW = window.visualViewport?.width ?? window.innerWidth;
      const offsetTop = window.visualViewport?.offsetTop ?? 0;
      const offsetLeft = window.visualViewport?.offsetLeft ?? 0;
      const spaceBelow = viewportH - (rect.bottom - offsetTop) - gap - 8;
      const spaceAbove = rect.top - offsetTop - gap - 8;
      const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
      const available = Math.max(120, openUp ? spaceAbove : spaceBelow);
      const height = Math.min(maxHeight, available);
      const width = Math.min(rect.width, viewportW - 16);
      let left = rect.left;
      if (left + width > offsetLeft + viewportW - 8) {
        left = offsetLeft + viewportW - 8 - width;
      }
      if (left < offsetLeft + 8) left = offsetLeft + 8;

      setBox({
        position: "fixed",
        left,
        width: Math.max(width, Math.min(rect.width, viewportW - 16)),
        zIndex: 90,
        maxHeight: height,
        ...(openUp
          ? { bottom: window.innerHeight - rect.top + gap }
          : { top: rect.bottom + gap }),
      });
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
  }, [open, anchorRef, maxHeight, gap]);

  return box;
}

export function useMobileSearchUi() {
  const [mobile, setMobile] = useState(false);

  useLayoutEffect(() => {
    const mq = window.matchMedia("(pointer: coarse), (max-width: 639px)");
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return mobile;
}
