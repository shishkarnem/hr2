import JSZip from "jszip";
import { escapeContractHtml } from "../../../src/lib/contracts/contractSanitizer";

export interface DocxImageMeta {
  idx: number;
  embedId: string;
  isAnchor: boolean;
  behindDoc: boolean;
  wrapType: "inline" | "wrapNone" | "wrapSquare" | "wrapTight" | "wrapTopAndBottom" | "wrapThrough";
  relH: string;
  relV: string;
  posXpx: number;
  posYpx: number;
  widthPx: number;
  heightPx: number;
  inTableCell: boolean;
}

export interface DocxCellMeta {
  colspan: number;
  backgroundColor?: string;
  verticalAlign?: "top" | "middle" | "bottom";
  textAlign?: "left" | "center" | "right" | "justify";
}

export interface DocxTableMeta {
  borderless: boolean;
  hasExplicitHeaderRow: boolean;
  colWidthsPx: number[];
  rows: Array<{ cells: DocxCellMeta[] }>;
}

export interface ExtractedRegionAsset {
  url: string;
  title: string;
  widthPx: number;
  heightPx: number;
}

const EMU_PER_PX = 9525; // 914400 EMU/inch / 96 px/inch
const A4_CONTENT_WIDTH_PX = 654; // ~173mm at 96 DPI

function emuToPx(emu: number): number {
  if (!Number.isFinite(emu)) return 0;
  return Math.round(emu / EMU_PER_PX);
}

function twipsToPx(twips: number): number {
  if (!Number.isFinite(twips) || twips <= 0) return 0;
  return Math.round(twips / 15);
}

function stripFallbackBlocks(xml: string): string {
  return xml
    .replace(
      /<mc:AlternateContent>\s*<mc:Choice\b[^>]*>([\s\S]*?)<\/mc:Choice>\s*(?:<mc:Fallback>([\s\S]*?)<\/mc:Fallback>\s*)?<\/mc:AlternateContent>/g,
      (_m, choiceInner: string, fallbackInner?: string) => {
        if (choiceInner.includes("<pic:pic")) return choiceInner;
        if (fallbackInner && fallbackInner.includes("<pic:pic")) return fallbackInner;
        return choiceInner;
      }
    )
    .replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "");
}

function computeIsBorderlessTable(tblXml: string): boolean {
  const tblPr = tblXml.match(/<w:tblPr>[\s\S]*?<\/w:tblPr>/)?.[0] || "";
  const borders = tblPr.match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/)?.[0] || "";
  const hasTblBorder = /w:val="(?!none|nil)[^"]+"/i.test(borders);
  if (hasTblBorder) return false;

  const hasCellBorder = /<w:tcBorders>[\s\S]*?w:val="(?!none|nil)[^"]+"/i.test(tblXml);
  if (hasCellBorder) return false;

  if (borders.length > 0) return true;
  return false;
}

function extractTableMeta(tblXml: string): DocxTableMeta {
  const borderless = computeIsBorderlessTable(tblXml);
  const withoutGridChange = tblXml.replace(/<w:tblGridChange\b[\s\S]*?<\/w:tblGridChange>/g, "");
  const firstGrid = withoutGridChange.match(/<w:tblGrid\b[\s\S]*?<\/w:tblGrid>/)?.[0] || "";
  const rawCols = Array.from(firstGrid.matchAll(/<w:gridCol\b[^>]*w:w="(\d+)"/g)).map((m) =>
    twipsToPx(Number(m[1]))
  );
  const sumW = rawCols.reduce((a, b) => a + b, 0);
  const colWidthsPx =
    rawCols.length > 0 && sumW > 0
      ? rawCols.map((w) => Math.max(36, Math.round((w / sumW) * A4_CONTENT_WIDTH_PX)))
      : [];

  const rowsXml = Array.from(tblXml.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)).map((m) => m[0]);
  let hasExplicitHeaderRow = false;

  const rows: Array<{ cells: DocxCellMeta[] }> = [];
  const vMergeOccupied: boolean[] = [];

  rowsXml.forEach((trXml, rIdx) => {
    if (rIdx === 0) {
      const trPr = trXml.match(/<w:trPr>[\s\S]*?<\/w:trPr>/)?.[0] || "";
      if (/<w:tblHeader(?:\s+w:val="(?:1|true|on)")?\s*\/>/i.test(trPr)) {
        hasExplicitHeaderRow = true;
      }
    }
    const tcs = Array.from(trXml.matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)).map((m) => m[0]);
    const cells: DocxCellMeta[] = [];
    let colCursor = 0;

    for (const tcXml of tcs) {
      const tcPr = tcXml.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/)?.[0] || "";
      const spanMatch = tcPr.match(/<w:gridSpan\b[^>]*w:val="(\d+)"/);
      const colspan = spanMatch ? Math.max(1, Number(spanMatch[1])) : 1;

      const hasVMerge = /<w:vMerge\b/i.test(tcPr);
      const isVMergeRestart = /<w:vMerge\b[^>]*w:val="restart"/i.test(tcPr);

      if (hasVMerge && !isVMergeRestart && vMergeOccupied[colCursor]) {
        // Continuation cell is omitted by Mammoth in generated HTML <tr>
        colCursor += colspan;
        continue;
      }

      if (isVMergeRestart) {
        for (let k = 0; k < colspan; k++) vMergeOccupied[colCursor + k] = true;
      } else {
        for (let k = 0; k < colspan; k++) vMergeOccupied[colCursor + k] = false;
      }
      colCursor += colspan;

      const fillMatch = tcPr.match(/<w:shd\b[^>]*w:fill="([0-9A-Fa-f]{6})"/);
      const fillHex = fillMatch ? `#${fillMatch[1]}` : undefined;
      const backgroundColor =
        fillHex && fillHex.toLowerCase() !== "#ffffff" && fillHex.toLowerCase() !== "#auto"
          ? fillHex
          : undefined;

      const vAlignRaw = tcPr.match(/<w:vAlign\b[^>]*w:val="([^"]+)"/)?.[1];
      const verticalAlign =
        vAlignRaw === "center"
          ? "middle"
          : vAlignRaw === "bottom"
          ? "bottom"
          : vAlignRaw === "top"
          ? "top"
          : undefined;

      const jcRaw = tcXml.match(/<w:jc\b[^>]*w:val="([^"]+)"/)?.[1];
      const textAlign =
        jcRaw === "center"
          ? "center"
          : jcRaw === "right" || jcRaw === "end"
          ? "right"
          : jcRaw === "both"
          ? "justify"
          : undefined;

      cells.push({ colspan, backgroundColor, verticalAlign, textAlign });
    }
    rows.push({ cells });
  });

  return { borderless, hasExplicitHeaderRow, colWidthsPx, rows };
}

