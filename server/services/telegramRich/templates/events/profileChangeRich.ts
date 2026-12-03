import type { RichFinanceRow, RichMessagePayload } from "../../core/types";
import {
  escRich,
  tgButtonCopy,
  tgButtonRow,
  tgButtonUrl,
  tgTable,
} from "../../core/markdownBuilder";

function formatProfileVal(val: any): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "Да" : "Нет";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function buildProfileChangeRichPayload(params: {
  empName: string;
  empPublicId: string;
  empRouteId: string;
  changes: Array<{ field: string; label?: string; from: any; to: any }>;
  note: string;
  dateStr: string;
}): { payload: RichMessagePayload; changeRows: RichFinanceRow[] } {
  const profileUrl = `/emp${params.empRouteId}/profile`;
  const changeRows: RichFinanceRow[] = params.changes.map((c) => ({
    label: String(c.label || c.field),
    from: formatProfileVal(c.from).slice(0, 80),
    to: formatProfileVal(c.to).slice(0, 80),
    delta: "Обновлено",
  }));

  const tableHtml = tgTable(
    ["Поле профиля", "Было", "Стало"],
    changeRows.map((r) => [r.label, r.from, r.to])
  );

  const markdown = [
    `📝 <b>Корректировка данных профиля</b>`,
    `👤 <b>Клиент:</b> ${escRich(params.empName)} · ID: ${tgButtonCopy(
      params.empPublicId,
      params.empPublicId
    )}`,
    tableHtml,
    `📝 <b>Примечание:</b> ${escRich(params.note)}`,
    `🕒 <b>Дата:</b> ${escRich(params.dateStr)}`,
    tgButtonRow([tgButtonUrl("👤 Открыть профиль", profileUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const lines = changeRows.map((r) => `• <b>${escRich(r.label)}:</b> ${escRich(r.from)} → <b>${escRich(r.to)}</b>`);
  const fallbackHtml =
    `<b>📝 Корректировка данных профиля</b>\n` +
    `👤 ${escRich(params.empName)} (ID: ${escRich(params.empPublicId)})\n\n` +
    `${lines.join("\n")}\n\n📝 ${escRich(params.note)}`;

  return {
    payload: {
      markdown,
      media: [],
      fallbackHtml,
      fallbackButton: { text: "👤 Открыть профиль", url: profileUrl },
    },
    changeRows,
  };
}
