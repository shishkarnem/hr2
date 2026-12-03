import {
  PROXY_PRESETS,
  cleanTelegramBaseUrl,
  getTelegramBotConfig,
  getTelegramTokenFromDB,
  sendTelegramMessage,
} from "../../telegram";
import type { RichMediaAttachment, RichMessagePayload, SendRichResult } from "./types";
import { fitRichMarkdownLimit } from "./markdownBuilder";

export interface SendRichOptions {
  chatId: string | number;
  payload: RichMessagePayload;
  botToken?: string;
  apiBaseUrl?: string;
  timeoutMs?: number;
  disableNotification?: boolean;
}

const MAX_MEDIA_ITEMS = 50;
const MAX_TOTAL_BYTES = 45 * 1024 * 1024; // stay safely under 50MB Bot API cap

function guessDefaultFilename(item: RichMediaAttachment): string {
  if (item.filename && item.filename.trim()) return item.filename.trim();
  if (item.type === "photo") return `${item.id}.jpg`;
  if (item.type === "audio") return `${item.id}.ogg`;
  if (item.type === "video") return `${item.id}.mp4`;
  return `${item.id}.bin`;
}

function guessMime(item: RichMediaAttachment): string {
  if (item.mimeType) return item.mimeType;
  if (item.type === "photo") return "image/jpeg";
  if (item.type === "audio") return "audio/ogg";
  if (item.type === "video") return "video/mp4";
  return "application/octet-stream";
}

async function postRichEndpoint(
  endpoint: string,
  chatId: string,
  markdown: string,
  mediaList: RichMediaAttachment[],
  timeoutMs: number,
  disableNotification?: boolean
): Promise<{ ok: boolean; data?: any; error?: string; status?: number }> {
  const validMedia = mediaList.slice(0, MAX_MEDIA_ITEMS);
  let totalUploadBytes = 0;
  const uploadParts: Array<{ fieldName: string; buffer: Buffer; filename: string; mime: string }> = [];
  const descriptors: Array<{ id: string; media: { type: string; media: string } }> = [];

  for (const item of validMedia) {
    if (item.buffer && item.buffer.length > 0) {
      if (totalUploadBytes + item.buffer.length > MAX_TOTAL_BYTES) {
        continue;
      }
      totalUploadBytes += item.buffer.length;
      const fieldName = `media_${item.id.replace(/[^a-zA-Z0-9_]/g, "_")}`;
      uploadParts.push({
        fieldName,
        buffer: item.buffer,
        filename: guessDefaultFilename(item),
        mime: guessMime(item),
      });
      descriptors.push({
        id: item.id,
        media: {
          type: item.type,
          media: `attach://${fieldName}`,
        },
      });
    } else if (item.url && /^https?:\/\//i.test(item.url)) {
      descriptors.push({
        id: item.id,
        media: {
          type: item.type,
          media: item.url,
        },
      });
    }
  }

  const richMessageObj: Record<string, any> = { markdown };
  if (descriptors.length > 0) {
    richMessageObj.media = descriptors;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let res: Response;
    if (uploadParts.length > 0) {
      const fd = new FormData();
      fd.append("chat_id", chatId);
      if (disableNotification) fd.append("disable_notification", "true");
      fd.append("rich_message", JSON.stringify(richMessageObj));
      for (const part of uploadParts) {
        fd.append(
          part.fieldName,
          new Blob([new Uint8Array(part.buffer)], { type: part.mime }),
          part.filename
        );
      }
      res = await fetch(endpoint, { method: "POST", body: fd, signal: controller.signal });
    } else {
      const bodyPayload: Record<string, any> = {
        chat_id: chatId,
        rich_message: richMessageObj,
      };
      if (disableNotification) bodyPayload.disable_notification = true;
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });
    }
    clearTimeout(timer);
    const data: any = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return { ok: true, data };
    }
    return {
      ok: false,
      status: res.status,
      data,
      error: data?.description || `HTTP ${res.status}`,
    };
  } catch (err: any) {
    clearTimeout(timer);
    return {
      ok: false,
      error: err?.name === "AbortError" ? `Timeout (${timeoutMs}ms)` : err?.message || "Network error",
    };
  }
}

export async function sendTelegramRichMessage(options: SendRichOptions): Promise<SendRichResult> {
  const config = await getTelegramBotConfig();
  const token = options.botToken || config.botToken || (await getTelegramTokenFromDB());
  if (!token) {
    return { ok: false, error: "Bot token is missing" };
  }

  const primaryBase = cleanTelegramBaseUrl(options.apiBaseUrl || config.apiBaseUrl || PROXY_PRESETS.dialog_ai);
  const timeoutMs = options.timeoutMs || (options.payload.media?.some((m) => m.buffer) ? 35000 : 15000);
  const chatId = String(options.chatId);
  const safeMarkdown = fitRichMarkdownLimit(options.payload.markdown);
  const media = options.payload.media || [];

  const primaryEndpoint = `${primaryBase}/bot${token}/sendRichMessage`;
  const primaryRes = await postRichEndpoint(
    primaryEndpoint,
    chatId,
    safeMarkdown,
    media,
    timeoutMs,
    options.disableNotification
  );
  if (primaryRes.ok) {
    return { ok: true, result: primaryRes.data?.result };
  }

  console.warn(`[TelegramRich] Primary sendRichMessage failed (${chatId}):`, primaryRes.error);

  // If proxy returned a network error, 404, or 5xx, try direct api.telegram.org
  if (!primaryBase.includes("api.telegram.org")) {
    const directEndpoint = `https://api.telegram.org/bot${token}/sendRichMessage`;
    const directRes = await postRichEndpoint(
      directEndpoint,
      chatId,
      safeMarkdown,
      media,
      timeoutMs,
      options.disableNotification
    );
    if (directRes.ok) {
      return { ok: true, result: directRes.data?.result, usedFallback: true };
    }
    console.warn(`[TelegramRich] Direct sendRichMessage failed (${chatId}):`, directRes.error);
  }

  // Final safety net: fallback to legacy HTML sendMessage so notifications never silently drop
  if (options.payload.fallbackHtml) {
    const legacy = await sendTelegramMessage({
      chatId,
      text: options.payload.fallbackHtml,
      parseMode: "HTML",
      button: options.payload.fallbackButton,
      botToken: token,
    });
    return {
      ok: legacy.ok,
      result: legacy.result,
      error: legacy.error || primaryRes.error,
      usedFallback: legacy.usedFallback,
      usedLegacyHtml: true,
    };
  }

  return { ok: false, error: primaryRes.error };
}