interface NumberingLevelDef {
  fmt: string;
  lvlText: string;
  start: number;
}

function formatCounterValue(n: number, fmt: string): string {
  if (fmt === "lowerLetter") {
    const idx = Math.max(0, (n - 1) % 26);
    return String.fromCharCode(97 + idx);
  }
  if (fmt === "upperLetter") {
    const idx = Math.max(0, (n - 1) % 26);
    return String.fromCharCode(65 + idx);
  }
  if (fmt === "lowerRoman" || fmt === "upperRoman") {
    const map: Array<[number, string]> = [
      [10, "x"],
      [9, "ix"],
      [5, "v"],
      [4, "iv"],
      [1, "i"],
    ];
    let v = Math.max(1, n);
    let out = "";
    for (const [k, sym] of map) {
      while (v >= k) {
        out += sym;
        v -= k;
      }
    }
    return fmt === "upperRoman" ? out.toUpperCase() : out;
  }
  return String(n);
}

function parseNumberingDefinitions(numXml: string): {
  numToAbs: Map<string, string>;
  absLevels: Map<string, Map<number, NumberingLevelDef>>;
} {
  const numToAbs = new Map<string, string>();
  const absLevels = new Map<string, Map<number, NumberingLevelDef>>();
  if (!numXml) return { numToAbs, absLevels };

  for (const m of numXml.matchAll(
    /<w:num\b[^>]*w:numId="(\d+)"[^>]*>[\s\S]*?<w:abstractNumId\b[^>]*w:val="(\d+)"/g
  )) {
    numToAbs.set(m[1], m[2]);
  }

  for (const a of numXml.matchAll(
    /<w:abstractNum\b[^>]*w:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g
  )) {
    const lvlMap = new Map<number, NumberingLevelDef>();
    for (const l of a[2].matchAll(/<w:lvl\b[^>]*w:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      const ilvl = Number(l[1]);
      const fmt = l[2].match(/<w:numFmt\b[^>]*w:val="([^"]+)"/)?.[1] || "decimal";
      const lvlText = l[2].match(/<w:lvlText\b[^>]*w:val="([^"]*)"/)?.[1] || "%1.";
      const start = Number(l[2].match(/<w:start\b[^>]*w:val="(\d+)"/)?.[1] || "1");
      lvlMap.set(ilvl, { fmt, lvlText, start: Number.isFinite(start) ? start : 1 });
    }
    absLevels.set(a[1], lvlMap);
  }

  return { numToAbs, absLevels };
}

