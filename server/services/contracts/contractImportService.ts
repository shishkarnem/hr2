import crypto from "crypto";
import JSZip from "jszip";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";
import { queryGetPg } from "../../db/protalkDb";
import { escapeContractHtml, sanitizeContractHtml } from "../../../src/lib/contracts/contractSanitizer";
import { ContractPageSettings, DEFAULT_CONTRACT_PAGE_SETTINGS } from "../../../src/lib/contracts/contractMacros";
import {
  extractCleanHeaderFooterRegion,
  inlineHtmlStyleClasses,
  postProcessMammothHtml,
  preprocessDocxXmlForImport,
} from "./docxLayoutEnricher";
import {
  macroizeImportedContractHtml,
  macroizeImportedHeaderFooterHtml,
} from "./macroizer/contractMacroizer";

const MAX_IMPORT_BYTES = 12 * 1024 * 1024; // 12 MB
const DEFAULT_UPLOAD_TOKEN =
  process.env.PROTALK_UPLOAD_TOKEN ||
  "YGteXX1vXVluYlh3GHAXLVsoEzcRMC49MCcdHwESNBEMUh5fKCIfNHINdUo1AxQYaGtdWGtjUgVvAH9YAmk";

export {
  buildMacroChipHtml,
  replaceLegacyPlaceholdersWithMacros,
  wrapPlainMacroPlaceholdersWithChips,
  macroizeLabeledCellContent,
  macroizeImportedContractHtml,
  macroizeImportedHeaderFooterHtml,
} from "./macroizer/contractMacroizer";

export interface ExtractedContractAsset {
  kind: "seal" | "signature" | "logo";
  title: string;
  url: string;
  originalUrl: string;
  widthPx: number;
  heightPx: number;
  sha256: string;
}

export interface ImportedContractResult {
  html: string;
  format: string;
  warnings: string[];
  headerHtml?: string;
  footerHtml?: string;
  pageSettings?: Partial<ContractPageSettings>;
  extractedAssets?: ExtractedContractAsset[];
}

function slugifyFileNameSafe(filename: string): string {
  const lastDot = filename.lastIndexOf(".");
  const name = lastDot > 0 ? filename.slice(0, lastDot) : filename;
  const ext = lastDot > 0 ? filename.slice(lastDot).toLowerCase() : ".png";
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${slug || "asset"}${ext}`;
}

function parseNumericOwner(val: unknown): number {
  const s = String(val || "").trim();
  const digits = /^\d+$/.test(s) ? s : s.replace(/\D/g, "");
  return digits && digits.length <= 18 ? Number(digits) : 169262990;
}

function readImageDimensions(buf: Buffer, ext: string): { width: number; height: number } {
  try {
    if (ext === "png" && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if ((ext === "jpg" || ext === "jpeg") && buf.length > 4) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1];
        if (marker === 0xc0 || marker === 0xc2) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        const segLen = buf.readUInt16BE(i + 2);
        if (segLen < 2) break;
        i += 2 + segLen;
      }
    }
  } catch {
    // ignore malformed headers
  }
  return { width: 200, height: 200 };
}

function pngHasAlphaChannel(buf: Buffer): boolean {
  // PNG colorType byte 25: 4 = gray+alpha, 6 = RGBA
  if (buf.length >= 26 && buf[0] === 0x89 && buf[1] === 0x50) {
    const colorType = buf[25];
    return colorType === 4 || colorType === 6;
  }
  return false;
}

export async function persistMediaBufferToStorage(
  buf: Buffer,
  filename: string,
  mimeType = "image/png",
  ownerId?: string,
  description = "Графика договора"
): Promise<{ url: string; originalUrl: string; fileId?: number }> {
  const safeName = slugifyFileNameSafe(filename);
  const uploadTargets = [
    "https://filestore.pro-talk.ru/up",
    "https://file.pro-talk.ru/tgf",
  ];

  let remoteUrl = "";
  for (const endpoint of uploadTargets) {
    try {
      const form = new FormData();
      const uint8 = new Uint8Array(buf);
      form.append("file", new Blob([uint8], { type: mimeType }), safeName);
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${DEFAULT_UPLOAD_TOKEN}`,
          "X-Upload-Token": DEFAULT_UPLOAD_TOKEN,
          "X-Preserve-Alpha": "true",
        },
        body: form,
      });
      if (!res.ok) continue;
      const text = await res.text();
      try {
        const j = JSON.parse(text);
        remoteUrl = j?.url || j?.file_url || j?.link || "";
      } catch {
        if (text.trim().startsWith("http")) remoteUrl = text.trim();
      }
      if (remoteUrl) break;
    } catch {
      // try next target
    }
  }

  if (!remoteUrl) {
    const b64 = buf.toString("base64");
    return {
      url: `data:${mimeType};base64,${b64}`,
      originalUrl: `data:${mimeType};base64,${b64}`,
    };
  }

  try {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let fileKey = "";
    for (let i = 0; i < 8; i++) fileKey += chars.charAt(Math.floor(Math.random() * chars.length));

    const created = await queryGetPg<{ id: number }>(
      `INSERT INTO file_storage (file_key, name, original_url, url, filename, mime_type, file_size, size_bytes, folder_id, description, owner_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULL, $9, $10)
       RETURNING id;`,
      [
        fileKey,
        safeName,
        remoteUrl,
        remoteUrl,
        safeName,
        mimeType,
        buf.length,
        buf.length,
        description.slice(0, 240),
        parseNumericOwner(ownerId),
      ]
    );
    if (created?.id) {
      return {
        url: `/files/${created.id}/${safeName}`,
        originalUrl: remoteUrl,
        fileId: created.id,
      };
    }
  } catch {
    // if DB unavailable fallback to direct remoteUrl
  }

  return { url: remoteUrl, originalUrl: remoteUrl };
}

