import type { CompanyVacancyLinks, RichFinanceRow, RichMessagePayload } from "../../core/types";
import {
  escRich,
  tgButtonCopy,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgTable,
} from "../../core/markdownBuilder";
import { renderRichCompanyVacancyHeader } from "../../core/landingLinks";

export function buildLimitsChangeRichPayload(params: {
  empName: string;
  empPublicId: string;
  empRouteId: string;
  changes: Array<{ field: string; label: string; from: number; to: number; delta: number }>;
  note: string;
  dateStr: string;
}): { payload: RichMessagePayload; financeRows: RichFinanceRow[] } {
  const tariffUrl = `/emp${params.empRouteId}/tariff`;
  const financeRows: RichFinanceRow[] = params.changes.map((c) => ({
    label: String(c.label || c.field),
    from: String(c.from),
    to: String(c.to),
    delta: `${c.delta >= 0 ? "+" : ""}${c.delta}`,
  }));

  const tableHtml = tgTable(
    ["Лимит", "Было", "Стало", "Изменение"],
    financeRows.map((r) => [r.label, r.from, r.to, r.delta])
  );

  const markdown = [
    `⚡ <b>Изменение лимитов аккаунта</b>`,
    `👤 <b>Аккаунт:</b> ${escRich(params.empName)} · ID: ${tgButtonCopy(
      params.empPublicId,
      params.empPublicId
    )}`,
    tableHtml,
    `📝 <b>Примечание:</b> ${escRich(params.note)}`,
    `🕒 <b>Дата:</b> ${escRich(params.dateStr)}`,
    tgButtonRow([tgButtonUrl("💰 Открыть баланс и тариф", tariffUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const legacyLines = params.changes.map(
    (c) => `• <b>${escRich(c.label || c.field)}:</b> ${c.to} (${c.delta >= 0 ? "+" : ""}${c.delta})`
  );
  const fallbackHtml =
    `<b>⚡ Изменение лимитов аккаунта</b>\n\n` +
    `👤 <b>Аккаунт:</b> ${escRich(params.empName)} (ID: <code>${escRich(params.empPublicId)}</code>)\n\n` +
    `${legacyLines.join("\n")}\n\n📝 ${escRich(params.note)}\n🕒 ${escRich(params.dateStr)}`;

  return {
    payload: {
      markdown,
      media: [],
      fallbackHtml,
      fallbackButton: { text: "💰 Открыть баланс и тариф", url: tariffUrl },
    },
    financeRows,
  };
}

export function buildTransactionAdminRichPayload(params: {
  txId: string;
  empName: string;
  empId: string;
  amountStr: string;
  limitsDeltaStr?: string;
  type: string;
  description: string;
  note: string;
  dateStr: string;
}): RichMessagePayload {
  const rows: string[][] = [
    ["Сумма RR", params.amountStr],
    ...(params.limitsDeltaStr ? [["Лимиты", params.limitsDeltaStr]] : []),
    ["Тип операции", params.type || "—"],
    ["Пользователь", `${params.empName} (${params.empId})`],
    ["Дата", params.dateStr],
  ];

  const markdown = [
    `💳 <b>Финансовая операция в системе</b>`,
    `🆔 <b>Транзакция:</b> ${tgButtonCopy(params.txId, params.txId)}`,
    tgTable(["Параметр", "Значение"], rows),
    tgDetails(
      "Назначение и примечание",
      `<b>Описание:</b> ${escRich(params.description || "—")}\n\n<b>Детали:</b> ${escRich(
        params.note || "—"
      )}`,
      false
    ),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml =
    `<b>💳 Финансовая операция в системе</b>\n` +
    `🆔 <code>${escRich(params.txId)}</code>\n` +
    `👤 ${escRich(params.empName)} (${escRich(params.empId)})\n` +
    `💰 <b>${escRich(params.amountStr)}</b>\n` +
    `📝 ${escRich(params.description || params.note || "—")}`;

  return {
    markdown,
    media: [],
    fallbackHtml,
  };
}

export function buildTransactionEmployerRichPayload(params: {
  txId: string;
  empRouteId: string;
  amountStr: string;
  limitsDeltaStr?: string;
  description: string;
  note: string;
  dateStr: string;
}): RichMessagePayload {
  const tariffUrl = `/emp${params.empRouteId}/tariff`;
  const rows: string[][] = [
    ["Сумма RR", params.amountStr],
    ...(params.limitsDeltaStr ? [["Лимиты", params.limitsDeltaStr]] : []),
    ["Дата", params.dateStr],
  ];

  const markdown = [
    `💳 <b>Изменение баланса на Робот Рекрутер</b>`,
    `🆔 <b>Операция:</b> ${tgButtonCopy(params.txId, params.txId)}`,
    tgTable(["Показатель", "Значение"], rows),
    `📊 <b>Назначение:</b> ${escRich(params.description || "Изменение баланса по аккаунту")}`,
    params.note && params.note !== params.description ? `📌 <b>Детали:</b> ${escRich(params.note)}` : "",
    tgButtonRow([tgButtonUrl("💰 Открыть баланс и тариф", tariffUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml =
    `<b>💳 Изменение баланса на Робот Рекрутер</b>\n` +
    `💰 <b>${escRich(params.amountStr)}</b>\n` +
    `📊 ${escRich(params.description || params.note || "Изменение баланса")}`;

  return {
    markdown,
    media: [],
    fallbackHtml,
    fallbackButton: { text: "💰 Открыть баланс и тариф", url: tariffUrl },
  };
}

export function buildLowBalanceOrLimitRichPayload(params: {
  kind: "low_balance_rr" | "low_general_limits" | "low_vacancy_limits";
  title: string;
  rows: string[][];
  description: string;
  buttonText: string;
  buttonUrl: string;
  links?: CompanyVacancyLinks | null;
}): RichMessagePayload {
  const header = params.links ? renderRichCompanyVacancyHeader(params.links) : "";
  const markdown = [
    `${params.kind === "low_balance_rr" ? "💳" : "📉"} <b>${escRich(params.title)}</b>`,
    header,
    tgTable(["Показатель", "Текущее значение"], params.rows),
    escRich(params.description),
    tgButtonRow([tgButtonUrl(params.buttonText, params.buttonUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = `<b>${escRich(params.title)}</b>\n${escRich(params.description)}`;
  return {
    markdown,
    media: [],
    fallbackHtml,
    fallbackButton: { text: params.buttonText, url: params.buttonUrl },
  };
}

export function buildRobokassaPaymentRichPayload(params: {
  invId: string;
  empName: string;
  empPublicId: string;
  rub: number;
  totalAdded: number;
  dateStr: string;
}): RichMessagePayload {
  const markdown = [
    `⚡ <b>Успешная оплата через Робокассу!</b>`,
    `🧾 <b>Счёт:</b> ${tgButtonCopy(`#${params.invId}`, `#${params.invId}`)}`,
    `👤 <b>Работодатель:</b> ${escRich(params.empName)} (ID: ${tgButtonCopy(
      params.empPublicId,
      params.empPublicId
    )})`,
    tgTable(
      ["Параметр платежа", "Значение"],
      [
        ["Оплачено", `${params.rub.toLocaleString("ru-RU")} ₽`],
        ["Зачислено на баланс", `+${params.totalAdded.toLocaleString("ru-RU")} RR`],
        ["Позиция в чеке", "Цифровые единицы RR (НДС: без НДС)"],
        ["Время оплаты", params.dateStr],
      ]
    ),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml =
    `<b>⚡ Успешная оплата через Робокассу!</b>\n` +
    `🧾 Счёт #${escRich(params.invId)}\n` +
    `👤 ${escRich(params.empName)}\n` +
    `💵 ${params.rub} ₽ → +${params.totalAdded} RR`;

  return {
    markdown,
    media: [],
    fallbackHtml,
  };
}
