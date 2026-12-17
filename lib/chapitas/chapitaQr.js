import QRCode from 'qrcode';
import {
  CHAPITAS_PER_TIRADA,
  formatTiradaChapitaId,
  getChapitaPublicUrl,
} from './chapitaId';
import {
  DEFAULT_QR_ESTILO,
  QR_PRINT_DPI,
  loadQrEstilo,
  normalizeQrEstilo,
} from './qrEstilo';

/** Carga diferida: evita meter PDF/ZIP en el bundle de tutor/clínica. */
async function loadJSZip() {
  const mod = await import('jszip');
  return mod.default || mod;
}

async function loadJsPDF() {
  const mod = await import('jspdf');
  return mod.jsPDF || mod.default?.jsPDF || mod.default;
}

/** Parchea jsPDF con `.svg()` y expone `svg2pdf`. */
async function loadSvg2Pdf() {
  const mod = await import('svg2pdf.js');
  return mod.svg2pdf || mod.default?.svg2pdf || mod.default;
}

let logoDataUrlPromise;

/** Relación ancho/alto de /logo.png (zorro vertical). */
const LOGO_NATURAL_ASPECT = 746 / 1024;

function loadLogoDataUrl() {
  if (!logoDataUrlPromise) {
    logoDataUrlPromise = fetch('/logo.png')
      .then((response) => {
        if (!response.ok) throw new Error('No se pudo cargar /logo.png');
        return response.blob();
      })
      .then(
        (blob) =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          })
      );
  }
  return logoDataUrlPromise;
}

function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inFinderZone(x, y, matrixSize) {
  const inTL = x < 7 && y < 7;
  const inTR = x >= matrixSize - 7 && y < 7;
  const inBL = x < 7 && y >= matrixSize - 7;
  return inTL || inTR || inBL;
}

function finderCenters(matrixSize) {
  return [
    { x: 3, y: 3 },
    { x: matrixSize - 4, y: 3 },
    { x: 3, y: matrixSize - 4 },
  ];
}

/** Escuadras en L (estilo foto) en las 4 esquinas del bloque nombre+QR. */
function cornerLPaths(frame, arm, stroke, color) {
  const { left, top, right, bottom } = frame;
  const sw = stroke.toFixed(2);
  const common = `fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  return [
    `<path d="M ${left.toFixed(2)} ${(top + arm).toFixed(2)} L ${left.toFixed(2)} ${top.toFixed(2)} L ${(left + arm).toFixed(2)} ${top.toFixed(2)}" ${common}/>`,
    `<path d="M ${(right - arm).toFixed(2)} ${top.toFixed(2)} L ${right.toFixed(2)} ${top.toFixed(2)} L ${right.toFixed(2)} ${(top + arm).toFixed(2)}" ${common}/>`,
    `<path d="M ${left.toFixed(2)} ${(bottom - arm).toFixed(2)} L ${left.toFixed(2)} ${bottom.toFixed(2)} L ${(left + arm).toFixed(2)} ${bottom.toFixed(2)}" ${common}/>`,
    `<path d="M ${(right - arm).toFixed(2)} ${bottom.toFixed(2)} L ${right.toFixed(2)} ${bottom.toFixed(2)} L ${right.toFixed(2)} ${(bottom - arm).toFixed(2)}" ${common}/>`,
  ].join('\n  ');
}

/** Aclara un hex mezclándolo con blanco (0 = original, 1 = blanco). */
function lightenHex(hex, amount = 0.5) {
  const raw = String(hex || '').replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(raw)) return '#94A3B8';
  const t = Math.min(1, Math.max(0, Number(amount) || 0));
  const mix = (ch) => {
    const v = Number.parseInt(ch, 16);
    return Math.round(v + (255 - v) * t)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${mix(raw.slice(0, 2))}${mix(raw.slice(2, 4))}${mix(raw.slice(4, 6))}`.toUpperCase();
}

