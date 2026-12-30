"use client";

import { useLayoutEffect, useRef, useState } from "react";

const DOC_WIDTH = 794;
const DOC_HEIGHT = 1123;

/**
 * Escala visualmente un documento A4 para que entre en el ancho disponible.
 * La escala va en el contenedor: el nodo del documento conserva su tamaño real para el export JPEG.
 */
export default function DocumentoPreviewFit({ children }) {
  const frameRef = useRef(null);
  const docRef = useRef(null);
  const [fit, setFit] = useState({ scale: 1, height: DOC_HEIGHT });

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const doc = docRef.current;
    if (!frame || !doc) return undefined;

    const measure = () => {
      const available = frame.clientWidth;
      if (!available) return;
      const scale = Math.min(1, available / DOC_WIDTH);
      const height = doc.offsetHeight || DOC_HEIGHT;
      setFit((prev) =>
        prev.scale === scale && prev.height === height ? prev : { scale, height },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(doc);
    return () => observer.disconnect();
  }, []);

  const { scale, height } = fit;

  return (
    <div ref={frameRef} className="w-full min-w-0">
      <div
        className="mx-auto overflow-hidden shadow-md"
        style={{ width: DOC_WIDTH * scale, height: height * scale }}
      >
        <div
          ref={docRef}
          style={{
            width: DOC_WIDTH,
            transform: scale < 1 ? `scale(${scale})` : undefined,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
