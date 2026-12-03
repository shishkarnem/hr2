import type { RichMediaAttachment, RichMessagePayload } from "../../core/types";
import {
  escRich,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgDocument,
  tgPhoto,
  tgTable,
} from "../../core/markdownBuilder";
import type { PgDBWrapper } from "../../../../db";
import { resolveStorageAsset } from "../../media/storageResolver";
import { preparePhotoAttachment } from "../../media/mediaConverter";

/**
 * Builds Rich message for admin mailings (supports optional photo + full Markdown + inline CTA button).
 */
export async function buildAdminMailingRichPayload(
  db: PgDBWrapper | null,
  params: {
    title: string;
    bodyMd: string;
    imageUrl?: string | null;
    buttonText?: string | null;
    buttonUrl?: string | null;
    fallbackHtml: string;
  }
): Promise<RichMessagePayload> {
  const media: RichMediaAttachment[] = [];
  if (params.imageUrl) {
    const asset = await resolveStorageAsset(db, params.imageUrl, "mailing_banner");
    const prep = await preparePhotoAttachment(asset, "mailing_banner");
    if (prep) {
      media.push({
        id: "banner",
        type: "photo",
        buffer: prep.buffer,
        filename: prep.filename,
        mimeType: prep.mimeType,
      });
    }
  }

  const ctaBtn = params.buttonUrl
    ? tgButtonRow(
        [tgButtonUrl(params.buttonText?.trim() || "🌐 Открыть платформу", params.buttonUrl, "primary")],
        "center"
      )
    : "";

  const markdown = [
    media.length ? tgPhoto("banner", params.title || "Уведомление") : "",
    params.title ? `📢 **${params.title.trim()}**` : "",
    params.bodyMd ? params.bodyMd.trim() : "",
    ctaBtn,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    markdown,
    media,
    fallbackHtml: params.fallbackHtml,
    fallbackButton: params.buttonUrl
      ? { text: params.buttonText?.trim() || "🌐 Открыть платформу", url: params.buttonUrl }
      : undefined,
  };
}

/**
 * Builds single Rich message with embedded PostgreSQL ZIP backup attachment + metrics table.
 */
export function buildBackupRichPayload(params: {
  databaseName: string;
  appVersion: string;
  reason: string;
  mskTimeStr: string;
  tablesCount: number;
  totalRows: number;
  zipSizeKb: number;
  zipBuffer: Buffer;
  zipFilename: string;
}): RichMessagePayload {
  const media: RichMediaAttachment[] = [
    {
      id: "backup",
      type: "document",
      buffer: params.zipBuffer,
      filename: params.zipFilename,
      mimeType: "application/zip",
    },
  ];

  const tableHtml = tgTable(
    ["Параметр резервной копии", "Значение"],
    [
      ["База данных", params.databaseName],
      ["Версия", params.appVersion],
      ["Причина", params.reason],
      ["Время (МСК)", params.mskTimeStr],
      ["Таблиц / Записей", `${params.tablesCount} / ${params.totalRows.toLocaleString("ru-RU")}`],
      ["Размер архива", `${params.zipSizeKb} KB (ZIP Deflate)`],
    ]
  );

  const markdown = [
    `📁 <b>Резервная копия PostgreSQL ProTalk</b>`,
    tableHtml,
    tgDetails(
      "Архив дампа (.SQL + .JSON + MANIFEST)",
      `☁️ Облако: db.pro-talk.ru\n\n${tgDocument("backup")}`,
      false
    ),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml =
    `📁 <b>Резервная копия PostgreSQL (${escRich(params.databaseName)})</b>\n` +
    `🏷 Версия: <b>${escRich(params.appVersion)}</b>\n` +
    `📊 Таблиц: <b>${params.tablesCount}</b>, записей: <b>${params.totalRows.toLocaleString("ru-RU")}</b>`;

  return {
    markdown,
    media,
    fallbackHtml,
  };
}