/**
 * QR Aguará: módulos rounded, ojos naranja, logo circular (o vertical), ECC H.
 * Ancho/alto del estilo escalan el QR (módulos rectangulares) para llenar
 * el lienzo; no dejan margen vacío alrededor del patrón.
 * Con logo_vertical: QR cuadrado arriba → texto → logo abajo (chapita 2×4).
 */
export function renderBrandedQrMatrixSvg(modules, logoDataUrl, estiloInput) {
  const estilo = normalizeQrEstilo(estiloInput || loadQrEstilo());
  const canvasW = estilo.tamano_final_w || estilo.tamano_final;
  const canvasH = estilo.tamano_final_h || estilo.tamano_final;
  const showText = estilo.mostrar_texto !== false;
  const logoVertical = estilo.logo_vertical === true;
  const showLogo = estilo.mostrar_logo !== false && Boolean(logoDataUrl);
  const titleFont = estilo.nombre_tamano;
  const nombreGap = Number.isFinite(estilo.nombre_espacio) ? estilo.nombre_espacio : 8;
  // Reserva para escuadras L + mitad del stroke (el trazo no debe salir del viewBox).
  const ref = Math.max(canvasW, canvasH);
  const cornerReserve = logoVertical
    ? Math.max(6, Math.round(ref * 0.02))
    : Math.max(10, Math.round(ref * 0.035));
  const topPad = Math.max(cornerReserve, Math.round(canvasH * 0.02));
  const bottomPad = Math.max(cornerReserve, Math.round(canvasH * 0.02));
  const sidePad = Math.max(cornerReserve, Math.round(canvasW * 0.02));
  const titleBand = showText
    ? titleFont + nombreGap + Math.round(titleFont * 0.15)
    : 0;

  // En vertical el logo ocupa banda inferior (ancho relativo al lienzo).
  const contentW = Math.max(40, canvasW - sidePad * 2);
  let logoBandH = 0;
  let logoDrawW = 0;
  let logoDrawH = 0;
  if (logoVertical && showLogo) {
    logoDrawW = contentW * (estilo.logo_porcentaje / 100);
    // Conservar proporción del PNG (más alto que ancho).
    logoDrawH = logoDrawW / LOGO_NATURAL_ASPECT;
    logoBandH = logoDrawH + nombreGap;
  }

  let titleY;
  let qrX;
  let qrY;
  let qrW;
  let qrH;
  let logoVerticalBox = null;

  if (logoVertical) {
    // Stack: QR cuadrado (lado en cm) → texto → logo.
    const reservedBelow = titleBand + logoBandH;
    const maxQrSide = Math.max(40, Math.min(contentW, canvasH - topPad - bottomPad - reservedBelow));
    const ladoPx = Math.max(
      40,
      Math.round(
        ((Number(estilo.qr_vertical_lado_cm) || 1.6) / 2.54) * QR_PRINT_DPI,
      ),
    );
    const qrSide = Math.min(maxQrSide, ladoPx);
    qrW = qrSide;
    qrH = qrSide;
    qrX = (canvasW - qrW) / 2;
    qrY = topPad;

    if (showText) {
      titleY = qrY + qrH + nombreGap + titleFont * 0.75;
    } else {
      titleY = 0;
    }

    if (showLogo) {
      const logoTop = showText
        ? titleY + titleFont * 0.35 + nombreGap
        : qrY + qrH + nombreGap;
      const spaceLeft = canvasH - bottomPad - logoTop;
      if (spaceLeft > 0 && logoDrawH > spaceLeft) {
        const scale = spaceLeft / logoDrawH;
        logoDrawW *= scale;
        logoDrawH *= scale;
      }
      logoVerticalBox = {
        x: (canvasW - logoDrawW) / 2,
        y: logoTop,
        w: logoDrawW,
        h: logoDrawH,
      };
    }
  } else if (!showText) {
    // El QR usa todo el ancho útil y todo el alto restante (puede quedar más ancho que alto).
    qrX = sidePad;
    qrY = topPad;
    qrW = Math.max(80, canvasW - sidePad * 2);
    qrH = Math.max(80, canvasH - topPad - bottomPad);
    titleY = 0;
  } else if (estilo.nombre_posicion === 'bottom') {
    qrX = sidePad;
    qrY = topPad;
    qrW = Math.max(80, canvasW - sidePad * 2);
    qrH = Math.max(80, canvasH - titleBand - topPad - bottomPad);
    titleY = qrY + qrH + nombreGap + titleFont * 0.75;
  } else {
    titleY = topPad + titleFont * 0.85;
    qrX = sidePad;
    qrY = titleY + nombreGap;
    qrW = Math.max(80, canvasW - sidePad * 2);
    qrH = Math.max(80, canvasH - qrY - bottomPad);
  }

  const matrixSize = modules.size;
  const quiet = Math.max(0, Number(estilo.margen_qr) || 1);
  const cells = matrixSize + quiet * 2;
  const cellW = qrW / cells;
  const cellH = qrH / cells;
  const cellMin = Math.min(cellW, cellH);
  const rounded = estilo.modulos_estilo !== 'square';
  // Esquinas y solape relativos al módulo más chico para no deformar el radio.
  const radius = rounded ? cellMin * 0.23 : 0;
  const overlapW = rounded ? cellW * 0.22 : 0;
  const overlapH = rounded ? cellH * 0.22 : 0;

  const parts = [];
  for (let y = 0; y < matrixSize; y += 1) {
    for (let x = 0; x < matrixSize; x += 1) {
      if (!modules.get(x, y)) continue;
      if (inFinderZone(x, y, matrixSize)) continue;
      const px = qrX + (x + quiet) * cellW - overlapW / 2;
      const py = qrY + (y + quiet) * cellH - overlapH / 2;
      const w = cellW + overlapW;
      const h = cellH + overlapH;
      if (rounded && radius > 0) {
        parts.push(
          `<rect x="${px.toFixed(2)}" y="${py.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${radius.toFixed(2)}" ry="${radius.toFixed(2)}" fill="${estilo.color_modulos}"/>`,
        );
      } else {
        parts.push(
          `<rect x="${px.toFixed(2)}" y="${py.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${estilo.color_modulos}"/>`,
        );
      }
    }
  }

  // Marcos de ojos = 1 módulo en cada eje (se adaptan al aspecto).
  const eyeRingW = cellW;
  const eyeRingH = cellH;

  for (const center of finderCenters(matrixSize)) {
    const ox = qrX + (center.x - 3 + quiet) * cellW;
    const oy = qrY + (center.y - 3 + quiet) * cellH;
    const outerW = cellW * 7;
    const outerH = cellH * 7;
    const outerRx = rounded ? cellW * 0.32 : cellW * 0.15;
    const outerRy = rounded ? cellH * 0.32 : cellH * 0.15;
    const innerBoxW = outerW - eyeRingW * 2;
    const innerBoxH = outerH - eyeRingH * 2;
    const innerRx = rounded ? Math.max(0, cellW * 0.18) : cellW * 0.1;
    const innerRy = rounded ? Math.max(0, cellH * 0.18) : cellH * 0.1;
    const cx = ox + outerW / 2;
    const cy = oy + outerH / 2;
    // Punto naranja: elipse sobre el centro 3×3.
    const dotRx = cellW * 1.5;
    const dotRy = cellH * 1.5;

    parts.push(
      `<rect x="${ox.toFixed(2)}" y="${oy.toFixed(2)}" width="${outerW.toFixed(2)}" height="${outerH.toFixed(2)}" rx="${outerRx.toFixed(2)}" ry="${outerRy.toFixed(2)}" fill="${estilo.color_modulos}"/>`,
    );
    parts.push(
      `<rect x="${(ox + eyeRingW).toFixed(2)}" y="${(oy + eyeRingH).toFixed(2)}" width="${innerBoxW.toFixed(2)}" height="${innerBoxH.toFixed(2)}" rx="${innerRx.toFixed(2)}" ry="${innerRy.toFixed(2)}" fill="${estilo.color_fondo}"/>`,
    );
    parts.push(
      `<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${dotRx.toFixed(2)}" ry="${dotRy.toFixed(2)}" fill="${estilo.color_ojos}"/>`,
    );
  }

  let logoSvg = '';
  let logoDefs = '';
  if (showLogo && logoVertical && logoVerticalBox) {
    // Logo completo debajo del texto (sin clip circular ni anillo).
    logoSvg = `<image href="${logoDataUrl}" xlink:href="${logoDataUrl}" x="${logoVerticalBox.x.toFixed(2)}" y="${logoVerticalBox.y.toFixed(2)}" width="${logoVerticalBox.w.toFixed(2)}" height="${logoVerticalBox.h.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`;
  } else if (showLogo && !logoVertical) {
    const logoPct = estilo.logo_porcentaje / 100;
    // Logo circular acotado al lado menor para no tapar módulos en exceso.
    const logoDiameter = Math.min(qrW, qrH) * logoPct;
    const logoPad = Math.max(2, Math.min(3, Math.round(Math.min(qrW, qrH) * 0.008)));
    const ringWidth = Math.min(eyeRingW, eyeRingH);
    const maskDiameter = logoDiameter + logoPad * 2;
    const ringOuterDiameter = maskDiameter + ringWidth * 2;
    const logoCx = qrX + qrW / 2;
    const logoCy = qrY + qrH / 2;
    const logoX = logoCx - logoDiameter / 2;
    const logoY = logoCy - logoDiameter / 2;
    const clipId = `logo-clip-${Math.random().toString(36).slice(2, 9)}`;
    logoDefs = `<clipPath id="${clipId}">
      <circle cx="${logoCx.toFixed(2)}" cy="${logoCy.toFixed(2)}" r="${(logoDiameter / 2).toFixed(2)}"/>
    </clipPath>`;
    logoSvg = `<circle cx="${logoCx.toFixed(2)}" cy="${logoCy.toFixed(2)}" r="${(ringOuterDiameter / 2).toFixed(2)}" fill="${estilo.color_modulos}"/>
  <circle cx="${logoCx.toFixed(2)}" cy="${logoCy.toFixed(2)}" r="${(maskDiameter / 2).toFixed(2)}" fill="${estilo.color_fondo}"/>
  <image href="${logoDataUrl}" xlink:href="${logoDataUrl}" x="${logoX.toFixed(2)}" y="${logoY.toFixed(2)}" width="${logoDiameter.toFixed(2)}" height="${logoDiameter.toFixed(2)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})"/>`;
  }

  const brandText = showText ? escapeXml(estilo.texto_marca || 'AGUARÁ APP') : '';
  // letter-spacing ≈ +10% del tamaño de fuente (tracking-wider)
  const tracking = Math.round(titleFont * 0.1 * 10) / 10;
  const textSvg = showText
    ? `<text x="${canvasW / 2}" y="${titleY.toFixed(2)}" text-anchor="middle" font-family="Inter, ui-sans-serif, system-ui, Arial, Helvetica, sans-serif" font-size="${titleFont}" font-weight="700" letter-spacing="${tracking}" fill="${estilo.color_texto}">${brandText}</text>`
    : '';

  // Escuadras L: clásicas alrededor de nombre+QR; en vertical en las 4 esquinas de la chapita.
  let cornerLs = '';
  {
    const lPad = logoVertical
      ? Math.max(4, ref * 0.012)
      : Math.max(cellMin * 0.6, ref * 0.012);
    const lStroke = logoVertical
      ? Math.max(1.1, ref * 0.004)
      : Math.max(cellMin * 0.55, ref * 0.012);
    const lArm = logoVertical
      ? Math.max(10, ref * 0.045)
      : Math.max(cellMin * 2.2, ref * 0.055);
    const strokeInset = lStroke / 2 + 0.75;
    let frame;
    if (logoVertical) {
      // Esquinas superiores e inferiores de toda la chapita (no del QR).
      frame = {
        left: strokeInset + lPad * 0.35,
        right: canvasW - strokeInset - lPad * 0.35,
        top: strokeInset + lPad * 0.35,
        bottom: canvasH - strokeInset - lPad * 0.35,
      };
    } else {
      let frameTop;
      let frameBottom;
      if (!showText) {
        frameTop = qrY - lPad;
        frameBottom = qrY + qrH + lPad;
      } else if (estilo.nombre_posicion === 'bottom') {
        frameTop = qrY - lPad;
        frameBottom = titleY + titleFont * 0.25 + lPad;
      } else {
        frameTop = titleY - titleFont * 0.85 - lPad * 0.3;
        frameBottom = qrY + qrH + lPad;
      }
      frame = {
        left: Math.max(strokeInset, qrX - lPad),
        right: Math.min(canvasW - strokeInset, qrX + qrW + lPad),
        top: Math.max(strokeInset, frameTop),
        bottom: Math.min(canvasH - strokeInset, frameBottom),
      };
    }
    const cornerColor = logoVertical
      ? lightenHex(estilo.color_modulos, 0.55)
      : estilo.color_modulos;
    cornerLs = cornerLPaths(frame, lArm, lStroke, cornerColor);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}">
  <defs>
    ${logoDefs}
  </defs>
  <rect width="${canvasW}" height="${canvasH}" fill="${estilo.color_fondo}"/>
  ${cornerLs}
  ${textSvg}
  ${parts.join('\n  ')}
  ${logoSvg}
</svg>`;
}

/** @deprecated Usar renderBrandedQrMatrixSvg; se mantiene por compatibilidad. */
export function composeBrandedQrSvg(qrSvg, logoDataUrl, estiloInput) {
  const estilo = normalizeQrEstilo(estiloInput || loadQrEstilo());
  const canvasW = estilo.tamano_final_w || estilo.tamano_final;
  const canvasH = estilo.tamano_final_h || estilo.tamano_final;
  const showText = estilo.mostrar_texto !== false;
  const titleFont = estilo.nombre_tamano;
  const nombreGap = Number.isFinite(estilo.nombre_espacio) ? estilo.nombre_espacio : 8;
  const topPad = Math.max(8, Math.round(canvasH * 0.02));
  const bottomPad = Math.max(8, Math.round(canvasH * 0.02));
  const sidePad = Math.max(8, Math.round(canvasW * 0.02));
  const titleBand = showText
    ? titleFont + nombreGap + Math.round(titleFont * 0.2)
    : 0;

  let titleY;
  let qrY;
  let qrSize;

  if (!showText) {
    qrY = topPad;
    qrSize = Math.min(canvasH - topPad - bottomPad, canvasW - sidePad * 2);
    titleY = 0;
  } else if (estilo.nombre_posicion === 'bottom') {
    qrY = topPad;
    qrSize = Math.min(canvasH - titleBand - topPad - bottomPad, canvasW - sidePad * 2);
    titleY = qrY + qrSize + nombreGap + titleFont * 0.75;
  } else {
    titleY = topPad + titleFont * 0.78;
    qrY = titleY + nombreGap;
    qrSize = Math.min(canvasH - qrY - bottomPad, canvasW - sidePad * 2);
  }

  qrSize = Math.max(80, qrSize);
  const qrX = (canvasW - qrSize) / 2;
  const showLogo = estilo.mostrar_logo !== false && Boolean(logoDataUrl);
  let logoDefs = '';
  let logoSvg = '';
  if (showLogo) {
    const logoSize = qrSize * (estilo.logo_porcentaje / 100);
    const logoPad = Math.max(2, Math.round(qrSize * 0.006));
    const boxSize = logoSize + logoPad * 2;
    const boxX = qrX + (qrSize - boxSize) / 2;
    const boxY = qrY + (qrSize - boxSize) / 2;
    const clipId = `logo-clip-${Math.random().toString(36).slice(2, 9)}`;
    logoDefs = `<clipPath id="${clipId}">
      <circle cx="${boxX + boxSize / 2}" cy="${boxY + boxSize / 2}" r="${boxSize / 2}"/>
    </clipPath>`;
    logoSvg = `<circle cx="${boxX + boxSize / 2}" cy="${boxY + boxSize / 2}" r="${boxSize / 2}" fill="${estilo.color_fondo}"/>
  <image href="${logoDataUrl}" xlink:href="${logoDataUrl}" x="${boxX + logoPad}" y="${boxY + logoPad}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})"/>`;
  }
  const nestedQr = qrSvg
    .replace(/<\?xml[^>]*>/, '')
    .replace(/<!DOCTYPE[^>]*>/, '')
    .replace(/<svg\b[^>]*>/, (tag) => {
      const cleaned = tag.replace(/\s(x|y|width|height)="[^"]*"/g, '');
      return cleaned.replace(
        /^<svg/,
        `<svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}"`,
      );
    });
  const brandText = showText ? escapeXml(estilo.texto_marca || 'AGUARÁ APP') : '';
  const tracking = Math.round(titleFont * 0.1 * 10) / 10;
  const textSvg = showText
    ? `<text x="${canvasW / 2}" y="${titleY}" text-anchor="middle" font-family="Inter, ui-sans-serif, system-ui, Arial, Helvetica, sans-serif" font-size="${titleFont}" font-weight="700" letter-spacing="${tracking}" fill="${estilo.color_texto}">${brandText}</text>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${canvasW}" height="${canvasH}" viewBox="0 0 ${canvasW} ${canvasH}" overflow="visible">
  <defs>
    ${logoDefs}
  </defs>
  <rect width="${canvasW}" height="${canvasH}" fill="${estilo.color_fondo}"/>
  ${textSvg}
  ${nestedQr}
  ${logoSvg}
</svg>`;
}

