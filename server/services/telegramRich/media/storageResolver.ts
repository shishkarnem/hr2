import path from "path";
import type { PgDBWrapper } from "../../../db";
import { ID_TO_CDN_URL, PATH_TO_CDN_URL } from "../../../../src/lib/fileCdnMap";
import { getPublicAppUrl } from "../../telegram";

export interface ResolvedAsset {
  rawInput: string;
  resolvedUrl: string | null;
  filename: string | null;
  mimeType: string | null;
  isExternalWebPage: boolean;
  localFilePath?: string | null;
}

const DOC_EXT_RE = /\.(pdf|docx?|rtf|odt|txt|pages)(\?.*)?$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif)(\?.*)?$/i;
const AUDIO_EXT_RE = /\.(ogg|oga|opus|mp3|m4a|wav|webm|aac)(\?.*)?$/i;

const EXTERNAL_HTML_HOSTS = [
  "hh.ru",
  "hh.kz",
  "hh.by",
  "superjob.ru",
  "rabota.ru",
  "avito.ru",
  "linkedin.com",
  "career.habr.com",
  "habr.com",
  "docs.google.com",
  "drive.google.com",
  "notion.so",
  "notion.site",
  "teletype.in",
  "t.me",
];

/**
 * Extracts clean URL from fields that sometimes contain prose around the link,
 * e.g. "Ссылка на моё резюме https://hh.ru/resume/123 Отправлено с...".
 */
export function extractCleanUrl(raw: unknown): string | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (/^(\/|https?:\/\/)/i.test(s) && !/\s/.test(s)) return s;
  const urlMatch = s.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch?.[0]) {
    return urlMatch[0].replace(/[),.;]+$/, "");
  }
  const relMatch = s.match(/\/(?:files?|icons?|assets|public)\/[^\s"'<>]+/i);
  if (relMatch?.[0]) return relMatch[0];
  return null;
}

export function isExternalWebPageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (DOC_EXT_RE.test(pathname) || IMAGE_EXT_RE.test(pathname) || AUDIO_EXT_RE.test(pathname)) {
      return false;
    }
    return EXTERNAL_HTML_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export function isDirectCdnUrl(raw?: unknown): boolean {
  if (!raw) return false;
  const s = String(raw).trim();
  return /^https?:\/\/(?:file|filestore)\.pro-talk\.ru\//i.test(s);
}

export function toPublicBrowserUrl(rawUrl: string | null | undefined, preferredOrigin?: string | null): string | null {
  const clean = extractCleanUrl(rawUrl);
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  const base = getPublicAppUrl(preferredOrigin);
  return `${base}${clean.startsWith("/") ? "" : "/"}${clean}`;
}

function extractProxyFilesMatch(cleanUrl: string): { param: string; pathFilename: string | null; relPath: string } | null {
  let candidatePath = cleanUrl;
  if (/^https?:\/\//i.test(cleanUrl)) {
    if (isDirectCdnUrl(cleanUrl)) return null;
    try {
      const parsed = new URL(cleanUrl);
      candidatePath = `${parsed.pathname}${parsed.search}`;
    } catch {
      return null;
    }
  }
  const filesMatch = candidatePath.match(/^\/files?\/([^/?#]+)(?:\/([^?#]+))?/i);
  if (!filesMatch) return null;
  return {
    param: decodeURIComponent(filesMatch[1]),
    pathFilename: filesMatch[2] ? decodeURIComponent(filesMatch[2]) : null,
    relPath: candidatePath.split("?")[0],
  };
}

function pickPreferredCdnUrl(dbRow: any, relPath: string, param: string): string | null {
  const candidates = [dbRow?.original_url, dbRow?.url]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);

  const directCdn = candidates.find((u) => isDirectCdnUrl(u));
  if (directCdn) return directCdn;

  const externalHttps = candidates.find((u) => /^https?:\/\//i.test(u) && !extractProxyFilesMatch(u));
  if (externalHttps) return externalHttps;

  const fromMap =
    PATH_TO_CDN_URL[relPath] ||
    PATH_TO_CDN_URL[relPath.toLowerCase()] ||
    ID_TO_CDN_URL[param] ||
    null;
  if (fromMap) return fromMap;

  return candidates[0] || null;
}

export async function resolveStorageAsset(
  db: PgDBWrapper | null | undefined,
  rawInput: unknown,
  fallbackFilename?: string
): Promise<ResolvedAsset> {
  const clean = extractCleanUrl(rawInput);
  if (!clean) {
    return {
      rawInput: String(rawInput || ""),
      resolvedUrl: null,
      filename: null,
      mimeType: null,
      isExternalWebPage: false,
    };
  }

  // Direct local public file (e.g. /icons/pwa/pwa-512x512.png)
  if (/^\/(icons|assets)\//i.test(clean)) {
    const abs = path.join(process.cwd(), "public", clean.replace(/^\/+/, ""));
    return {
      rawInput: clean,
      resolvedUrl: toPublicBrowserUrl(clean),
      filename: path.basename(clean),
      mimeType: null,
      isExternalWebPage: false,
      localFilePath: abs,
    };
  }

  // Relative or host-prefixed proxy URL: /files/:id/:name? or https://<host>/files/:id/:name?
  const proxyMatch = extractProxyFilesMatch(clean);
  if (proxyMatch) {
    const { param, pathFilename, relPath } = proxyMatch;
    let dbRow: any = null;
    if (db) {
      try {
        if (/^\d+$/.test(param)) {
          dbRow = await db.get(`SELECT * FROM file_storage WHERE id = ? LIMIT 1`, [Number(param)]);
        } else {
          dbRow = await db.get(`SELECT * FROM file_storage WHERE file_key = ? LIMIT 1`, [param]);
        }
      } catch {}
    }

    const targetUrl = pickPreferredCdnUrl(dbRow, relPath, param);
    const finalUrl = targetUrl && /^https?:\/\//i.test(targetUrl) ? targetUrl : toPublicBrowserUrl(targetUrl || clean);
    const filename = fallbackFilename || dbRow?.filename || pathFilename || dbRow?.name || null;

    return {
      rawInput: clean,
      resolvedUrl: finalUrl,
      filename,
      mimeType: dbRow?.mime_type || null,
      isExternalWebPage: finalUrl ? isExternalWebPageUrl(finalUrl) : false,
    };
  }

  // Full HTTP(S) URL
  const isExternal = isExternalWebPageUrl(clean);
  let urlFilename: string | null = fallbackFilename || null;
  if (!urlFilename) {
    try {
      const parsed = new URL(clean);
      const base = path.basename(parsed.pathname);
      if (base && base.includes(".")) urlFilename = decodeURIComponent(base);
    } catch {}
  }

  return {
    rawInput: clean,
    resolvedUrl: clean,
    filename: urlFilename,
    mimeType: null,
    isExternalWebPage: isExternal,
  };
}

export async function resolveDirectFileUrl(
  db: PgDBWrapper | null | undefined,
  rawInput: unknown
): Promise<string | null> {
  const resolved = await resolveStorageAsset(db, rawInput);
  return resolved.resolvedUrl;
}