function materializeLegalOutlineNumbering(docXml: string, numXml?: string): string {
  if (!numXml) return docXml;
  const { numToAbs, absLevels } = parseNumberingDefinitions(numXml);
  if (numToAbs.size === 0) return docXml;

  // Identify abstractNums that use hierarchical legal numbering (%1.%2. etc.) or start > 1 on level 0
  const outlineAbsIds = new Set<string>();
  for (const [absId, lvls] of absLevels.entries()) {
    const l0 = lvls.get(0);
    const l1 = lvls.get(1);
    const hasMulti = l1 && l1.lvlText.includes("%1") && l1.lvlText.includes("%2");
    const hasCustomStart = l0 && l0.fmt !== "bullet" && l0.start > 1;
    if (hasMulti || hasCustomStart) {
      outlineAbsIds.add(absId);
    }
  }
  if (outlineAbsIds.size === 0) return docXml;

  const counters = new Map<string, number[]>();

  return docXml.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (pXml) => {
    const numId = pXml.match(/<w:numId\b[^>]*w:val="(\d+)"/)?.[1];
    if (!numId || numId === "0") return pXml;
    const absId = numToAbs.get(numId);
    if (!absId || !outlineAbsIds.has(absId)) return pXml;

    const ilvl = Number(pXml.match(/<w:ilvl\b[^>]*w:val="(\d+)"/)?.[1] || "0");
    const lvlDef = absLevels.get(absId)?.get(ilvl);
    if (!lvlDef || lvlDef.fmt === "bullet") return pXml;

    let arr = counters.get(absId);
    if (!arr) {
      arr = new Array(9).fill(0);
      counters.set(absId, arr);
    }
    if (arr[ilvl] === 0) {
      arr[ilvl] = lvlDef.start;
    } else {
      arr[ilvl] += 1;
    }
    // Reset deeper levels
    for (let k = ilvl + 1; k < arr.length; k++) arr[k] = 0;
    // Ensure parent levels are initialized if jumping straight to sub-level
    for (let p = 0; p < ilvl; p++) {
      if (arr[p] === 0) arr[p] = absLevels.get(absId)?.get(p)?.start || 1;
    }

    const prefix = lvlDef.lvlText.replace(/%(\d+)/g, (_m, dStr: string) => {
      const lvlIdx = Math.max(0, Number(dStr) - 1);
      const val = arr![lvlIdx] || 1;
      const fmt = absLevels.get(absId)?.get(lvlIdx)?.fmt || "decimal";
      return formatCounterValue(val, fmt);
    });

    // Avoid duplicating prefix if text already starts with the same number (e.g. "1. Предмет")
    const plainStart = Array.from(pXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g))
      .map((m) => m[1])
      .join("")
      .trim();

    let nextP = pXml.replace(/<w:numPr>[\s\S]*?<\/w:numPr>/g, "");
    if (!plainStart || plainStart.startsWith(prefix)) return nextP;

    const isHeading = /<w:pStyle\b[^>]*w:val="Heading/i.test(nextP);
    const boldTag = isHeading ? "<w:b/>" : "";
    const prefixRun = `<w:r><w:rPr>${boldTag}</w:rPr><w:t xml:space="preserve">${prefix} </w:t></w:r>`;

    if (nextP.includes("</w:pPr>")) {
      nextP = nextP.replace("</w:pPr>", `</w:pPr>${prefixRun}`);
    } else {
      nextP = nextP.replace(/^(<w:p\b[^>]*>)/, `$1${prefixRun}`);
    }
    return nextP;
  });
}