export async function generateChapitaQrSvg(chapitaId, estiloInput) {
  const estilo = normalizeQrEstilo(estiloInput || loadQrEstilo());
  const url = getChapitaPublicUrl(chapitaId);
  const [qr, logoDataUrl] = await Promise.all([
    Promise.resolve(
      QRCode.create(url, {
        errorCorrectionLevel: estilo.complejidad,
      }),
    ),
    estilo.mostrar_logo === false ? Promise.resolve(null) : loadLogoDataUrl(),
  ]);
  return renderBrandedQrMatrixSvg(qr.modules, logoDataUrl, estilo);
}

export function downloadChapitaQrSvg(chapitaId, svgContent) {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `identificador_${String(chapitaId).replace(/-/g, '_')}.svg`;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

function downloadBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(objectUrl);
}

function resolveCantidad(options = {}) {
  const requested = Number(options.cantidad);
  return Math.min(
    CHAPITAS_PER_TIRADA,
    Math.max(1, Number.isFinite(requested) ? Math.round(requested) : CHAPITAS_PER_TIRADA)
  );
}

/** A4 en mm. */
const A4_W_MM = 210;
const A4_H_MM = 297;
const PAGE_MARGIN_MM = 8;
const GAP_MM = 2;

/**
 * @param {number|{anchoCm?: number, altoCm?: number, tamanoCm?: number}} sizeOrCm
 */
