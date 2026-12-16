/** Compresión en el navegador (canvas) antes de subir a Storage. */

export const IMAGE_UPLOAD_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const MAX_IMAGE_BYTES_2MB = 2 * 1024 * 1024;
export const MAX_IMAGE_BYTES_4MB = 4 * 1024 * 1024;

export const IMAGE_COMPRESS_LOGO = {
  maxBytes: MAX_IMAGE_BYTES_2MB,
  maxWidth: 1200,
  maxHeight: 1200,
  labelMaxMb: 2,
};

export const IMAGE_COMPRESS_PHOTO = {
  maxBytes: MAX_IMAGE_BYTES_4MB,
  maxWidth: 2048,
  maxHeight: 2048,
  labelMaxMb: 4,
};

export const IMAGE_COMPRESS_SIGNATURE = IMAGE_COMPRESS_LOGO;

let webpOk = null;

function supportsWebp() {
  if (webpOk != null) return webpOk;
  if (typeof document === "undefined") {
    webpOk = false;
    return webpOk;
  }
  try {
    const canvas = document.createElement("canvas");
    webpOk = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    webpOk = false;
  }
  return webpOk;
}

function extensionForMime(mime) {
  if (mime === "image/webp") return "webp";
  if (mime === "image/png") return "png";
  return "jpg";
}

function loadBitmap(file) {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file);
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

function drawToCanvas(source, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen.");
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("No se pudo comprimir la imagen."));
        else resolve(blob);
      },
      mime,
      quality,
    );
  });
}

function fitDimensions(srcW, srcH, maxW, maxH) {
  let w = srcW;
  let h = srcH;
  if (w <= maxW && h <= maxH) return { w, h };
  const ratio = Math.min(maxW / w, maxH / h);
  return {
    w: Math.max(1, Math.round(w * ratio)),
    h: Math.max(1, Math.round(h * ratio)),
  };
}

const PREPARED_MARK = "__aguaraImagePrepared";

function markPrepared(file) {
  try {
    Object.defineProperty(file, PREPARED_MARK, { value: true, configurable: true });
  } catch {
    try {
      file[PREPARED_MARK] = true;
    } catch {
      /* ignore */
    }
  }
  return file;
}

/**
 * Redimensiona y comprime hasta quedar bajo `maxBytes`. Si ya cumple, devuelve el archivo original.
 *
 * @param {File} file
 * @param {{
 *   maxBytes?: number,
 *   maxWidth?: number,
 *   maxHeight?: number,
 *   labelMaxMb?: number,
 * }} [options]
 * @returns {Promise<File>}
 */
export async function prepareImageFileForUpload(file, options = {}) {
  const maxBytes = options.maxBytes ?? MAX_IMAGE_BYTES_2MB;
  const maxWidth = options.maxWidth ?? 1920;
  const maxHeight = options.maxHeight ?? 1920;
  const labelMaxMb = options.labelMaxMb ?? Math.round(maxBytes / (1024 * 1024));

  if (!file) throw new Error("Seleccioná una imagen.");
  if (!IMAGE_UPLOAD_TYPES.has(file.type)) {
    throw new Error("La imagen tiene que ser JPG, PNG o WebP.");
  }
  // Evitar re-decode/re-compresión si ya se preparó (p. ej. preview + upload).
  if (file[PREPARED_MARK]) return file;

  const bitmap = await loadBitmap(file);
  const srcW = bitmap.width;
  const srcH = bitmap.height;
  if (!srcW || !srcH) {
    if (typeof bitmap.close === "function") bitmap.close();
    throw new Error("La imagen no tiene tamaño válido.");
  }

  let { w, h } = fitDimensions(srcW, srcH, maxWidth, maxHeight);
  const withinSize = file.size <= maxBytes;
  const withinDims = srcW <= maxWidth && srcH <= maxHeight;
  if (withinSize && withinDims) {
    if (typeof bitmap.close === "function") bitmap.close();
    return markPrepared(file);
  }

  const outputMime = supportsWebp() ? "image/webp" : "image/jpeg";
  let quality = 0.9;
  let blob = null;
  let dimW = w;
  let dimH = h;

  for (let attempt = 0; attempt < 14; attempt += 1) {
    const canvas = drawToCanvas(bitmap, dimW, dimH);
    blob = await canvasToBlob(canvas, outputMime, quality);
    if (blob.size <= maxBytes) break;

    if (quality > 0.55) {
      quality -= 0.08;
    } else {
      dimW = Math.max(320, Math.round(dimW * 0.85));
      dimH = Math.max(320, Math.round(dimH * 0.85));
      quality = 0.82;
    }
  }

  if (typeof bitmap.close === "function") bitmap.close();

  if (!blob || blob.size > maxBytes) {
    throw new Error(
      `No pudimos reducir la imagen por debajo de ${labelMaxMb} MB. Probá con otra foto.`,
    );
  }

  const ext = extensionForMime(outputMime);
  const base = String(file.name || "imagen")
    .replace(/\.[^.]+$/, "")
    .trim()
    .slice(0, 80);
  const name = `${base || "imagen"}.${ext}`;
  return markPrepared(new File([blob], name, { type: outputMime, lastModified: Date.now() }));
}