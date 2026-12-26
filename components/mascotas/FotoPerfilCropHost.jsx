"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import HelpHint from "@/components/shared/HelpHint";
import { answerFotoPerfilCrop, subscribeFotoPerfilCrop } from "@/lib/fotoPerfilCropBus";

const VIEW = 280;
const OUTPUT = 1024;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.08;

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

function coverScale(naturalW, naturalH) {
  return Math.max(VIEW / naturalW, VIEW / naturalH);
}

function clampOffsets(offsetX, offsetY, imgW, imgH) {
  const maxX = Math.max(0, (imgW - VIEW) / 2);
  const maxY = Math.max(0, (imgH - VIEW) / 2);
  return {
    offsetX: Math.min(maxX, Math.max(-maxX, offsetX)),
    offsetY: Math.min(maxY, Math.max(-maxY, offsetY)),
  };
}

function layoutFor(naturalW, naturalH, zoom, offsetX, offsetY) {
  const scale = coverScale(naturalW, naturalH) * zoom;
  const imgW = naturalW * scale;
  const imgH = naturalH * scale;
  const clamped = clampOffsets(offsetX, offsetY, imgW, imgH);
  const left = VIEW / 2 + clamped.offsetX - imgW / 2;
  const top = VIEW / 2 + clamped.offsetY - imgH / 2;
  return { scale, imgW, imgH, left, top, ...clamped };
}

async function exportCroppedFile(img, layout, sourceFile) {
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT;
  canvas.height = OUTPUT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen.");

  const ratio = OUTPUT / VIEW;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, OUTPUT, OUTPUT);
  ctx.drawImage(
    img,
    layout.left * ratio,
    layout.top * ratio,
    layout.imgW * ratio,
    layout.imgH * ratio,
  );

  const prefersPng = sourceFile?.type === "image/png";
  const mime = prefersPng ? "image/png" : "image/jpeg";
  const quality = prefersPng ? undefined : 0.92;

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) reject(new Error("No se pudo generar la foto."));
        else resolve(result);
      },
      mime,
      quality,
    );
  });

  const base = String(sourceFile?.name || "foto")
    .replace(/\.[^.]+$/, "")
    .trim()
    .slice(0, 80);
  const ext = mime === "image/png" ? "png" : "jpg";
  return new File([blob], `${base || "foto"}-perfil.${ext}`, {
    type: mime,
    lastModified: Date.now(),
  });
}

