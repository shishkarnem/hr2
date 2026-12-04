import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import {
  ContractCanvasObject,
  ContractPageSettings,
  DEFAULT_CONTRACT_PAGE_SETTINGS,
} from "./contractMacros";
import { isSafeContractMediaUrl, sanitizeContractHtml } from "./contractSanitizer";
import { FileUploadService } from "@/services/FileUploadService";

export interface ExportContractPdfOptions {
  title: string;
  bodyHtml: string;
  headerHtml?: string;
  footerHtml?: string;
  pageSettings?: Partial<ContractPageSettings> | null;
  canvasObjects?: ContractCanvasObject[];
  filename?: string;
  onProgress?: (pct: number, label?: string) => void;
}

export const A4_WIDTH_PX = 794; // 210mm при 96 DPI
export const A4_HEIGHT_PX = 1123; // 297mm при 96 DPI
export const A4_GAP_PX = 24;
export const A4_PAGE_STEP_PX = A4_HEIGHT_PX + A4_GAP_PX;

const MM_TO_PX = 96 / 25.4;

export function computeA4BodyBoundsPx(settings: Partial<ContractPageSettings> | null | undefined) {
  const s: ContractPageSettings = {
    ...DEFAULT_CONTRACT_PAGE_SETTINGS,
    ...(settings || {}),
    orientation: "portrait",
  };
  const marginTopPx = Math.round(s.marginTopMm * MM_TO_PX);
  const marginBottomPx = Math.round(s.marginBottomMm * MM_TO_PX);
  const headerReservePx = s.showHeader ? Math.round((s.headerTopMm ?? 8) * MM_TO_PX) + 40 : 0;
  const footerReservePx =
    s.showFooter || s.showPageNumbers ? Math.round((s.footerBottomMm ?? 8) * MM_TO_PX) + 34 : 0;

  const bodyTopPx = Math.max(marginTopPx, headerReservePx);
  const bodyBottomPx = Math.max(marginBottomPx, footerReservePx);
  const maxBodyHeightPx = Math.max(240, A4_HEIGHT_PX - bodyTopPx - bodyBottomPx);
  return {
    settings: s,
    bodyTopPx,
    bodyBottomPx,
    maxBodyHeightPx,
    padLeftPx: Math.round(s.marginLeftMm * MM_TO_PX),
    padRightPx: Math.round(s.marginRightMm * MM_TO_PX),
  };
}

export function paginateContractHtmlToPages(
  bodyHtml: string,
  pageSettings?: Partial<ContractPageSettings> | null
): string[] {
  if (typeof document === "undefined") return [sanitizeContractHtml(bodyHtml)];
  const bounds = computeA4BodyBoundsPx(pageSettings);
  const contentWidthPx = A4_WIDTH_PX - bounds.padLeftPx - bounds.padRightPx;

  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-14000px";
  host.style.top = "0";
  host.style.width = `${contentWidthPx}px`;
  host.style.visibility = "hidden";
  host.style.pointerEvents = "none";
  host.style.fontFamily = bounds.settings.defaultFontFamily;
  host.style.fontSize = `${bounds.settings.defaultFontSizePt}pt`;
  host.style.lineHeight = bounds.settings.defaultLineHeight || "1.45";
  host.className = "contract-a4-content";
  host.innerHTML = sanitizeContractHtml(bodyHtml);
  document.body.appendChild(host);

  try {
    const pages: string[][] = [[]];
    let currentH = 0;
    const nodes = Array.from(host.children) as HTMLElement[];

    for (const node of nodes) {
      const isBreak =
        node.getAttribute("data-page-break") === "true" ||
        node.classList.contains("contract-page-break");
      if (isBreak) {
        if (pages[pages.length - 1].length > 0) {
          pages.push([]);
          currentH = 0;
        }
        continue;
      }
      const rect = node.getBoundingClientRect();
      const cs = getComputedStyle(node);
      const mt = parseFloat(cs.marginTop || "0") || 0;
      const mb = parseFloat(cs.marginBottom || "0") || 0;
      const nodeH = Math.ceil(rect.height + mt + mb);

      if (currentH > 0 && currentH + nodeH > bounds.maxBodyHeightPx) {
        pages.push([node.outerHTML]);
        currentH = nodeH;
      } else {
        pages[pages.length - 1].push(node.outerHTML);
        currentH += nodeH;
      }
    }

    const result = pages.map((parts) => parts.join("\n")).filter((s) => s.trim().length > 0);
    return result.length > 0 ? result : [sanitizeContractHtml(bodyHtml) || "<p></p>"];
  } finally {
    host.remove();
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("FileReader error"));
    reader.readAsDataURL(blob);
  });
}