export function getA4QrGrid(sizeOrCm) {
  let anchoCm;
  let altoCm;
  if (sizeOrCm && typeof sizeOrCm === 'object') {
    anchoCm = Number(sizeOrCm.anchoCm ?? sizeOrCm.tamano_ancho_cm ?? sizeOrCm.tamanoCm);
    altoCm = Number(sizeOrCm.altoCm ?? sizeOrCm.tamano_alto_cm ?? sizeOrCm.tamanoCm);
  } else {
    anchoCm = Number(sizeOrCm);
    altoCm = Number(sizeOrCm);
  }
  if (!Number.isFinite(anchoCm)) anchoCm = 2;
  if (!Number.isFinite(altoCm)) altoCm = anchoCm;

  const cellWMm = Math.max(10, anchoCm * 10);
  const cellHMm = Math.max(10, altoCm * 10);
  const usableW = A4_W_MM - PAGE_MARGIN_MM * 2;
  const usableH = A4_H_MM - PAGE_MARGIN_MM * 2;
  const cols = Math.max(1, Math.floor((usableW + GAP_MM) / (cellWMm + GAP_MM)));
  const rows = Math.max(1, Math.floor((usableH + GAP_MM) / (cellHMm + GAP_MM)));
  const perPage = cols * rows;
  const gridW = cols * cellWMm + (cols - 1) * GAP_MM;
  const gridH = rows * cellHMm + (rows - 1) * GAP_MM;
  const offsetX = PAGE_MARGIN_MM + Math.max(0, (usableW - gridW) / 2);
  const offsetY = PAGE_MARGIN_MM + Math.max(0, (usableH - gridH) / 2);
  return {
    cols,
    rows,
    perPage,
    cellMm: Math.max(cellWMm, cellHMm),
    cellWMm,
    cellHMm,
    offsetX,
    offsetY,
  };
}