export default function FotoPerfilCropHost() {
  const [state, setState] = useState(null);
  const [img, setImg] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dragRef = useRef(null);
  const pinchRef = useRef(null);
  const objectUrlRef = useRef("");
  const viewportRef = useRef(null);
  const transformRef = useRef({ zoom: 1, offsetX: 0, offsetY: 0, img: null });

  transformRef.current = { zoom, offsetX, offsetY, img };

  useEffect(() => subscribeFotoPerfilCrop(setState), []);

  useEffect(() => {
    if (!state?.open || !state.file) {
      setImg(null);
      setPreviewUrl("");
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setError("");
      setLoading(false);
      setSaving(false);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = "";
      }
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setImg(null);
    setPreviewUrl("");

    loadImageFromFile(state.file)
      .then(({ img: loaded, url }) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = url;
        setImg(loaded);
        setPreviewUrl(url);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : "No se pudo leer la imagen.");
      });

    return () => {
      cancelled = true;
    };
  }, [state]);

  useEffect(() => {
    if (!state?.open) return undefined;
    function onKey(event) {
      if (event.key === "Escape" && !saving) answerFotoPerfilCrop(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state?.open, saving]);

  const applyZoom = useCallback((nextZoom, anchorX = VIEW / 2, anchorY = VIEW / 2) => {
    const current = transformRef.current;
    if (!current.img) return;
    const naturalW = current.img.naturalWidth || current.img.width;
    const naturalH = current.img.naturalHeight || current.img.height;
    if (!naturalW || !naturalH) return;

    const clampedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    const before = layoutFor(naturalW, naturalH, current.zoom, current.offsetX, current.offsetY);
    const after = layoutFor(
      naturalW,
      naturalH,
      clampedZoom,
      current.offsetX,
      current.offsetY,
    );
    const imgX = (anchorX - before.left) / before.scale;
    const imgY = (anchorY - before.top) / before.scale;
    const desiredLeft = anchorX - imgX * after.scale;
    const desiredTop = anchorY - imgY * after.scale;
    const nextOffsetX = desiredLeft - VIEW / 2 + after.imgW / 2;
    const nextOffsetY = desiredTop - VIEW / 2 + after.imgH / 2;
    const clamped = clampOffsets(nextOffsetX, nextOffsetY, after.imgW, after.imgH);
    setZoom(clampedZoom);
    setOffsetX(clamped.offsetX);
    setOffsetY(clamped.offsetY);
  }, []);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node || !state?.open || !img || saving) return undefined;
    function onWheel(event) {
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const anchorX = event.clientX - rect.left;
      const anchorY = event.clientY - rect.top;
      const direction = event.deltaY > 0 ? -1 : 1;
      applyZoom(transformRef.current.zoom + direction * ZOOM_STEP, anchorX, anchorY);
    }
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [state?.open, img, saving, applyZoom]);

  if (!state?.open) return null;

  const naturalW = img ? img.naturalWidth || img.width : 0;
  const naturalH = img ? img.naturalHeight || img.height : 0;
  const layout =
    img && naturalW && naturalH
      ? layoutFor(naturalW, naturalH, zoom, offsetX, offsetY)
      : null;

  function onPointerDown(event) {
    if (!img || saving) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offsetX,
      originY: offsetY,
    };
  }

  function onPointerMove(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !img) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const scale = coverScale(naturalW, naturalH) * zoom;
    const imgW = naturalW * scale;
    const imgH = naturalH * scale;
    const clamped = clampOffsets(drag.originX + dx, drag.originY + dy, imgW, imgH);
    setOffsetX(clamped.offsetX);
    setOffsetY(clamped.offsetY);
  }

  function onPointerUp(event) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  }

  function onTouchStart(event) {
    if (event.touches.length === 2) {
      const [a, b] = event.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      pinchRef.current = { dist, zoom };
      dragRef.current = null;
    }
  }

  function onTouchMove(event) {
    if (event.touches.length === 2 && pinchRef.current && img) {
      event.preventDefault();
      const [a, b] = event.touches;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const ratio = dist / Math.max(1, pinchRef.current.dist);
      applyZoom(pinchRef.current.zoom * ratio);
    }
  }

  function onTouchEnd(event) {
    if (event.touches.length < 2) pinchRef.current = null;
  }

  async function handleConfirm() {
    if (!img || !layout || saving) return;
    setSaving(true);
    setError("");
    try {
      const file = await exportCroppedFile(img, layout, state.file);
      answerFotoPerfilCrop(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo recortar la foto.");
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="foto-perfil-crop-title"
      onClick={() => {
        if (!saving) answerFotoPerfilCrop(null);
      }}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-1.5">
          <h2
            id="foto-perfil-crop-title"
            className="text-lg font-semibold text-stone-900"
          >
            Ajustar foto de perfil
          </h2>
          <HelpHint text="Arrastrá para mover. Usá el control o la rueda para agrandar o achicar." />
        </div>

        <div className="flex justify-center">
          <div
            ref={viewportRef}
            className="relative touch-none select-none overflow-hidden rounded-full bg-stone-100 ring-1 ring-stone-200"
            style={{ width: VIEW, height: VIEW, cursor: saving ? "default" : "grab" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
          >
            {loading ? (
              <div className="grid h-full place-items-center text-sm text-stone-500">
                Cargando…
              </div>
            ) : null}
            {img && layout && previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={{
                  width: layout.imgW,
                  height: layout.imgH,
                  left: layout.left,
                  top: layout.top,
                }}
              />
            ) : null}
            <div
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/80"
              aria-hidden
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm text-stone-600">
            <span>Zoom</span>
            <span>{Math.round(zoom * 100)}%</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!img || saving || zoom <= MIN_ZOOM}
              className="grid size-9 place-items-center rounded-md border border-stone-300 text-lg text-stone-700 hover:bg-stone-50 disabled:opacity-40"
              aria-label="Achicar"
              onClick={() => applyZoom(zoom - ZOOM_STEP)}
            >
              −
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={!img || saving}
              onChange={(event) => applyZoom(Number(event.target.value))}
              className="w-full accent-[#f37021]"
              aria-label="Nivel de zoom"
            />
            <button
              type="button"
              disabled={!img || saving || zoom >= MAX_ZOOM}
              className="grid size-9 place-items-center rounded-md border border-stone-300 text-lg text-stone-700 hover:bg-stone-50 disabled:opacity-40"
              aria-label="Agrandar"
              onClick={() => applyZoom(zoom + ZOOM_STEP)}
            >
              +
            </button>
          </div>
        </div>

        {error ? <p className="text-sm text-amber-700">{error}</p> : null}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            onClick={() => answerFotoPerfilCrop(null)}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!img || loading || saving}
            className="rounded-md bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12] disabled:opacity-60"
            onClick={() => void handleConfirm()}
          >
            {saving ? "Aplicando…" : "Usar esta foto"}
          </button>
        </div>
      </div>
    </div>
  );
}