function textToHtmlParagraphs(text: string): string {
  const lines = String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");

  const blocks: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      blocks.push("<p><br></p>");
    } else {
      blocks.push(`<p style="text-indent: 1.25cm;">${escapeContractHtml(trimmed)}</p>`);
    }
  }
  return blocks.join("\n") || "<p></p>";
}

function decodeTxtBuffer(buf: Buffer): string {
  try {
    const utf8 = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    return utf8.replace(/^\uFEFF/, "");
  } catch {
    try {
      return new TextDecoder("windows-1251").decode(buf);
    } catch {
      return buf.toString("utf8");
    }
  }
}

function decodeWin1251Byte(hex: string): string {
  const b = parseInt(hex, 16);
  if (!Number.isFinite(b)) return "";
  try {
    return new TextDecoder("windows-1251").decode(Uint8Array.of(b));
  } catch {
    return "";
  }
}

function rtfToHtml(rawRtf: string): string {
  let s = rawRtf
    .replace(/\{\\\*(?:[^{}]|\{[^{}]*\})*\}/g, "")
    .replace(
      /\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object|header|footer|headerl|headerr|headerf|footerl|footerr|footerf)(?:[^{}]|\{[^{}]*\})*\}/gi,
      ""
    );

  s = s.replace(/\\u(-?\d+)\??/g, (_m, n) => {
    const code = Number(n);
    const charCode = code < 0 ? 65536 + code : code;
    return String.fromCharCode(charCode);
  });
  s = s.replace(/\\'([0-9a-f]{2})/gi, (_m, hex) => decodeWin1251Byte(hex));

  s = s
    .replace(/\\par\b|\\line\b/gi, "\n")
    .replace(/\\tab\b/gi, "    ")
    .replace(/\\emdash\b/gi, "—")
    .replace(/\\endash\b/gi, "–")
    .replace(/\\lquote\b|\\rquote\b/gi, "'")
    .replace(/\\ldblquote\b|\\rdblquote\b/gi, '"');

  s = s
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/\\[^a-z\n]/gi, "")
    .replace(/[{}]/g, "");

  return textToHtmlParagraphs(s);
}

function parseRelsMap(relsXml: string): Record<string, string> {
  const map: Record<string, string> = {};
  const re = /<Relationship\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(relsXml)) !== null) {
    const tag = m[0];
    const idMatch = tag.match(/Id="([^"]+)"/);
    const targetMatch = tag.match(/Target="([^"]+)"/);
    if (idMatch && targetMatch) {
      map[idMatch[1]] = targetMatch[1].replace(/^\/?word\//, "");
    }
  }
  return map;
}