function parseSvgRoot(svgText) {
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = svgDoc.documentElement;
  if (!svgEl || svgEl.nodeName.toLowerCase() !== 'svg') {
    throw new Error('SVG de QR inválido');
  }
  if (svgDoc.querySelector('parsererror')) {
    throw new Error('No se pudo parsear el SVG del QR');
  }
  return svgEl;
}

function svgIntrinsicSize(svgEl) {
  const attrW = Number.parseFloat(svgEl.getAttribute('width') || '');
  const attrH = Number.parseFloat(svgEl.getAttribute('height') || '');
  if (Number.isFinite(attrW) && attrW > 0 && Number.isFinite(attrH) && attrH > 0) {
    return { w: attrW, h: attrH };
  }
  const vb = svgEl.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      return { w: parts[2], h: parts[3] };
    }
  }
  return { w: 300, h: 300 };
}

function waitForSvgImages(svgEl) {
  const images = Array.from(svgEl.querySelectorAll('image'));
  if (images.length === 0) return Promise.resolve();
  return Promise.all(
    images.map(
      (node) =>
        new Promise((resolve) => {
          // HTMLImageElement si el browser lo expone; si no, no bloqueamos.
          if (typeof node.decode === 'function') {
            node.decode().then(resolve).catch(resolve);
            return;
          }
          const href =
            node.getAttribute('href') ||
            node.getAttribute('xlink:href') ||
            node.href?.baseVal ||
            '';
          if (!href) {
            resolve();
            return;
          }
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = href;
        }),
    ),
  );
}