async function inlineImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:") || src.startsWith("blob:")) return;
      try {
        const res = await fetch(src, { mode: "cors", credentials: "omit" });
        if (res.ok) {
          const blob = await res.blob();
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.startsWith("data:image/")) {
            img.setAttribute("src", dataUrl);
          }
        }
      } catch {
        // Fallback: keep src attribute as-is
      }
    })
  );
}

export function sanitizePdfFilename(raw: string, fallback = "Договор.pdf"): string {
  const clean = String(raw || "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, "_")
    .slice(0, 80);
  if (!clean) return fallback;
  return clean.toLowerCase().endsWith(".pdf") ? clean : `${clean}.pdf`;
}

export async function generateContractPdfBlob(
  opts: ExportContractPdfOptions
): Promise<{ blob: Blob; filename: string; pageCount: number }> {
  const settings: ContractPageSettings = {
    ...DEFAULT_CONTRACT_PAGE_SETTINGS,
    ...(opts.pageSettings || {}),
    orientation: "portrait",
  };

  // Всегда стандартный книжный формат А4 (210 × 297 мм)
  const pageWidthMm = 210;
  const pageHeightMm = 297;
  const pageWidthPx = Math.round(pageWidthMm * MM_TO_PX);
  const pageHeightPx = Math.round(pageHeightMm * MM_TO_PX);

  const padTopPx = Math.round(settings.marginTopMm * MM_TO_PX);
  const padRightPx = Math.round(settings.marginRightMm * MM_TO_PX);
  const padBottomPx = Math.round(settings.marginBottomMm * MM_TO_PX);
  const padLeftPx = Math.round(settings.marginLeftMm * MM_TO_PX);
  const headerOffsetPx = Math.round((settings.headerTopMm ?? 8) * MM_TO_PX);
  const footerOffsetPx = Math.round((settings.footerBottomMm ?? 8) * MM_TO_PX);

  const headerReservePx = settings.showHeader ? 42 : 0;
  const footerReservePx = settings.showFooter || settings.showPageNumbers ? 38 : 0;
  const contentWidthPx = pageWidthPx - padLeftPx - padRightPx;
  const maxContentHeightPx = pageHeightPx - padTopPx - padBottomPx - headerReservePx - footerReservePx;

  opts.onProgress?.(10, "Подготавливаем макет A4 и шрифты");

  const offscreen = document.createElement("div");
  offscreen.style.position = "fixed";
  offscreen.style.left = "-14000px";
  offscreen.style.top = "0";
  offscreen.style.width = `${pageWidthPx}px`;
  offscreen.style.zIndex = "-1";
  offscreen.style.pointerEvents = "none";
  offscreen.setAttribute("aria-hidden", "true");
  document.body.appendChild(offscreen);

  try {
    // 1. Сначала измеряем дочерние блоки документа на ширине contentWidthPx
    const measureHost = document.createElement("div");
    measureHost.style.width = `${contentWidthPx}px`;
    measureHost.style.background = "#ffffff";
    measureHost.style.color = "#111827";
    measureHost.style.fontFamily = settings.defaultFontFamily;
    measureHost.style.fontSize = `${settings.defaultFontSizePt}pt`;
    measureHost.style.lineHeight = settings.defaultLineHeight || "1.45";
    measureHost.className = "contract-a4-content";
    measureHost.innerHTML = sanitizeContractHtml(opts.bodyHtml);
    offscreen.appendChild(measureHost);

    const pBottomPt = Number(settings.defaultParagraphMarginBottomPt ?? 6);
    // Стили для таблиц, колонок и абзацев внутри PDF
    const styleEl = document.createElement("style");
    styleEl.textContent = `
      .contract-a4-content { position: relative; isolation: isolate; }
      .contract-a4-content::after { content: ""; display: table; clear: both; }
      .contract-a4-content p { margin: 0 0 ${pBottomPt}pt 0; }
      .contract-a4-content h1 { font-size: 16pt; margin: 10pt 0 6pt 0; font-weight: 700; }
      .contract-a4-content h2 { font-size: 13pt; margin: 10pt 0 6pt 0; font-weight: 700; }
      .contract-a4-content h3 { font-size: 11.5pt; margin: 8pt 0 4pt 0; font-weight: 700; }
      .contract-a4-content ul, .contract-a4-content ol { padding-left: 18pt; margin: 4pt 0 8pt 0; }
      .contract-a4-content table { width: 100%; border-collapse: collapse; margin: 6pt 0; table-layout: fixed; }
      .contract-a4-content td, .contract-a4-content th { border: 1px solid #374151; padding: 5pt 6pt; vertical-align: top; overflow-wrap: anywhere; word-break: break-word; }
      .contract-a4-content td p, .contract-a4-content th p { margin: 0 0 2pt 0; }
      .contract-a4-content td p:last-child, .contract-a4-content th p:last-child { margin-bottom: 0; }
      .contract-a4-content table[data-borderless="true"] td, .contract-a4-content table[data-borderless="true"] th,
      .contract-a4-content table[style*="border: none"] td, .contract-a4-content table[style*="border:none"] td { border: none; }
      .contract-a4-content div[data-columns] { display: grid; gap: 12pt; margin: 6pt 0; }
      .contract-a4-content img { max-width: 100%; }
      .contract-missing-media { display: inline-block; padding: 1pt 4pt; border: 1px dashed #9ca3af; color: #6b7280; font-size: 8.5pt; border-radius: 3px; }
    `;
    offscreen.appendChild(styleEl);

    await inlineImages(measureHost);
    await Promise.all(
      Array.from(measureHost.querySelectorAll("img")).map((img) =>
        typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve()
      )
    );
    if (document.fonts?.ready) {
      await document.fonts.ready.catch(() => {});
    }

    // Разделяем на страницы по явным page-break и высоте
    const nodes = Array.from(measureHost.children) as HTMLElement[];
    const pagesNodes: HTMLElement[][] = [[]];
    let currentH = 0;

    for (const node of nodes) {
      const isBreak =
        node.getAttribute("data-page-break") === "true" ||
        node.classList.contains("contract-page-break");
      if (isBreak) {
        if (pagesNodes[pagesNodes.length - 1].length > 0) {
          pagesNodes.push([]);
          currentH = 0;
        }
        continue;
      }

      const rect = node.getBoundingClientRect();
      const cs = getComputedStyle(node);
      const mt = parseFloat(cs.marginTop || "0") || 0;
      const mb = parseFloat(cs.marginBottom || "0") || 0;
      const nodeH = Math.ceil(rect.height + mt + mb);

      if (currentH > 0 && currentH + nodeH > maxContentHeightPx) {
        pagesNodes.push([node.cloneNode(true) as HTMLElement]);
        currentH = nodeH;
      } else {
        pagesNodes[pagesNodes.length - 1].push(node.cloneNode(true) as HTMLElement);
        currentH += nodeH;
      }
    }

    if (pagesNodes[0].length === 0 && measureHost.innerHTML.trim()) {
      const fallbackDiv = document.createElement("div");
      fallbackDiv.innerHTML = measureHost.innerHTML;
      pagesNodes[0].push(fallbackDiv);
    }

    const totalPages = Math.max(1, pagesNodes.length);
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    pdf.setProperties({
      title: opts.title || "Договор",
      creator: "Робот Рекрутер",
    });

    const safeHeader = sanitizeContractHtml(opts.headerHtml || "");
    const safeFooter = sanitizeContractHtml(opts.footerHtml || "");

    for (let idx = 0; idx < totalPages; idx++) {
      opts.onProgress?.(
        25 + Math.round(((idx + 1) / totalPages) * 65),
        `Рендеринг страницы ${idx + 1} из ${totalPages}`
      );

      const sheet = document.createElement("div");
      sheet.style.position = "relative";
      sheet.style.width = `${pageWidthPx}px`;
      sheet.style.height = `${pageHeightPx}px`;
      sheet.style.background = "#ffffff";
      sheet.style.color = "#111827";
      sheet.style.boxSizing = "border-box";
      sheet.style.padding = `${padTopPx}px ${padRightPx}px ${padBottomPx}px ${padLeftPx}px`;
      sheet.style.fontFamily = settings.defaultFontFamily;
      sheet.style.fontSize = `${settings.defaultFontSizePt}pt`;
      sheet.style.lineHeight = settings.defaultLineHeight || "1.45";
      sheet.style.display = "flex";
      sheet.style.flexDirection = "column";
      sheet.style.overflow = "hidden";

      const suppressFirstPageHeader = Boolean(settings.firstPageDifferentHeader) && idx === 0;
      if (settings.showHeader && !suppressFirstPageHeader && safeHeader.trim()) {
        const hdr = document.createElement("div");
        hdr.style.position = "absolute";
        hdr.style.top = `${Math.min(headerOffsetPx, Math.max(4, padTopPx - 16))}px`;
        hdr.style.left = `${padLeftPx}px`;
        hdr.style.right = `${padRightPx}px`;
        hdr.style.fontSize = "9.5pt";
        hdr.style.color = "#4b5563";
        hdr.style.borderBottom = "1px solid #e5e7eb";
        hdr.style.paddingBottom = "3px";
        hdr.innerHTML = safeHeader;
        await inlineImages(hdr);
        sheet.appendChild(hdr);
      }

      const bodyWrap = document.createElement("div");
      bodyWrap.className = "contract-a4-content";
      bodyWrap.style.flex = "1 1 auto";
      bodyWrap.style.position = "relative";
      for (const child of pagesNodes[idx] || []) {
        bodyWrap.appendChild(child);
      }
      sheet.appendChild(bodyWrap);

      if ((settings.showFooter && safeFooter.trim()) || settings.showPageNumbers) {
        const ftr = document.createElement("div");
        ftr.style.position = "absolute";
        ftr.style.bottom = `${Math.min(footerOffsetPx, Math.max(4, padBottomPx - 14))}px`;
        ftr.style.left = `${padLeftPx}px`;
        ftr.style.right = `${padRightPx}px`;
        ftr.style.borderTop = "1px solid #e5e7eb";
        ftr.style.paddingTop = "3px";
        ftr.style.fontSize = "9pt";
        ftr.style.color = "#4b5563";
        ftr.style.display = "flex";
        ftr.style.justifyContent = "space-between";
        ftr.style.alignItems = "center";
        ftr.style.gap = "12px";

        const leftFtr = document.createElement("div");
        leftFtr.style.flex = "1 1 auto";
        leftFtr.innerHTML = settings.showFooter ? safeFooter : "";
        await inlineImages(leftFtr);
        ftr.appendChild(leftFtr);

        if (settings.showPageNumbers) {
          const numEl = document.createElement("div");
          numEl.style.whiteSpace = "nowrap";
          numEl.textContent = `Стр. ${idx + 1} из ${totalPages}`;
          ftr.appendChild(numEl);
        }

        sheet.appendChild(ftr);
      }

      // Впечатываем печатный слой (печати и подписи), размещённый на канве поверх нужного листа А4
      const pageStartY = idx * A4_PAGE_STEP_PX;
      const pageEndY = pageStartY + A4_HEIGHT_PX;
      const printObjects = (opts.canvasObjects || []).filter(
        (obj) =>
          obj.layerType === "print" &&
          obj.type === "stamp" &&
          isSafeContractMediaUrl(obj.imageUrl) &&
          ((idx === 0 && obj.y < pageEndY) || (obj.y >= pageStartY && obj.y < pageEndY))
      );
      if (printObjects.length > 0) {
        const overlay = document.createElement("div");
        overlay.style.position = "absolute";
        overlay.style.inset = "0";
        overlay.style.pointerEvents = "none";
        overlay.style.zIndex = "5";
        for (const stamp of printObjects) {
          const img = document.createElement("img");
          img.src = stamp.imageUrl!;
          img.style.position = "absolute";
          img.style.left = `${stamp.x}px`;
          img.style.top = `${Math.max(0, stamp.y - pageStartY)}px`;
          img.style.width = `${stamp.width || 140}px`;
          img.style.height = stamp.height ? `${stamp.height}px` : "auto";
          if (stamp.rotation) {
            img.style.transform = `rotate(${stamp.rotation}deg)`;
            img.style.transformOrigin = "top left";
          }
          overlay.appendChild(img);
        }
        await inlineImages(overlay);
        sheet.appendChild(overlay);
      }

      offscreen.appendChild(sheet);
      const canvas = await html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        logging: false,
      });
      offscreen.removeChild(sheet);

      const imgData = canvas.toDataURL("image/jpeg", 0.94);
      if (idx > 0) pdf.addPage("a4", "portrait");
      pdf.addImage(imgData, "JPEG", 0, 0, pageWidthMm, pageHeightMm, undefined, "FAST");
    }

    opts.onProgress?.(95, "Упаковываем PDF");
    const blob = pdf.output("blob");
    const filename = sanitizePdfFilename(opts.filename || opts.title || "Договор");
    return { blob, filename, pageCount: totalPages };
  } finally {
    offscreen.remove();
  }
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function generateAndUploadContractPdf(
  opts: ExportContractPdfOptions & { ownerId?: string; description?: string; downloadLocally?: boolean }
): Promise<{ url: string; original_url: string; filename: string; pageCount: number }> {
  const { blob, filename, pageCount } = await generateContractPdfBlob(opts);
  if (opts.downloadLocally) {
    downloadPdfBlob(blob, filename);
  }
  const file = new File([blob], filename, { type: "application/pdf" });
  const uploaded = await FileUploadService.uploadFileResult(file, {
    custom_name: filename,
    owner_id: opts.ownerId,
    description: opts.description || `Договор: ${opts.title}`,
  });
  return {
    url: uploaded.original_url || uploaded.url,
    original_url: uploaded.original_url || uploaded.url,
    filename,
    pageCount,
  };
}
