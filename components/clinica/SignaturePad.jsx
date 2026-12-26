"use client";

import { useEffect, useId, useRef, useState } from "react";

import { secondaryBtnClass } from "@/components/clinica/ui";
import HelpHint from "@/components/shared/HelpHint";
import {
  IMAGE_COMPRESS_SIGNATURE,
  IMAGE_UPLOAD_TYPES,
  prepareImageFileForUpload,
} from "@/lib/compressImage";

const PHOTO_TYPES = IMAGE_UPLOAD_TYPES;
const SCALE_MIN = 40;
const SCALE_MAX = 200;
const SCALE_STEP = 5;

export default function SignaturePad({ value, onChange, height = 160 }) {
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const drawing = useRef(false);
  const imageSourceRef = useRef(null);
  const scalePctRef = useRef(100);
  const [hasStroke, setHasStroke] = useState(Boolean(value));
  const [imageSource, setImageSource] = useState(null);
  const [scalePct, setScalePct] = useState(100);
  const [uploadError, setUploadError] = useState("");
  const inputId = useId();

  function setupCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 320;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1c1917";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    return { canvas, ctx, width };
  }

  function paintImage(src, scalePercent = 100, { emitChange = true } = {}) {
    const setup = setupCanvas();
    if (!setup) return;
    const { ctx, width } = setup;
    const img = new Image();
    img.onload = () => {
      const fit = Math.min(width / img.width, height / img.height);
      const scale = fit * (scalePercent / 100);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (width - dw) / 2;
      const dy = (height - dh) / 2;
      ctx.drawImage(img, dx, dy, dw, dh);
      setHasStroke(true);
      if (emitChange) {
        const dataUrl = canvasRef.current.toDataURL("image/png");
        onChange?.(dataUrl);
      }
    };
    img.onerror = () => {
      setUploadError("No se pudo leer la imagen de la firma.");
    };
    img.src = src;
  }

  useEffect(() => {
    imageSourceRef.current = imageSource;
  }, [imageSource]);

  useEffect(() => {
    scalePctRef.current = scalePct;
  }, [scalePct]);

  useEffect(() => {
    const setup = setupCanvas();
    if (!setup) return;
    if (value) {
      // Valor inicial: tratarlo como imagen ajustable.
      imageSourceRef.current = value;
      setImageSource(value);
      scalePctRef.current = 100;
      setScalePct(100);
      paintImage(value, 100, { emitChange: false });
      setHasStroke(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- redraw on size only; value applied once on mount
  }, [height]);

  function applyScale(nextPct) {
    const clamped = Math.min(SCALE_MAX, Math.max(SCALE_MIN, nextPct));
    setScalePct(clamped);
    scalePctRef.current = clamped;
    const src = imageSourceRef.current;
    if (src) paintImage(src, clamped, { emitChange: true });
  }

  function pointFromEvent(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const source = event.touches?.[0] || event;
    return {
      x: source.clientX - rect.left,
      y: source.clientY - rect.top,
    };
  }

  function start(event) {
    // Si hay imagen cargada, el dibujo manual la reemplaza.
    if (imageSourceRef.current) {
      imageSourceRef.current = null;
      setImageSource(null);
      setScalePct(100);
      scalePctRef.current = 100;
      setupCanvas();
    }
    event.preventDefault();
    drawing.current = true;
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = pointFromEvent(event);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function move(event) {
    if (!drawing.current) return;
    event.preventDefault();
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = pointFromEvent(event);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  }

  function end() {
    if (!drawing.current) return;
    drawing.current = false;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    onChange?.(dataUrl);
  }

  function clear() {
    setupCanvas();
    setHasStroke(false);
    setUploadError("");
    setImageSource(null);
    imageSourceRef.current = null;
    setScalePct(100);
    scalePctRef.current = 100;
    if (fileInputRef.current) fileInputRef.current.value = "";
    onChange?.("");
  }

  async function handleFileChange(event) {
    setUploadError("");
    const raw = event.target.files?.[0];
    if (!raw) return;
    if (!PHOTO_TYPES.has(raw.type)) {
      setUploadError("La firma tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    let file = raw;
    try {
      file = await prepareImageFileForUpload(raw, IMAGE_COMPRESS_SIGNATURE);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "No se pudo procesar la imagen.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        setUploadError("No se pudo leer el archivo.");
        return;
      }
      imageSourceRef.current = result;
      setImageSource(result);
      setScalePct(100);
      scalePctRef.current = 100;
      paintImage(result, 100, { emitChange: true });
    };
    reader.onerror = () => {
      setUploadError("No se pudo leer el archivo.");
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl border border-stone-300 bg-white">
        <canvas
          ref={canvasRef}
          className="h-40 w-full touch-none"
          style={{ height }}
          onMouseDown={start}
          onMouseMove={move}
          onMouseUp={end}
          onMouseLeave={end}
          onTouchStart={start}
          onTouchMove={move}
          onTouchEnd={end}
        />
      </div>
      {imageSource ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
              Tamaño de la firma
              <HelpHint text="Agrandá o achicá la imagen para que se vea bien en la receta." />
            </p>
            <span className="tabular-nums text-xs text-stone-500">{scalePct}%</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`${secondaryBtnClass} !px-2.5 !py-1 text-sm`}
              aria-label="Achicar firma"
              onClick={() => applyScale(scalePct - SCALE_STEP)}
              disabled={scalePct <= SCALE_MIN}
            >
              −
            </button>
            <input
              type="range"
              min={SCALE_MIN}
              max={SCALE_MAX}
              step={SCALE_STEP}
              value={scalePct}
              onChange={(e) => applyScale(Number(e.target.value))}
              className="h-2 w-full accent-aguara-ink"
              aria-label="Ajustar tamaño de la firma"
            />
            <button
              type="button"
              className={`${secondaryBtnClass} !px-2.5 !py-1 text-sm`}
              aria-label="Agrandar firma"
              onClick={() => applyScale(scalePct + SCALE_STEP)}
              disabled={scalePct >= SCALE_MAX}
            >
              +
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hasStroke ? (
          <p className="text-xs text-stone-500">
            {imageSource
              ? "Firma lista"
              : "Firma lista (dibujada o subida)"}
          </p>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
            Firma
            <HelpHint text="Dibujá la firma o subí una imagen PNG/JPG/WebP" />
          </span>
        )}
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />
          <label htmlFor={inputId} className={`${secondaryBtnClass} cursor-pointer`}>
            Subir imagen
          </label>
          <button type="button" className={secondaryBtnClass} onClick={clear}>
            Limpiar
          </button>
        </div>
      </div>
      {uploadError ? (
        <p className="text-sm text-red-700" role="alert">
          {uploadError}
        </p>
      ) : null}
    </div>
  );
}