export function preprocessDocxXmlForImport(
  docXml: string,
  docRels: Record<string, string>,
  resolveShaByTarget: (normTarget: string) => string | undefined,
  numberingXml?: string
): {
  cleanedDocXml: string;
  imageMetas: DocxImageMeta[];
  tableMetas: DocxTableMeta[];
} {
  let working = stripFallbackBlocks(docXml);

  // 1. Fix Google Docs <w:tblHeader w:val="0"/> bug so Mammoth doesn't convert all rows to <thead><th>
  working = working.replace(/<w:tblHeader\b[^>]*w:val="(?:0|false|off)"[^>]*\/?>/gi, "");

  // 2. Materialize multi-level legal outline numbering (1., 1.1., 2.1.1., 11.) so Mammoth/TipTap never reset counts
  working = materializeLegalOutlineNumbering(working, numberingXml);

  // 3. Collect table metadata in document order before Mammoth processes XML
  const tableMetas: DocxTableMeta[] = Array.from(
    working.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>/g)
  ).map((m) => extractTableMeta(m[0]));

  // 4. Analyze all <w:drawing> occurrences and count duplicates + positions
  interface RawDrawingInfo {
    fullMatch: string;
    embedId: string;
    shaKey: string;
    isAnchor: boolean;
    behindDoc: boolean;
    wrapType: DocxImageMeta["wrapType"];
    relH: string;
    relV: string;
    posXpx: number;
    posYpx: number;
    widthPx: number;
    heightPx: number;
    inTableCell: boolean;
    paraTextLen: number;
  }

  const rawDrawings: RawDrawingInfo[] = [];
  const shaCounts = new Map<string, number>();

  const pRegex = /<w:p\b[\s\S]*?<\/w:p>/g;
  let pm: RegExpExecArray | null;
  while ((pm = pRegex.exec(working)) !== null) {
    const pXml = pm[0];
    if (!pXml.includes("<w:drawing>")) continue;
    const prefix = working.slice(0, pm.index);
    const tblOpenCount = (prefix.match(/<w:tbl\b/g) || []).length;
    const tblCloseCount = (prefix.match(/<\/w:tbl>/g) || []).length;
    const inTableCell = tblOpenCount > tblCloseCount;

    const paraText = Array.from(pXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g))
      .map((t) => t[1])
      .join("")
      .trim();

    const drwRegex = /<w:drawing>[\s\S]*?<\/w:drawing>/g;
    let dm: RegExpExecArray | null;
    while ((dm = drwRegex.exec(pXml)) !== null) {
      const d = dm[0];
      const emb = d.match(/r:embed="([^"]+)"/)?.[1] || "";
      const target = emb ? docRels[emb] || "" : "";
      const norm = target
        ? target.startsWith("word/")
          ? target
          : `word/${target.replace(/^(\.\.\/)+/, "")}`
        : emb;
      const shaKey = (norm && resolveShaByTarget(norm)) || emb || "unknown";
      shaCounts.set(shaKey, (shaCounts.get(shaKey) || 0) + 1);

      const isAnchor = d.includes("<wp:anchor");
      const behindDoc = /<wp:anchor\b[^>]*behindDoc="1"/i.test(d);
      const wrapMatch = d.match(/<wp:(wrapNone|wrapSquare|wrapTight|wrapTopAndBottom|wrapThrough)/);
      const wrapType = isAnchor
        ? ((wrapMatch?.[1] as DocxImageMeta["wrapType"]) || "wrapNone")
        : "inline";

      const posHMatch = d.match(
        /<wp:positionH\b[^>]*relativeFrom="([^"]+)"[^>]*>[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>/
      );
      const posVMatch = d.match(
        /<wp:positionV\b[^>]*relativeFrom="([^"]+)"[^>]*>[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>/
      );
      const extMatch =
        d.match(/<wp:extent\b[^>]*cx="(\d+)"[^>]*cy="(\d+)"/) ||
        d.match(/<wp:extent\b[^>]*cy="(\d+)"[^>]*cx="(\d+)"/);

      const isFlippedAttrs =
        extMatch && /<wp:extent\b[^>]*cy="/.test(extMatch[0]) && extMatch[0].indexOf("cy=") < extMatch[0].indexOf("cx=");
      const cxRaw = extMatch ? Number(isFlippedAttrs ? extMatch[2] : extMatch[1]) : 1440000;
      const cyRaw = extMatch ? Number(isFlippedAttrs ? extMatch[1] : extMatch[2]) : 960000;

      rawDrawings.push({
        fullMatch: d,
        embedId: emb,
        shaKey,
        isAnchor,
        behindDoc,
        wrapType,
        relH: posHMatch?.[1] || "column",
        relV: posVMatch?.[1] || "paragraph",
        posXpx: posHMatch ? emuToPx(Number(posHMatch[2])) : 0,
        posYpx: posVMatch ? emuToPx(Number(posVMatch[2])) : 0,
        widthPx: Math.max(1, emuToPx(cxRaw)),
        heightPx: Math.max(1, emuToPx(cyRaw)),
        inTableCell,
        paraTextLen: paraText.length,
      });
    }
  }

  // 5. Strip repeating per-page anchored watermarks/stamps (count >= 4) and tiny 1px spacers,
  //    tagging remaining drawings with [[DOCX_IMG_META:n]] so scale/wrap/position are preserved.
  const imageMetas: DocxImageMeta[] = [];
  let drawingCursor = 0;

  working = working.replace(/<w:p\b[\s\S]*?<\/w:p>/g, (pXml) => {
    if (!pXml.includes("<w:drawing>")) return pXml;
    return pXml.replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, (dXml) => {
      const info = rawDrawings[drawingCursor++];
      if (!info) return dXml;

      const count = shaCounts.get(info.shaKey) || 1;
      const isBottomMarginStamp = info.paraTextLen > 0 || info.posYpx >= 780;
      const isRepeatingPageDecoration = info.isAnchor && count >= 4 && !info.inTableCell && isBottomMarginStamp;
      const isTinySpacer = info.widthPx <= 4 || info.heightPx <= 4;

      if (isRepeatingPageDecoration || isTinySpacer) {
        return "";
      }

      const metaIdx = imageMetas.length;
      imageMetas.push({
        idx: metaIdx,
        embedId: info.embedId,
        isAnchor: info.isAnchor,
        behindDoc: info.behindDoc,
        wrapType: info.wrapType,
        relH: info.relH,
        relV: info.relV,
        posXpx: info.posXpx,
        posYpx: info.posYpx,
        widthPx: info.widthPx,
        heightPx: info.heightPx,
        inTableCell: info.inTableCell,
      });

      return `<w:t>[[DOCX_IMG_META:${metaIdx}]]</w:t></w:r><w:r>${dXml}`;
    });
  });

  working = working.replace(/<w:br\b[^>]*w:type="page"[^>]*\/?>/gi, "<w:t>[[CONTRACT_PAGE_BREAK]]</w:t>");

  return { cleanedDocXml: working, imageMetas, tableMetas };
}

