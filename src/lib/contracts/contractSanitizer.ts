/**
 * Санитайзер HTML и URL для редактора и предпросмотра договоров.
 * Защищает от XSS и инъекций, сохраняя легальное форматирование A4.
 */

export function isSafeContractMediaUrl(raw: unknown): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  if (/^(javascript|vbscript):/i.test(s)) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s)) return true;
  if (s.startsWith("/") && !s.startsWith("//")) return true;
  return /^https?:\/\//i.test(s);
}

export function escapeContractHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeContractHtml(rawHtml: unknown): string {
  let html = String(rawHtml || "");
  if (!html) return "";

  // Удаляем опасные теги целиком
  html = html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<(iframe|object|embed|form|input|button|textarea|select|meta|link|base)[^>]*>([\s\S]*?<\/\1>)?/gi, "");

  // Удаляем inline event-handlers (onclick, onerror, onload и т.д.)
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Удаляем javascript: / vbscript: / data:text/html из href/src
  html = html.replace(/(href|src)\s*=\s*(['"])\s*(?:javascript|vbscript|data\s*:\s*text\/html)[\s\S]*?\2/gi, '$1=$2#$2');

  // Удаляем expression() и url(javascript:...) внутри style
  html = html.replace(/expression\s*\([^)]*\)/gi, "");
  html = html.replace(/url\s*\(\s*['"]?\s*(?:javascript|vbscript):[^)]*\)/gi, "");

  return html;
}
