import type { RichButtonStyle } from "./types";
import { resolveTelegramButtonUrl } from "../../telegram";

/**
 * Escapes user-provided strings for safe insertion inside RichMarkdown HTML tags
 * and strips any leaked "[object Object]" artifacts.
 */
export function escRich(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  const trimmedLow = str.trim().toLowerCase();
  if (trimmedLow === "[object object]" || trimmedLow === "null" || trimmedLow === "undefined" || trimmedLow === "nan") {
    return "";
  }
  str = str.replace(/\[object Object\]/gi, "").trim();
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Normalizes AI-generated markdown text: strips null artifacts, fixes compressed inline
 * "## Heading - **Bullet**" runs onto separate lines, and preserves paragraph breaks.
 */
export function normalizeAiMarkdownText(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value)
    .replace(/\[object Object\]/gi, "")
    .replace(/\r\n/g, "\n")
    .trim();
  const low = str.toLowerCase();
  if (!str || low === "null" || low === "undefined" || low === "nan") return "";

  // Split compressed inline "### Heading - **Point**" or ". - **Point**" onto newlines
  str = str
    .replace(/(^|\n)(#{1,6}\s+[^\n]+?)\s+[-•]\s+(?=\*\*|__|[А-ЯA-Z])/g, "$1$2\n- ")
    .replace(/([.!?…:;])\s+[-•]\s+(?=\*\*|__|[А-ЯA-Z])/g, "$1\n- ")
    .replace(/([^\n])\s+(#{1,4}\s+)/g, "$1\n\n$2")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return str;
}

/**
 * Preserves original AI Markdown formatting (headings `##`, `###`, bold `**`, italic `*`,
 * numbered/bulleted lists `- `, `1. `, inline code `` ` ``) for Telegram SendRichMessage,
 * while normalizing compressed inline breaks and escaping bare HTML outside inline code.
 */
export function formatAiMarkdownForRich(value: unknown): string {
  const norm = normalizeAiMarkdownText(value);
  if (!norm) return "";

  const escapeOutsideInlineCode = (line: string): string => {
    const parts = line.split(/(`[^`\n]+?`)/g);
    return parts
      .map((part) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          return part;
        }
        return part.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      })
      .join("");
  };

  return norm
    .split("\n")
    .map((line) => escapeOutsideInlineCode(line.trimEnd()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Converts AI markdown prose (headings, bold, italic, inline code, bullet lists) into clean
 * Telegram Rich HTML (`<b>`, `<i>`, `<code>`, `• `) while escaping raw HTML characters safely.
 */
export function aiMarkdownToRichHtml(value: unknown): string {
  const norm = normalizeAiMarkdownText(value);
  if (!norm) return "";

  const escapeLine = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const convertInline = (escaped: string): string => {
    let out = escaped;
    out = out.replace(/`([^`\n]+?)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>");
    out = out.replace(/(^|[\s(>])\*([^\s*][^*\n]*?[^\s*]|[^\s*])\*(?=$|[\s.,;:!?<)])/g, "$1<i>$2</i>");
    // Strip leftover unbalanced markdown asterisks (e.g. from truncation)
    out = out.replace(/\*{2,}/g, "");
    return out;
  };

  const lines = norm
    .split("\n")
    .map((rawLine) => {
      const line = rawLine.trim();
      if (!line) return "";
      const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
      if (headingMatch) {
        const inner = convertInline(escapeLine(headingMatch[1].replace(/\s*#+\s*$/, "").trim()));
        return inner.includes("<b>") ? inner : `<b>${inner}</b>`;
      }
      const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
      if (bulletMatch) {
        return `• ${convertInline(escapeLine(bulletMatch[1].trim()))}`;
      }
      return convertInline(escapeLine(line));
    })
    .filter(Boolean);

  return lines.join("\n\n").trim();
}

/**
 * Normalizes prose by collapsing excessive blank lines and cutting safely on word boundaries.
 */
export function truncateProse(value: unknown, maxLen = 30000): string {
  let clean = normalizeAiMarkdownText(value);
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = Math.max(sliced.lastIndexOf(" "), sliced.lastIndexOf("\n"));
  let cut = lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  // Avoid trailing incomplete bold opener like " — **"
  cut = cut.replace(/(\s+[-•]?\s*\*\*|\s+[-•])$/, "").trimEnd();
  return `${cut}…`;
}

/**
 * Formats an attribute-safe value (double quotes escaped).
 */
function escAttr(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Inline URL button compatible with Bot API 10.5 RichMessages.
 * Note: style="link" is reserved for callback_data only, so never emit style="link" here.
 */
export function tgButtonUrl(label: string, rawUrl?: string | null, style?: RichButtonStyle): string {
  const safeLabel = escRich(label || "Открыть");
  const resolved = resolveTelegramButtonUrl(rawUrl);
  const styleAttr = style ? ` style="${style}"` : "";
  return `<tg-button type="url" url="${escAttr(resolved)}"${styleAttr}>${safeLabel}</tg-button>`;
}

export function tgButtonCopy(label: string, copyText: string, style?: RichButtonStyle): string {
  const cleanCopy = String(copyText || "").trim();
  if (!cleanCopy) return escRich(label);
  const safeLabel = escRich(label);
  const styleAttr = style ? ` style="${style}"` : "";
  return `<tg-button type="copy_text" text="${escAttr(cleanCopy)}"${styleAttr}>${safeLabel}</tg-button>`;
}

export function tgButtonRow(buttons: string[], align: "left" | "center" | "right" = "center"): string {
  const valid = buttons.filter(Boolean);
  if (valid.length === 0) return "";
  return `<tg-button-row align="${align}">\n${valid.join("\n")}\n</tg-button-row>`;
}

export function tgTable(headers: string[], rows: string[][]): string {
  if (!rows.length) return "";
  const ths = headers.map((h) => `<th>${escRich(h)}</th>`).join("");
  const trs = rows
    .map((cells) => `<tr>${cells.map((c) => `<td>${escRich(c)}</td>`).join("")}</tr>`)
    .join("\n");
  return `<table bordered striped compact>\n<thead><tr>${ths}</tr></thead>\n<tbody>\n${trs}\n</tbody>\n</table>`;
}

export function tgDetails(summary: string, innerHtml: string, open = false): string {
  const cleanInner = String(innerHtml || "").trim();
  if (!cleanInner) return "";
  const openAttr = open ? " open" : "";
  return `<details${openAttr}>\n<summary>${escRich(summary)}</summary>\n\n${cleanInner}\n\n</details>`;
}

export function tgBlockquoteExpandable(innerHtml: string): string {
  const clean = String(innerHtml || "").trim();
  if (!clean) return "";
  return `<blockquote expandable>${clean}</blockquote>`;
}

export function tgPhoto(mediaId: string, alt = "Фото"): string {
  return `![${escAttr(alt)}](tg://photo?id=${escAttr(mediaId)})`;
}

export function tgDocument(mediaId: string): string {
  return `<tg-document src="tg://document?id=${escAttr(mediaId)}"/>`;
}

export function tgAudio(mediaId: string): string {
  return `<audio src="tg://audio?id=${escAttr(mediaId)}"/>`;
}

export function tgCollage(items: Array<{ mediaId: string; type: "photo" | "video" }>): string {
  if (!items.length) return "";
  if (items.length === 1) return tgPhoto(items[0].mediaId, "Изображение");
  const tags = items
    .map((it) =>
      it.type === "video"
        ? `<video src="tg://video?id=${escAttr(it.mediaId)}"/>`
        : `<img src="tg://photo?id=${escAttr(it.mediaId)}"/>`
    )
    .join("\n");
  return `<tg-collage>\n${tags}\n</tg-collage>`;
}

/**
 * Ensures UTF-8 length of RichMessage markdown stays well within Bot API's 32,768-byte limit.
 */
export function fitRichMarkdownLimit(markdown: string, maxBytes = 31800): string {
  const buf = Buffer.from(markdown, "utf8");
  if (buf.length <= maxBytes) return markdown;

  const suffixBase = `\n\n<i>…текст сокращён под лимит Telegram</i>`;
  const closingBudget = 64;
  const targetBytes = Math.max(200, maxBytes - Buffer.byteLength(suffixBase, "utf8") - closingBudget);

  let ratio = targetBytes / buf.length;
  let cut = markdown.slice(0, Math.floor(markdown.length * ratio));
  while (Buffer.byteLength(cut, "utf8") > targetBytes && cut.length > 0) {
    cut = cut.slice(0, Math.floor(cut.length * 0.95));
  }

  const lastNewline = cut.lastIndexOf("\n");
  if (lastNewline > cut.length * 0.7) {
    cut = cut.slice(0, lastNewline);
  }
  const lastOpenBracket = cut.lastIndexOf("<");
  const lastCloseBracket = cut.lastIndexOf(">");
  if (lastOpenBracket > lastCloseBracket) {
    cut = cut.slice(0, lastOpenBracket);
  }
  cut = cut.trimEnd();

  const closers: string[] = [];
  const openBq = (cut.match(/<blockquote\b[^>]*>/gi) || []).length;
  const closeBq = (cut.match(/<\/blockquote>/gi) || []).length;
  for (let i = 0; i < openBq - closeBq; i++) {
    closers.push("</blockquote>");
  }
  const openDet = (cut.match(/<details\b[^>]*>/gi) || []).length;
  const closeDet = (cut.match(/<\/details>/gi) || []).length;
  for (let i = 0; i < openDet - closeDet; i++) {
    closers.push("</details>");
  }

  const closingTags = closers.length ? `\n\n${closers.join("\n\n")}` : "";
  return `${cut}${closingTags}${suffixBase}`;
}