function buildEnrichedImgAttributes(meta: DocxImageMeta): {
  displayMode: string;
  align: string;
  posX: number;
  posY: number;
  style: string;
} {
  const w = Math.min(720, Math.max(16, meta.widthPx));
  const h = Math.min(720, Math.max(12, meta.heightPx));
  let displayMode = "inline";
  let align = "inline";
  let posX = 0;
  let posY = 0;

  if (meta.isAnchor) {
    if (meta.wrapType === "wrapSquare" || meta.wrapType === "wrapTight") {
      displayMode = meta.posXpx >= 220 ? "wrap-right" : "wrap-left";
    } else if (meta.wrapType === "wrapTopAndBottom") {
      displayMode = "break-text";
      align = meta.posXpx >= 260 ? "right" : meta.posXpx >= 120 ? "center" : "left";
    } else if (meta.inTableCell || meta.relV === "page" || meta.relV === "paragraph" || meta.relV === "line") {
      // Keep anchored images inside their true paragraph/cell flow so they stay on their actual page
      if (meta.inTableCell) {
        displayMode = "inline";
      } else if (meta.posXpx >= 280) {
        displayMode = "wrap-right";
      } else if (meta.posXpx >= 120) {
        displayMode = "break-text";
        align = "center";
      } else {
        displayMode = "inline";
      }
    } else if (meta.behindDoc) {
      displayMode = "behind-text";
      posX = Math.max(0, Math.min(680, meta.posXpx));
      posY = Math.max(0, Math.min(900, meta.posYpx));
    } else {
      displayMode = "in-front";
      posX = Math.max(0, Math.min(680, meta.posXpx));
      posY = Math.max(0, Math.min(900, meta.posYpx));
    }
  }

  const styleParts = [`width:${w}px`, `height:${h}px`, `object-fit:contain`, `background:transparent`];
  if (displayMode === "wrap-left") styleParts.push("float:left", "margin:2px 14px 8px 0");
  else if (displayMode === "wrap-right") styleParts.push("float:right", "margin:2px 0 8px 14px");
  else if (displayMode === "break-text") {
    styleParts.push("display:block", "clear:both");
    if (align === "center") styleParts.push("margin:8px auto");
    else if (align === "right") styleParts.push("margin:8px 0 8px auto");
    else styleParts.push("margin:8px auto 8px 0");
  } else if (displayMode === "behind-text") {
    styleParts.push(`position:absolute`, `left:${posX}px`, `top:${posY}px`, `z-index:-1`);
  } else if (displayMode === "in-front") {
    styleParts.push(`position:absolute`, `left:${posX}px`, `top:${posY}px`, `z-index:25`);
  } else {
    styleParts.push("display:inline-block", "vertical-align:middle");
  }

  return { displayMode, align, posX, posY, style: `${styleParts.join(";")};` };
}