/**
 * Inserta el SVG del QR como vectores en el PDF (rect/path/text).
 * Importante: no montar con width/height 0 ni visibility:hidden — svg2pdf
 * deja la página vacía en esos casos.
 */
async function addQrSvgToPdf(doc, svg2pdf, svgText, xMm, yMm, wMm, hMm) {
  const svgEl = parseSvgRoot(svgText);
  const { w: intrinsicW, h: intrinsicH } = svgIntrinsicSize(svgEl);
  svgEl.setAttribute('width', String(intrinsicW));
  svgEl.setAttribute('height', String(intrinsicH));
  if (!svgEl.getAttribute('viewBox')) {
    svgEl.setAttribute('viewBox', `0 0 ${intrinsicW} ${intrinsicH}`);
  }

  const mounted = document.importNode(svgEl, true);
  mounted.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  mounted.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  // Fuera de pantalla pero con tamaño real (layout usable para bbox/imágenes).
  mounted.style.cssText = `position:absolute;left:-10000px;top:0;width:${intrinsicW}px;height:${intrinsicH}px;overflow:hidden;pointer-events:none;`;
  document.body.appendChild(mounted);
  try {
    mounted.getBoundingClientRect();
    await waitForSvgImages(mounted);
    await svg2pdf(mounted, doc, {
      x: xMm,
      y: yMm,
      width: wMm,
      height: hMm,
    });
  } finally {
    mounted.remove();
  }
}

