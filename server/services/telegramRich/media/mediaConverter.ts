import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import type { ResolvedAsset } from "./storageResolver";

const execFileAsync = promisify(execFile);

const MAX_DOWNLOAD_BYTES = 40 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 18000;

export interface PreparedBinaryMedia {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}

function sanitizeFilename(name: string, ext: string): string {
  const base = String(name || "file")
    .replace(/\.[a-zA-Z0-9]{1,8}$/, "")
    .replace(/[/\\:*?"<>|\r\n]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 72);
  const safeBase = base || "file";
  return `${safeBase}.${ext.replace(/^\./, "")}`;
}

function detectBufferFormat(buf: Buffer): "webp" | "jpg" | "png" | "gif" | "pdf" | "docx" | "webm" | "ogg" | "mp3" | "html" | "unknown" {
  if (buf.length < 12) return "unknown";
  // WebP: RIFF....WEBP
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return "webp";
  }
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "png";
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  // GIF
  if (buf.subarray(0, 3).toString("ascii") === "GIF") {
    return "gif";
  }
  // PDF
  if (buf.subarray(0, 4).toString("ascii") === "%PDF") {
    return "pdf";
  }
  // ZIP / DOCX
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    return "docx";
  }
  // Ogg
  if (buf.subarray(0, 4).toString("ascii") === "OggS") {
    return "ogg";
  }
  // WebM / EBML
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return "webm";
  }
  // MP3 (ID3 or frame sync)
  if (buf.subarray(0, 3).toString("ascii") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    return "mp3";
  }
  const headText = buf.subarray(0, 256).toString("utf8").trim().toLowerCase();
  if (headText.startsWith("<!doctype html") || headText.startsWith("<html")) {
    return "html";
  }
  return "unknown";
}

async function fetchBuffer(url: string, localPath?: string | null): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (localPath) {
    try {
      const buffer = await fs.readFile(localPath);
      return { buffer, contentType: "" };
    } catch {}
  }
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!res.ok) return null;
    const contentType = String(res.headers.get("content-type") || "").toLowerCase();
    const arr = await res.arrayBuffer();
    if (arr.byteLength === 0 || arr.byteLength > MAX_DOWNLOAD_BYTES) return null;
    return { buffer: Buffer.from(arr), contentType };
  } catch {
    return null;
  }
}

async function convertWebpOrAnyToJpg(inputBuffer: Buffer): Promise<Buffer | null> {
  const tmpId = crypto.randomBytes(6).toString("hex");
  const inPath = path.join(os.tmpdir(), `rr_img_in_${tmpId}.webp`);
  const outPath = path.join(os.tmpdir(), `rr_img_out_${tmpId}.jpg`);
  try {
    await fs.writeFile(inPath, inputBuffer);
    try {
      await execFileAsync("/usr/bin/convert", [inPath, "-background", "white", "-flatten", "-quality", "90", outPath], {
        timeout: 12000,
      });
      return await fs.readFile(outPath);
    } catch {
      await execFileAsync("/usr/bin/ffmpeg", ["-y", "-i", inPath, "-q:v", "2", outPath], {
        timeout: 12000,
      });
      return await fs.readFile(outPath);
    }
  } catch (err: any) {
    console.warn("[MediaConverter] convert image fallback warning:", err?.message || err);
    return null;
  } finally {
    await fs.unlink(inPath).catch(() => {});
    await fs.unlink(outPath).catch(() => {});
  }
}

async function transcodeToOggOpus(inputBuffer: Buffer, inExt: string): Promise<Buffer | null> {
  const tmpId = crypto.randomBytes(6).toString("hex");
  const inPath = path.join(os.tmpdir(), `rr_aud_in_${tmpId}.${inExt}`);
  const outPath = path.join(os.tmpdir(), `rr_aud_out_${tmpId}.ogg`);
  try {
    await fs.writeFile(inPath, inputBuffer);
    await execFileAsync(
      "/usr/bin/ffmpeg",
      ["-y", "-i", inPath, "-vn", "-c:a", "libopus", "-b:a", "48k", outPath],
      { timeout: 25000 }
    );
    return await fs.readFile(outPath);
  } catch (err: any) {
    console.warn("[MediaConverter] ffmpeg audio fallback warning:", err?.message || err);
    return null;
  } finally {
    await fs.unlink(inPath).catch(() => {});
    await fs.unlink(outPath).catch(() => {});
  }
}