function parseDocxMargins(docXml: string): Partial<ContractPageSettings> {
  const m = docXml.match(/<w:pgMar\b([^>]+)\/?>/i);
  if (!m) return {};
  const attrs = m[1];
  const twipsToMm = (name: string, fallback: number): number => {
    const am = attrs.match(new RegExp(`w:${name}="(\\d+)"`, "i"));
    if (!am) return fallback;
    return Math.max(5, Math.min(60, Math.round(Number(am[1]) / 56.6929)));
  };
  return {
    marginTopMm: twipsToMm("top", DEFAULT_CONTRACT_PAGE_SETTINGS.marginTopMm),
    marginRightMm: twipsToMm("right", DEFAULT_CONTRACT_PAGE_SETTINGS.marginRightMm),
    marginBottomMm: twipsToMm("bottom", DEFAULT_CONTRACT_PAGE_SETTINGS.marginBottomMm),
    marginLeftMm: twipsToMm("left", DEFAULT_CONTRACT_PAGE_SETTINGS.marginLeftMm),
    headerTopMm: twipsToMm("header", DEFAULT_CONTRACT_PAGE_SETTINGS.headerTopMm),
    footerBottomMm: twipsToMm("footer", DEFAULT_CONTRACT_PAGE_SETTINGS.footerBottomMm),
  };
}