async function buildTiradaPdf(items, estilo, total, onProgress) {
  const [jsPDF, svg2pdf] = await Promise.all([loadJsPDF(), loadSvg2Pdf()]);
  if (typeof svg2pdf !== 'function') {
    throw new Error('svg2pdf no disponible');
  }
  const grid = getA4QrGrid({
    anchoCm: estilo.tamano_ancho_cm,
    altoCm: estilo.tamano_alto_cm,
  });
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pages = Math.max(1, Math.ceil(total / grid.perPage));

  for (let i = 0; i < items.length; i += 1) {
    const indexOnPage = i % grid.perPage;
    if (i > 0 && indexOnPage === 0) doc.addPage();

    const col = indexOnPage % grid.cols;
    const row = Math.floor(indexOnPage / grid.cols);
    const x = grid.offsetX + col * (grid.cellWMm + GAP_MM);
    const y = grid.offsetY + row * (grid.cellHMm + GAP_MM);

    await addQrSvgToPdf(doc, svg2pdf, items[i].svg, x, y, grid.cellWMm, grid.cellHMm);
    if (onProgress) onProgress(i + 1, total, 'pdf');
  }

  return { doc, pages, perPage: grid.perPage };
}

export async function generateTiradaQrItems(tirada, estiloInput, options = {}, onProgress) {
  const estilo = normalizeQrEstilo(estiloInput || loadQrEstilo());
  const logoDataUrl =
    estilo.mostrar_logo === false ? null : await loadLogoDataUrl();
  const total = resolveCantidad(options);
  const items = [];

  for (let seq = 1; seq <= total; seq += 1) {
    const id = formatTiradaChapitaId(tirada, seq);
    const qr = QRCode.create(getChapitaPublicUrl(id), {
      errorCorrectionLevel: estilo.complejidad,
    });
    const branded = renderBrandedQrMatrixSvg(qr.modules, logoDataUrl, estilo);
    items.push({ id, svg: branded });
    if (onProgress) onProgress(seq, total, 'generar');
  }

  return { items, estilo, total };
}

