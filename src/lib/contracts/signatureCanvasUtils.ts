export const CONTRACT_MM_TO_PX = 96 / 25.4;

export function mmToPx(mm: number): number {
  return Math.max(1, Math.round(mm * CONTRACT_MM_TO_PX));
}

export function pxToMm(px: number): number {
  return Math.round((px / CONTRACT_MM_TO_PX) * 10) / 10;
}

export interface CropRectPct {
  left: number; // 0..95
  top: number; // 0..95
  right: number; // 5..100
  bottom: number; // 5..100
}

export const FULL_CROP_RECT: CropRectPct = {
  left: 0,
  top: 0,
  right: 100,
  bottom: 100,
};

export interface PhysicalSizePreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  kind: "seal" | "signature";
}

export const SEAL_SIZE_PRESETS_MM: PhysicalSizePreset[] = [
  { id: "seal_38", label: "Печать 38×38 мм", widthMm: 38, heightMm: 38, kind: "seal" },
  { id: "seal_40", label: "Печать 40×40 мм (ГОСТ)", widthMm: 40, heightMm: 40, kind: "seal" },
  { id: "seal_42", label: "Печать 42×42 мм", widthMm: 42, heightMm: 42, kind: "seal" },
  { id: "seal_rect", label: "Штамп 55×25 мм", widthMm: 55, heightMm: 25, kind: "seal" },
];

export const SIGNATURE_SIZE_PRESETS_MM: PhysicalSizePreset[] = [
  { id: "sig_compact", label: "Компактная 42×18 мм", widthMm: 42, heightMm: 18, kind: "signature" },
  { id: "sig_std", label: "Стандарт 55×24 мм", widthMm: 55, heightMm: 24, kind: "signature" },
  { id: "sig_wide", label: "Крупная 70×28 мм", widthMm: 70, heightMm: 28, kind: "signature" },
];

export function renderScanToCanvas(
  img: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  opts: {
    removeWhiteBg: boolean;
    bgThreshold: number;
    boostBlueInk: boolean;
    rotationDeg: number;
  }
): { width: number; height: number } {
  const maxDim = 960;
  const rad = (opts.rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const rotW = natW * cos + natH * sin;
  const rotH = natW * sin + natH * cos;
  const scale = Math.min(1, maxDim / Math.max(rotW, rotH));

  const outW = Math.max(1, Math.round(rotW * scale));
  const outH = Math.max(1, Math.round(rotH * scale));

  targetCanvas.width = outW;
  targetCanvas.height = outH;
  const ctx = targetCanvas.getContext("2d");
  if (!ctx) return { width: outW, height: outH };

  ctx.clearRect(0, 0, outW, outH);
  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -(natW * scale) / 2, -(natH * scale) / 2, natW * scale, natH * scale);
  ctx.restore();

  if (opts.removeWhiteBg || opts.boostBlueInk) {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const d = imgData.data;
    const thr = opts.bgThreshold;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (opts.removeWhiteBg) {
        if (lum >= thr && maxC - minC < 42) {
          d[i + 3] = 0;
          continue;
        } else if (lum >= thr - 32 && maxC - minC < 40) {
          const ratio = (thr - lum) / 32;
          d[i + 3] = Math.round(d[i + 3] * Math.max(0, Math.min(1, ratio)));
        }
      }

      if (opts.boostBlueInk && d[i + 3] > 20) {
        // Усиливаем контраст синих/фиолетовых/тёмных чернил печати и подписи
        if (b > r + 15) {
          r = Math.max(10, Math.round(r * 0.72));
          g = Math.max(20, Math.round(g * 0.78));
          b = Math.min(245, Math.round(b * 1.12));
        } else if (lum < thr - 15) {
          r = Math.max(0, Math.round(r * 0.82));
          g = Math.max(0, Math.round(g * 0.82));
          b = Math.max(0, Math.round(b * 0.86));
        }
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
        d[i + 3] = Math.min(255, Math.round(d[i + 3] * 1.15));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return { width: outW, height: outH };
}

export function autoTrimTransparentCanvas(source: HTMLCanvasElement, padding = 10): HTMLCanvasElement {
  const ctx = source.getContext("2d");
  if (!ctx) return source;
  const { width, height } = source;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return source;
  }

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const out = document.createElement("canvas");
  out.width = Math.max(1, cropW);
  out.height = Math.max(1, cropH);
  const outCtx = out.getContext("2d");
  if (outCtx) {
    outCtx.clearRect(0, 0, out.width, out.height);
    outCtx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return out;
}

export function cropAndPrepareExportCanvas(
  source: HTMLCanvasElement,
  cropPct: CropRectPct,
  autoTrim = true
): HTMLCanvasElement {
  const sw = Math.max(1, source.width);
  const sh = Math.max(1, source.height);

  const x0 = Math.max(0, Math.min(sw - 2, Math.round((cropPct.left / 100) * sw)));
  const y0 = Math.max(0, Math.min(sh - 2, Math.round((cropPct.top / 100) * sh)));
  const x1 = Math.max(x0 + 2, Math.min(sw, Math.round((cropPct.right / 100) * sw)));
  const y1 = Math.max(y0 + 2, Math.min(sh, Math.round((cropPct.bottom / 100) * sh)));

  const cw = Math.max(2, x1 - x0);
  const ch = Math.max(2, y1 - y0);

  const cropped = document.createElement("canvas");
  cropped.width = cw;
  cropped.height = ch;
  const ctx = cropped.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(source, x0, y0, cw, ch, 0, 0, cw, ch);
  }

  return autoTrim ? autoTrimTransparentCanvas(cropped, 10) : cropped;
}