async function importDocxSmart(
  buffer: Buffer,
  filename: string,
  ownerId?: string
): Promise<ImportedContractResult> {
  const zip = await JSZip.loadAsync(buffer);
  const warnings: string[] = [];
  const docXmlFile = zip.file("word/document.xml");
  const docXml = docXmlFile ? await docXmlFile.async("string") : "";
  const docRelsFile = zip.file("word/_rels/document.xml.rels");
  const docRels = docRelsFile ? parseRelsMap(await docRelsFile.async("string")) : {};

  const pageSettings = docXml ? parseDocxMargins(docXml) : {};

  // 1. Инвентаризация и дедупликация всех медиа-файлов по SHA-256
  const hashToAsset = new Map<string, ExtractedContractAsset>();
  const mediaPathToAsset = new Map<string, ExtractedContractAsset>();
  const mediaEntries = Object.keys(zip.files).filter((k) => k.startsWith("word/media/") && !zip.files[k].dir);

  // Оцениваем, какие картинки вставлены в верхний/нижний колонтитул (вероятно, логотип/брендинг)
  const hfTargets = new Set<string>();
  for (const hfName of Object.keys(zip.files).filter((k) => /^word\/(?:header|footer)\d*\.xml$/i.test(k))) {
    const relPath = hfName.replace("word/", "word/_rels/") + ".rels";
    const relXml = zip.file(relPath) ? await zip.file(relPath)!.async("string") : "";
    const relMap = parseRelsMap(relXml);
    const xmlStr = await zip.file(hfName)!.async("string");
    for (const m of xmlStr.matchAll(/r:embed="([^"]+)"/g)) {
      const tgt = relMap[m[1]];
      if (tgt) hfTargets.add(tgt.startsWith("word/") ? tgt : `word/${tgt.replace(/^(\.\.\/)+/, "")}`);
    }
  }

  for (const mediaPath of mediaEntries) {
    const buf = await zip.file(mediaPath)!.async("nodebuffer");
    if (buf.length < 250) continue; // 1x1 прозрачные распорки
    const ext = mediaPath.split(".").pop()?.toLowerCase() || "png";
    if (!["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) continue;

    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    let asset = hashToAsset.get(sha256);
    if (!asset) {
      const dims = readImageDimensions(buf, ext);
      const isAlphaPng = ext === "png" && pngHasAlphaChannel(buf);
      const inHf = hfTargets.has(mediaPath);
      const aspect = dims.width / Math.max(1, dims.height);

      let kind: "seal" | "signature" | "logo" = "logo";
      if (inHf) {
        kind = "logo";
      } else if (isAlphaPng && dims.width >= 150 && aspect >= 0.7 && aspect <= 1.65) {
        kind = "seal";
      } else if (isAlphaPng && aspect > 1.65) {
        kind = "signature";
      } else if (ext === "png" && dims.width >= 200) {
        kind = "seal";
      }

      const baseLabel = filename.replace(/\.[^.]+$/, "").slice(0, 32) || "doc";
      const storedName = `${baseLabel}_${kind}_${sha256.slice(0, 6)}.${ext === "jpeg" ? "jpg" : ext}`;
      const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
      const uploaded = await persistMediaBufferToStorage(
        buf,
        storedName,
        mime,
        ownerId,
        `Импорт из ${filename} (${kind})`
      );

      const titleMap = {
        seal: "Печать (из файла)",
        signature: "Подпись (из файла)",
        logo: "Брендинг / логотип (из файла)",
      };
      asset = {
        kind,
        title: titleMap[kind],
        url: uploaded.url,
        originalUrl: uploaded.originalUrl,
        widthPx: dims.width,
        heightPx: dims.height,
        sha256,
      };
      hashToAsset.set(sha256, asset);
    }
    mediaPathToAsset.set(mediaPath, asset);
  }

  // 2. Препроцессинг XML (нумерация разделов, колонки таблиц, границы, координаты и масштабы картинок)
  let cleanedDocxBuffer = buffer;
  let tableMetas: ReturnType<typeof preprocessDocxXmlForImport>["tableMetas"] = [];
  let imageMetas: ReturnType<typeof preprocessDocxXmlForImport>["imageMetas"] = [];
  if (docXml) {
    const numXmlFile = zip.file("word/numbering.xml");
    const numberingXml = numXmlFile ? await numXmlFile.async("string") : undefined;
    const prep = preprocessDocxXmlForImport(
      docXml,
      docRels,
      (normPath) => mediaPathToAsset.get(normPath)?.sha256,
      numberingXml
    );
    tableMetas = prep.tableMetas;
    imageMetas = prep.imageMetas;
    if (prep.cleanedDocXml !== docXml) {
      zip.file("word/document.xml", prep.cleanedDocXml);
      cleanedDocxBuffer = await zip.generateAsync({ type: "nodebuffer" });
    }
  }

  // 3. Конвертация очищенного DOCX через mammoth с заменой data:image на /files/:id/...
  const inlineShaCache = new Map<string, string>();
  const res = await mammoth.convertToHtml(
    { buffer: cleanedDocxBuffer },
    {
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        "p[style-name='Heading 1'] => h1:fresh",
        "p[style-name='Heading 2'] => h2:fresh",
        "p[style-name='Heading 3'] => h3:fresh",
      ],
      convertImage: mammoth.images.imgElement(async (image) => {
        const imgBuf = await image.read();
        if (imgBuf.length < 250) {
          return { src: "" };
        }
        const sha = crypto.createHash("sha256").update(imgBuf).digest("hex");
        const existingAsset = hashToAsset.get(sha);
        if (existingAsset) {
          return { src: existingAsset.url };
        }
        if (inlineShaCache.has(sha)) {
          return { src: inlineShaCache.get(sha)! };
        }
        const ext = image.contentType?.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const uploaded = await persistMediaBufferToStorage(
          imgBuf,
          `doc_img_${sha.slice(0, 6)}.${ext}`,
          image.contentType || "image/png",
          ownerId,
          `Изображение из ${filename}`
        );
        inlineShaCache.set(sha, uploaded.url);
        return { src: uploaded.url };
      }),
    }
  );

  for (const m of res.messages || []) {
    if (m.message) warnings.push(m.message);
  }

  // Восстанавливаем ширины столбцов, границы, координаты и размеры картинок, многострочные блоки, разрывы страниц и макросы в таблицах/тексте
  const enrichedHtml = postProcessMammothHtml(res.value || "<p></p>", tableMetas, imageMetas);
  const cleanHtml = macroizeImportedContractHtml(enrichedHtml);

  // 4. Извлекаем верхний и нижний колонтитул без технического XML-мусора и с сохранением текста и макросов
  const [headerHtml, footerHtml] = await Promise.all([
    extractCleanHeaderFooterRegion(zip, "header", mediaPathToAsset),
    extractCleanHeaderFooterRegion(zip, "footer", mediaPathToAsset),
  ]);

  return {
    html: cleanHtml,
    format: "docx",
    warnings: warnings.slice(0, 5),
    headerHtml: headerHtml ? macroizeImportedHeaderFooterHtml(headerHtml) : undefined,
    footerHtml: footerHtml ? macroizeImportedHeaderFooterHtml(footerHtml) : undefined,
    pageSettings,
    extractedAssets: Array.from(hashToAsset.values()),
  };
}