export async function downloadTiradaQrZip(tirada, onProgress, estiloInput, options = {}) {
  const { items, total } = await generateTiradaQrItems(tirada, estiloInput, options, onProgress);
  const JSZip = await loadJSZip();
  const zip = new JSZip();
  for (const item of items) {
    zip.file(`identificador_${item.id.replace(/-/g, '_')}.svg`, item.svg);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const first = formatTiradaChapitaId(tirada, 1);
  const last = formatTiradaChapitaId(tirada, total);
  downloadBlob(blob, `identificadores_${first}-${last}.zip`);
  return blob;
}

export async function downloadTiradaQrPdf(tirada, onProgress, estiloInput, options = {}) {
  const { items, estilo, total } = await generateTiradaQrItems(
    tirada,
    estiloInput,
    options,
    (done, all) => onProgress?.(done, all, 'generar')
  );

  const { doc, pages, perPage } = await buildTiradaPdf(items, estilo, total, onProgress);

  const first = formatTiradaChapitaId(tirada, 1);
  const last = formatTiradaChapitaId(tirada, total);
  doc.save(`identificadores_${first}-${last}_A4_${pages}hojas.pdf`);
  return { pages, perPage, total };
}

/**
 * Genera una sola vez los QR y descarga ZIP + PDF A4.
 */
export async function downloadTiradaQrPack(tirada, onProgress, estiloInput, options = {}) {
  const { items, estilo, total } = await generateTiradaQrItems(
    tirada,
    estiloInput,
    options,
    (done, all) => onProgress?.(done, all, 'generar')
  );

  const JSZip = await loadJSZip();
  const zip = new JSZip();
  for (const item of items) {
    zip.file(`identificador_${item.id.replace(/-/g, '_')}.svg`, item.svg);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const first = formatTiradaChapitaId(tirada, 1);
  const last = formatTiradaChapitaId(tirada, total);
  downloadBlob(zipBlob, `identificadores_${first}-${last}.zip`);

  const { doc, pages, perPage } = await buildTiradaPdf(items, estilo, total, onProgress);
  doc.save(`identificadores_${first}-${last}_A4_${pages}hojas.pdf`);
  return {
    total,
    pages,
    perPage,
    tamanoCm: estilo.tamano_cm,
    tamanoAnchoCm: estilo.tamano_ancho_cm,
    tamanoAltoCm: estilo.tamano_alto_cm,
  };
}

export { DEFAULT_QR_ESTILO };