function enrichSingleTableHtml(tableHtml: string, meta?: DocxTableMeta): string {
  let out = tableHtml;

  const hasRealHeader = Boolean(meta?.hasExplicitHeaderRow);
  const trMatches = Array.from(out.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi));
  if (trMatches.length > 0) {
    // Fallback column widths when DOCX tblGrid is missing
    let colWidthsPx = meta?.colWidthsPx && meta.colWidthsPx.length > 0 ? meta.colWidthsPx : [];
    if (colWidthsPx.length === 0) {
      let maxCols = 0;
      for (const rm of trMatches) {
        let count = 0;
        for (const cm of rm[0].matchAll(/<(?:td|th)\b([^>]*)>/gi)) {
          const cs = cm[1].match(/colspan=["'](\d+)["']/i);
          count += cs ? Math.max(1, Number(cs[1])) : 1;
        }
        if (count > maxCols) maxCols = count;
      }
      if (maxCols > 0) {
        const each = Math.max(48, Math.round(A4_CONTENT_WIDTH_PX / maxCols));
        colWidthsPx = Array.from({ length: maxCols }, () => each);
      }
    }

    const rowspanRemaining: number[] = [];
    const newRows = trMatches.map((m, rIdx) => {
      let tr = m[0];
      const useTh = hasRealHeader && rIdx === 0;
      if (!useTh) {
        tr = tr.replace(/<th(\b[^>]*)>/gi, "<td$1>").replace(/<\/th>/gi, "</td>");
      }

      const rowMeta = meta?.rows?.[rIdx];
      let cellIdx = 0;
      let gridColCursor = 0;
      tr = tr.replace(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (_cm, tag: string, attrs: string, inner: string) => {
        while ((rowspanRemaining[gridColCursor] || 0) > 0) {
          gridColCursor += 1;
        }
        const cMeta = rowMeta?.cells?.[cellIdx++];
        const colspanMatch = attrs.match(/colspan=["'](\d+)["']/i);
        const colspan = colspanMatch ? Math.max(1, Number(colspanMatch[1])) : cMeta?.colspan || 1;
        const rowspanMatch = attrs.match(/rowspan=["'](\d+)["']/i);
        const rowspan = rowspanMatch ? Math.max(1, Number(rowspanMatch[1])) : 1;

        let colwidthAttr = "";
        if (colWidthsPx.length > 0) {
          const widths: number[] = [];
          for (let k = 0; k < colspan; k++) {
            const w = colWidthsPx[gridColCursor + k];
            if (w) widths.push(w);
          }
          if (widths.length > 0) {
            colwidthAttr = ` colwidth="${widths.join(",")}"`;
          }
        }
        if (rowspan > 1) {
          for (let k = 0; k < colspan; k++) {
            rowspanRemaining[gridColCursor + k] = Math.max(rowspanRemaining[gridColCursor + k] || 0, rowspan);
          }
        }
        gridColCursor += colspan;

        const styles: string[] = [];
        if (cMeta?.backgroundColor) styles.push(`background-color: ${cMeta.backgroundColor}`);
        if (cMeta?.verticalAlign) styles.push(`vertical-align: ${cMeta.verticalAlign}`);
        if (cMeta?.textAlign) styles.push(`text-align: ${cMeta.textAlign}`);

        let nextAttrs = attrs.replace(/\s+colwidth=["'][^"']*["']/gi, "");
        if (colwidthAttr) {
          nextAttrs += colwidthAttr;
        }
        if (styles.length > 0) {
          if (/style=["']/i.test(nextAttrs)) {
            nextAttrs = nextAttrs.replace(/style=(["'])([\s\S]*?)\1/i, (_s, q, val) => {
              return `style=${q}${val}; ${styles.join("; ")}${q}`;
            });
          } else {
            nextAttrs += ` style="${styles.join("; ")}"`;
          }
        }

        const safeInner = inner.trim() ? inner : "<p></p>";
        return `<${tag}${nextAttrs}>${safeInner}</${tag}>`;
      });

      for (let i = 0; i < rowspanRemaining.length; i++) {
        if (rowspanRemaining[i] > 0) rowspanRemaining[i] -= 1;
      }
      return tr;
    });

    const colgroup =
      colWidthsPx.length > 0
        ? `<colgroup>${colWidthsPx.map((w) => `<col width="${w}" style="width: ${w}px;" />`).join("")}</colgroup>`
        : "";

    const bodyHtml =
      hasRealHeader && newRows.length > 1
        ? `<thead>${newRows[0]}</thead><tbody>${newRows.slice(1).join("")}</tbody>`
        : `<tbody>${newRows.join("")}</tbody>`;

    const tableOpenAttrs = meta?.borderless
      ? ` data-borderless="true" style="width: 100%; border: none;"`
      : ` style="width: 100%;"`;

    out = `<table${tableOpenAttrs}>${colgroup}${bodyHtml}</table>`;
  }

  return out;
}

export function normalizeSplitMacroTokensInHtml(html: string): string {
  let out = String(html || "");
  // 1. Merge split inline formatting tags inside {{ ... }} (e.g. {{<strong>company.inn</strong>}})
  out = out.replace(/\{\{((?:(?!\}\})[\s\S]){1,140})\}\}/g, (full, inner: string) => {
    const plain = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (/^[a-z0-9_.]+$/i.test(plain)) {
      return `{{${plain}}}`;
    }
    return full;
  });
  // 2. Merge split inline tags right around braces: <strong>{{</strong>company.inn}} or {{company.<span>inn}}</span>
  out = out.replace(
    /\{\{\s*(?:<\/?(?:strong|b|em|i|u|span)\b[^>]*>\s*)*([a-z0-9_.]+)(?:\s*<\/?(?:strong|b|em|i|u|span)\b[^>]*>)*\s*\}\}/gi,
    "{{$1}}"
  );
  // 3. Merge split inline tags inside ### ... ### placeholders
  out = out.replace(/###((?:(?!###)[\s\S]){1,80})###/g, (full, inner: string) => {
    const plain = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, "").trim();
    if (/^[a-z0-9_]+$/i.test(plain)) {
      return `###${plain}###`;
    }
    return full;
  });
  return out;
}

function splitGiantBrBlocks(html: string): string {
  // Split <h1..6> containing <br> blocks into heading + separate <p> paragraphs so TipTap pagination works cleanly
  let out = html.replace(/<(h[1-6])([^>]*)>([\s\S]*?)<\/\1>/gi, (full, tag, attrs, inner) => {
    if (!/<br\s*\/?>/i.test(inner)) return full;
    const parts = inner
      .split(/(?:<br\s*\/?>\s*){1,}/gi)
      .map((s: string) => s.trim())
      .filter(Boolean);
    if (parts.length <= 1) return `<${tag}${attrs}>${parts[0] || ""}</${tag}>`;
    const first = `<${tag}${attrs}>${parts[0]}</${tag}>`;
    const rest = parts.slice(1).map((p: string) => `<p>${p}</p>`).join("\n");
    return `${first}\n${rest}`;
  });

  // Split <p> with double <br><br> into separate <p> blocks
  out = out.replace(/<p([^>]*)>([\s\S]*?)<\/p>/gi, (full, attrs, inner) => {
    if (!/(?:<br\s*\/?>\s*){2,}/i.test(inner)) return full;
    const parts = inner
      .split(/(?:<br\s*\/?>\s*){2,}/gi)
      .map((s: string) => s.trim())
      .filter(Boolean);
    if (parts.length <= 1) return full;
    return parts.map((p: string) => `<p${attrs}>${p}</p>`).join("\n");
  });

  return out;
}

export function postProcessMammothHtml(
  rawHtml: string,
  tableMetas: DocxTableMeta[],
  imageMetas: DocxImageMeta[]
): string {
  let html = String(rawHtml || "");

  // 1. Apply exact DOCX image dimensions, wrapping & coordinates to each tagged <img>
  html = html.replace(
    /\[\[DOCX_IMG_META:(\d+)\]\]\s*(?:<\/(?:strong|em|b|i|span)>\s*)*(<img\b[^>]*>)/gi,
    (_m, idxStr: string, imgTag: string) => {
      const meta = imageMetas[Number(idxStr)];
      if (!meta) return imgTag;
      const enriched = buildEnrichedImgAttributes(meta);
      let tag = imgTag
        .replace(/\s+style=(["'])[\s\S]*?\1/gi, "")
        .replace(/\s+width=(["'])[\s\S]*?\1/gi, "")
        .replace(/\s+height=(["'])[\s\S]*?\1/gi, "");
      tag = tag.replace(
        /<img\b/i,
        `<img data-display-mode="${enriched.displayMode}" data-align="${enriched.align}" data-pos-x="${enriched.posX}" data-pos-y="${enriched.posY}" data-lock-aspect="true" style="${enriched.style}"`
      );
      return tag;
    }
  );
  html = html.replace(/\[\[DOCX_IMG_META:\d+\]\]/g, "");

  // 2. Fix Mammoth's broken Google Docs nested list output: <ul><li><ol>...</ol></li></ul> -> <ol>...</ol>
  for (let pass = 0; pass < 3; pass++) {
    html = html.replace(/<ul>\s*<li>\s*(<ol\b[\s\S]*?<\/ol>)\s*<\/li>\s*<\/ul>/gi, "$1");
  }

  // 3. Split multi-line <br><br> blocks inside headings & paragraphs
  html = splitGiantBrBlocks(html);

  // 4. Normalize split inline tags inside {{...}} or ###...### before macro conversion
  html = normalizeSplitMacroTokensInHtml(html);

  // 5. Enrich every <table> with DOCX column widths, borders, cell shading & clean tbody/td tags
  let tblCursor = 0;
  html = html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tblHtml) => {
    const meta = tableMetas[tblCursor++];
    return enrichSingleTableHtml(tblHtml, meta);
  });

  // 6. Restore explicit page breaks
  const pageBreakEl =
    '<div data-page-break="true" class="contract-page-break"><span>Разрыв страницы (новая страница A4)</span></div>';
  html = html
    .replace(/<img\b[^>]*src=""[^>]*>/gi, "")
    .replace(/<p[^>]*>\s*\[\[CONTRACT_PAGE_BREAK\]\]\s*<\/p>/gi, pageBreakEl)
    .replace(/\[\[CONTRACT_PAGE_BREAK\]\]/g, pageBreakEl);

  return html;
}

function stripWordDynamicPageFields(xml: string): string {
  // Remove <w:fldSimple ... PAGE/NUMPAGES ...>...</w:fldSimple>
  let out = xml.replace(
    /<w:fldSimple\b[^>]*w:instr="[^"]*(?:PAGE|NUMPAGES)[^"]*"[^>]*>[\s\S]*?<\/w:fldSimple>/gi,
    ""
  );
  // Track multi-run <w:fldChar w:fldCharType="begin|separate|end"/> sequences across <w:r> elements
  const runs = Array.from(out.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g));
  let inDynamicPageField = false;
  let collectedInstr = "";
  let toRemove: string[] = [];
  let currentFieldRuns: string[] = [];

  for (const rm of runs) {
    const r = rm[0];
    if (/<w:fldChar\b[^>]*w:fldCharType="begin"/i.test(r)) {
      inDynamicPageField = true;
      collectedInstr = "";
      currentFieldRuns = [r];
      continue;
    }
    if (inDynamicPageField) {
      currentFieldRuns.push(r);
      const instr = r.match(/<w:instrText\b[^>]*>([\s\S]*?)<\/w:instrText>/i)?.[1] || "";
      collectedInstr += instr;
      if (/<w:fldChar\b[^>]*w:fldCharType="end"/i.test(r)) {
        if (/\b(?:PAGE|NUMPAGES)\b/i.test(collectedInstr)) {
          toRemove.push(...currentFieldRuns);
        }
        inDynamicPageField = false;
        currentFieldRuns = [];
      }
    }
  }

  for (const r of toRemove) {
    out = out.replace(r, "");
  }
  return out;
}

function decodeXmlBasicEntities(s: string): string {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export async function extractCleanHeaderFooterRegion(
  zip: JSZip,
  kind: "header" | "footer",
  mediaPathToAsset: Map<string, ExtractedRegionAsset>
): Promise<string> {
  const pattern = kind === "header" ? /^word\/header\d*\.xml$/i : /^word\/footer\d*\.xml$/i;
  const keys = Object.keys(zip.files).filter((k) => pattern.test(k)).sort();
  const candidates: Array<{ score: number; html: string }> = [];

  for (const key of keys) {
    const rawXml = await zip.file(key)!.async("string");
    const relPath = key.replace("word/", "word/_rels/") + ".rels";
    const relXml = zip.file(relPath) ? await zip.file(relPath)!.async("string") : "";
    const relMap: Record<string, string> = {};
    for (const m of relXml.matchAll(/<Relationship\b[^>]*>/gi)) {
      const id = m[0].match(/Id="([^"]+)"/)?.[1];
      const tgt = m[0].match(/Target="([^"]+)"/)?.[1];
      if (id && tgt) relMap[id] = tgt.replace(/^\/?word\//, "");
    }

    let xml = stripFallbackBlocks(rawXml);
    xml = stripWordDynamicPageFields(xml);
    xml = xml.replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/gi, "");

    const imgs: string[] = [];
    const seenUrls = new Set<string>();
    for (const em of xml.matchAll(/r:embed="([^"]+)"/g)) {
      const target = relMap[em[1]];
      if (!target) continue;
      const norm = target.startsWith("word/") ? target : `word/${target.replace(/^(\.\.\/)+/, "")}`;
      const asset = mediaPathToAsset.get(norm);
      if (!asset || seenUrls.has(asset.url)) continue;
      if (asset.heightPx <= 6 || (asset.widthPx >= 400 && asset.heightPx <= 12)) continue;
      seenUrls.add(asset.url);
      imgs.push(
        `<img src="${escapeContractHtml(asset.url)}" alt="${escapeContractHtml(asset.title)}" style="width:${Math.min(140, Math.max(24, asset.widthPx))}px;height:auto;max-height:42px;object-fit:contain;display:inline-block;vertical-align:middle;" />`
      );
    }

    const pMatches = Array.from(xml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)).map((m) => m[0]);
    const pHtmlList: string[] = [];
    let totalTextLen = 0;

    const extractParaText = (pXml: string) =>
      decodeXmlBasicEntities(
        Array.from(pXml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>/g))
          .map((m) => (m[1] !== undefined ? m[1] : " "))
          .join("")
      )
        .replace(/\s+/g, " ")
        .replace(/,\s*стр\.?\s*(?:PAGE|NUMPAGES)?\s*\d*\s*$/gi, "")
        .replace(/\b(?:PAGE|NUMPAGES)\s*\d*\b/gi, "")
        .replace(/\bстр\.?\s*\d*\s*(?:из\s*\d+)?\s*$/gi, "")
        .trim();

    if (pMatches.length > 0) {
      pMatches.forEach((pXml, idx) => {
        const text = extractParaText(pXml);
        const paraImgs = idx === 0 ? imgs : [];
        if (!text && paraImgs.length === 0) return;
        totalTextLen += text.length;
        const jc = pXml.match(/<w:jc\b[^>]*w:val="([^"]+)"/)?.[1];
        const align = jc === "right" ? "right" : jc === "left" ? "left" : "center";
        const textPart = text ? `<span>${escapeContractHtml(text)}</span>` : "";
        pHtmlList.push(`<p style="text-align: ${align};">${[...paraImgs, textPart].filter(Boolean).join(" ")}</p>`);
      });
    } else {
      const fallbackText = extractParaText(xml);
      if (fallbackText || imgs.length > 0) {
        totalTextLen = fallbackText.length;
        const textPart = fallbackText ? `<span>${escapeContractHtml(fallbackText)}</span>` : "";
        pHtmlList.push(`<p style="text-align: center;">${[...imgs, textPart].filter(Boolean).join(" ")}</p>`);
      }
    }

    if (pHtmlList.length === 0) continue;
    const html = pHtmlList.join("");
    const score = (totalTextLen > 0 ? 10 : 0) + (imgs.length > 0 ? 3 : 0) + (key.endsWith("1.xml") ? 1 : 0);
    candidates.push({ score, html });
  }

  if (candidates.length === 0) return "";
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].html;
}

export function inlineHtmlStyleClasses(rawHtml: string): string {
  const styleBlocks = Array.from(rawHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)).map((m) => m[1]);
  if (styleBlocks.length === 0) return rawHtml;

  const classMap = new Map<string, string>();
  const combinedCss = styleBlocks.join("\n");
  const ruleRe = /\.([a-zA-Z0-9_-]+)\s*\{([^}]*)\}/g;
  let rm: RegExpExecArray | null;
  while ((rm = ruleRe.exec(combinedCss)) !== null) {
    const cls = rm[1];
    const decls = rm[2]
      .split(";")
      .map((s) => s.trim())
      .filter((s) =>
        /^(font-weight|font-style|text-decoration|text-align|text-indent|color|background-color|width|height|border|border-top|border-bottom|border-left|border-right|vertical-align|list-style-type|padding-left|margin-left)\s*:/i.test(
          s
        )
      )
      .join("; ");
    if (decls) classMap.set(cls, decls);
  }

  if (classMap.size === 0) return rawHtml;

  return rawHtml.replace(/<([a-z0-9]+)\b([^>]*class=(["'])([^"']+)\3[^>]*)>/gi, (full, tag, attrs, _q, classList) => {
    const classes = String(classList || "").split(/\s+/).filter(Boolean);
    const extraStyles = classes.map((c) => classMap.get(c)).filter(Boolean) as string[];
    if (extraStyles.length === 0) return full;
    const merged = extraStyles.join("; ");
    if (/style=(["'])/i.test(attrs)) {
      const nextAttrs = attrs.replace(/style=(["'])([\s\S]*?)\1/i, (_s: string, q: string, existing: string) => {
        return `style=${q}${merged}; ${existing}${q}`;
      });
      return `<${tag}${nextAttrs}>`;
    }
    return `<${tag}${attrs} style="${merged}">`;
  });
}