export async function importContractBufferToHtml(
  buffer: Buffer,
  filename: string,
  opts?: { ownerId?: string }
): Promise<ImportedContractResult> {
  if (!buffer || buffer.length === 0) {
    throw new Error("Файл пуст");
  }
  if (buffer.length > MAX_IMPORT_BYTES) {
    throw new Error("Файл превышает максимальный размер 12 МБ");
  }

  const ext = String(filename || "").split(".").pop()?.toLowerCase() || "";
  const warnings: string[] = [];

  if (ext === "txt" || ext === "md") {
    const text = decodeTxtBuffer(buffer);
    return {
      html: macroizeImportedContractHtml(textToHtmlParagraphs(text)),
      format: ext,
      warnings,
    };
  }

  if (ext === "html" || ext === "htm") {
    const raw = inlineHtmlStyleClasses(decodeTxtBuffer(buffer));
    const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const inner = bodyMatch ? bodyMatch[1] : raw;
    return {
      html: macroizeImportedContractHtml(inner || "<p></p>"),
      format: "html",
      warnings,
    };
  }

  if (ext === "rtf") {
    const rawRtf = decodeTxtBuffer(buffer);
    const html = macroizeImportedContractHtml(rtfToHtml(rawRtf));
    return {
      html,
      format: "rtf",
      warnings,
    };
  }

  if (ext === "docx") {
    return importDocxSmart(buffer, filename, opts?.ownerId);
  }

  if (ext === "doc") {
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);
    const bodyText = [doc.getHeaders({ includeFooters: false }), doc.getBody(), doc.getFooters()]
      .filter(Boolean)
      .join("\n\n");
    if (!bodyText.trim()) {
      throw new Error("Не удалось извлечь текст из файла .doc. Попробуйте пересохранить его в .docx.");
    }
    return {
      html: macroizeImportedContractHtml(textToHtmlParagraphs(bodyText)),
      format: "doc",
      warnings: [
        "Старый формат .doc импортирован как структурированный текст; таблицы при необходимости откорректируйте в редакторе.",
      ],
    };
  }

  throw new Error("Поддерживаются только файлы .doc, .docx, .rtf, .txt и .html");
}

export function extractGoogleDocId(rawUrl: string): string | null {
  const clean = String(rawUrl || "").trim();
  if (!clean) return null;
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "docs.google.com") {
    return null;
  }
  const match = parsed.pathname.match(/^\/document\/d\/([a-zA-Z0-9_-]{10,})/);
  return match ? match[1] : null;
}

export async function importContractFromGoogleDocsUrl(
  rawUrl: string,
  opts?: { ownerId?: string }
): Promise<{
  html: string;
  title: string;
  warnings: string[];
  headerHtml?: string;
  footerHtml?: string;
  pageSettings?: Partial<ContractPageSettings>;
  extractedAssets?: ExtractedContractAsset[];
}> {
  const docId = extractGoogleDocId(rawUrl);
  if (!docId) {
    throw new Error(
      "Укажите корректную ссылку на Google Документ вида https://docs.google.com/document/d/..."
    );
  }

  const exportUrl = `https://docs.google.com/document/d/${encodeURIComponent(docId)}/export?format=docx`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch(exportUrl, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RobotRecruiter/1.0)",
      },
    });

    const cType = String(res.headers.get("content-type") || "").toLowerCase();
    if (!res.ok || cType.includes("text/html")) {
      throw new Error(
        "Google Документ недоступен для чтения. В настройках доступа Google Docs выберите «Все, у кого есть ссылка» → «Читатель»."
      );
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length > MAX_IMPORT_BYTES) {
      throw new Error("Документ Google Docs превышает 12 МБ");
    }

    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      throw new Error(
        "Не удалось загрузить содержимое Google Документа. Убедитесь, что открыт доступ по ссылке."
      );
    }

    let title = "Импортированный договор (Google Docs)";
    const disposition = res.headers.get("content-disposition") || "";
    const fnMatch = disposition.match(/filename\*=UTF-8''([^;]+)|filename="([^"]+)"/i);
    if (fnMatch) {
      const rawName = decodeURIComponent(fnMatch[1] || fnMatch[2] || "").replace(/\.docx$/i, "").trim();
      if (rawName) title = rawName;
    }

    const imported = await importContractBufferToHtml(buf, `${title}.docx`, opts);
    return {
      html: imported.html,
      title,
      warnings: imported.warnings,
      headerHtml: imported.headerHtml,
      footerHtml: imported.footerHtml,
      pageSettings: imported.pageSettings,
      extractedAssets: imported.extractedAssets,
    };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("Превышено время ожидания загрузки Google Документа");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