export async function preparePhotoAttachment(
  asset: ResolvedAsset,
  baseName = "avatar"
): Promise<PreparedBinaryMedia | null> {
  if (!asset.resolvedUrl && !asset.localFilePath) return null;
  const fetched = await fetchBuffer(asset.resolvedUrl || "", asset.localFilePath);
  if (!fetched) return null;

  const fmt = detectBufferFormat(fetched.buffer);
  if (fmt === "html") return null;

  if (fmt === "jpg") {
    return {
      buffer: fetched.buffer,
      filename: sanitizeFilename(baseName, "jpg"),
      mimeType: "image/jpeg",
    };
  }

  if (fmt === "png") {
    return {
      buffer: fetched.buffer,
      filename: sanitizeFilename(baseName, "png"),
      mimeType: "image/png",
    };
  }

  if (fmt === "gif") {
    return {
      buffer: fetched.buffer,
      filename: sanitizeFilename(baseName, "gif"),
      mimeType: "image/gif",
    };
  }

  if (fmt === "webp" || (fmt === "unknown" && fetched.contentType.includes("webp"))) {
    const jpg = await convertWebpOrAnyToJpg(fetched.buffer);
    if (!jpg) return null;
    return {
      buffer: jpg,
      filename: sanitizeFilename(baseName, "jpg"),
      mimeType: "image/jpeg",
    };
  }

  return null;
}

export async function prepareDocumentAttachment(
  asset: ResolvedAsset,
  preferredName = "Резюме"
): Promise<PreparedBinaryMedia | null> {
  if (asset.isExternalWebPage || !asset.resolvedUrl) return null;
  const fetched = await fetchBuffer(asset.resolvedUrl, asset.localFilePath);
  if (!fetched) return null;

  const fmt = detectBufferFormat(fetched.buffer);
  if (fmt === "html") return null;
  if (fetched.contentType.includes("text/html")) return null;

  const origExtMatch = (asset.filename || asset.resolvedUrl).match(/\.([a-zA-Z0-9]{2,6})(?:\?.*)?$/);
  const ext = fmt === "pdf" ? "pdf" : fmt === "docx" ? "docx" : origExtMatch?.[1]?.toLowerCase() || "pdf";

  const mimeMap: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    doc: "application/msword",
    txt: "text/plain; charset=utf-8",
    rtf: "application/rtf",
  };

  return {
    buffer: fetched.buffer,
    filename: sanitizeFilename(preferredName, ext),
    mimeType: mimeMap[ext] || "application/octet-stream",
  };
}

export async function prepareAudioAttachment(
  asset: ResolvedAsset,
  preferredName = "Голосовой_ответ"
): Promise<PreparedBinaryMedia | null> {
  if (!asset.resolvedUrl) return null;
  const fetched = await fetchBuffer(asset.resolvedUrl, asset.localFilePath);
  if (!fetched) return null;

  const fmt = detectBufferFormat(fetched.buffer);
  if (fmt === "html") return null;

  if (fmt === "ogg") {
    return {
      buffer: fetched.buffer,
      filename: sanitizeFilename(preferredName, "ogg"),
      mimeType: "audio/ogg",
    };
  }

  if (fmt === "mp3") {
    return {
      buffer: fetched.buffer,
      filename: sanitizeFilename(preferredName, "mp3"),
      mimeType: "audio/mpeg",
    };
  }

  // Transcode WebM / M4A / WAV to Ogg Opus so Telegram plays it smoothly inline
  const inExt = fmt === "webm" ? "webm" : "audio";
  const ogg = await transcodeToOggOpus(fetched.buffer, inExt);
  if (!ogg) return null;

  return {
    buffer: ogg,
    filename: sanitizeFilename(preferredName, "ogg"),
    mimeType: "audio/ogg",
  };
}
