export interface FormattedAdminTransaction {
  isLimitTx: boolean;
  limitLabel: string;
  limitDelta: number | null;
  amountRR: number;
  amountDisplay: string;
  amountSubLabel: string;
  typeLabel: string;
  typeSubLabel: string;
  primaryNote: string;
  secondaryNote: string;
  searchTitle: string;
}

const LIMIT_FIELD_LABEL_MAP: Record<string, string> = {
  interview_credits: "ИИ-Интервью",
  interviews: "ИИ-Интервью",
  interview_limit: "ИИ-Интервью",
  max_interviews: "ИИ-Интервью",
  training_credits: "ИИ-Обучения",
  trainings: "ИИ-Обучения",
  training_limit: "ИИ-Обучения",
  max_trainings: "ИИ-Обучения",
  landing_credits: "ИИ-Вакансии",
  landings: "ИИ-Вакансии",
  vacancies: "ИИ-Вакансии",
  vacancies_limit: "ИИ-Вакансии",
  max_vacancies: "ИИ-Вакансии",
  interview_setup_credits: "ИИ-Системы найма",
  interview_systems: "ИИ-Системы найма",
  interviewsystems: "ИИ-Системы найма",
  training_setup_credits: "ИИ-Системы обучения",
  training_systems: "ИИ-Системы обучения",
  trainingsystems: "ИИ-Системы обучения",
};

function normalizeExtractedLimitLabel(raw: string): string {
  const s = raw.trim();
  const low = s.toLowerCase();
  if (!low) return "";
  if (low.includes("лендинг") || low.includes("ваканси")) return "ИИ-Вакансии";
  if (low.includes("систем") && (low.includes("найм") || low.includes("интервью"))) {
    return "ИИ-Системы найма";
  }
  if (low.includes("систем") && low.includes("обучен")) {
    return "ИИ-Системы обучения";
  }
  if (low === "интервью" || low === "ии-интервью") return "ИИ-Интервью";
  if (low === "обучения" || low === "обучение" || low === "ии-обучения") return "ИИ-Обучения";
  return s;
}

export function resolveTransactionLimitLabel(tx: Record<string, any>): string {
  const rawKey = String(tx?.type_limits ?? "")
    .trim()
    .toLowerCase();
  if (rawKey && LIMIT_FIELD_LABEL_MAP[rawKey]) {
    return LIMIT_FIELD_LABEL_MAP[rawKey];
  }

  const combined = `${String(tx?.description ?? "")} ${String(tx?.note ?? "")}`.trim();
  if (!combined) return rawKey || "";

  const quoted = combined.match(/«([^»]+)»/);
  if (quoted?.[1]) {
    return normalizeExtractedLimitLabel(quoted[1]);
  }

  const colonMatch = combined.match(
    /:\s*(ИИ-[^(:\n]+|Вакансии\s*\(лендинги\)|Системы\s+найма|Системы\s+обучения|Интервью|Обучения)/i
  );
  if (colonMatch?.[1]) {
    return normalizeExtractedLimitLabel(colonMatch[1]);
  }

  const low = combined.toLowerCase();
  if (low.includes("ии-лендинг") || low.includes("вакансии (лендинги)")) return "ИИ-Вакансии";
  if (low.includes("ии-система интервью") || low.includes("системы найма")) {
    return "ИИ-Системы найма";
  }
  if (low.includes("ии-система обучения") || low.includes("системы обучения")) {
    return "ИИ-Системы обучения";
  }
  if (low.includes("интервью")) return "ИИ-Интервью";
  if (low.includes("обучени")) return "ИИ-Обучения";

  return rawKey || "";
}

export function resolveTransactionLimitDelta(
  tx: Record<string, any>,
  amountRR: number
): number | null {
  if (
    tx?.amount_limits !== undefined &&
    tx?.amount_limits !== null &&
    String(tx.amount_limits).trim() !== ""
  ) {
    const num = Number(tx.amount_limits);
    if (Number.isFinite(num) && num !== 0) return num;
  }

  const rawType = String(tx?.type ?? "")
    .trim()
    .toLowerCase();
  const rawBalance = String(tx?.type_balance ?? "")
    .trim()
    .toLowerCase();
  const text = `${String(tx?.description ?? "")} ${String(tx?.note ?? "")}`.trim();

  if (amountRR === 0 && (rawBalance === "limits" || rawType === "limit_adjustment")) {
    const parenDelta = text.match(/\(([+-]\d+)\)\s*$/);
    if (parenDelta?.[1]) {
      const parsed = Number(parenDelta[1]);
      if (Number.isFinite(parsed) && parsed !== 0) return parsed;
    }

    const arrowMatch = text.match(/(\d+)\s*(?:→|->)\s*(\d+)/);
    if (arrowMatch?.[1] && arrowMatch?.[2]) {
      const diff = Number(arrowMatch[2]) - Number(arrowMatch[1]);
      if (Number.isFinite(diff) && diff !== 0) return diff;
    }

    if (text.toLowerCase().includes("из лимита")) {
      return -1;
    }

    const spendMatch = text.match(/списание\s+(\d+)\s+лимит/i);
    if (spendMatch?.[1]) {
      const spent = Number(spendMatch[1]);
      if (Number.isFinite(spent) && spent > 0) return -spent;
    }
  }

  return null;
}

function formatSignedCount(value: number): string {
  const formatted = Math.abs(value).toLocaleString("ru-RU");
  if (value > 0) return `+${formatted} шт.`;
  if (value < 0) return `-${formatted} шт.`;
  return "0 шт.";
}

function formatRR(value: number): string {
  return `${value.toLocaleString("ru-RU")} RR`;
}

export function formatAdminTransaction(tx: Record<string, any>): FormattedAdminTransaction {
  const rawType = String(tx?.type ?? "")
    .trim()
    .toLowerCase();
  const rawBalance = String(tx?.type_balance ?? "")
    .trim()
    .toLowerCase();
  const amountRR = Number(tx?.amount_rr ?? 0) || 0;
  const limitDelta = resolveTransactionLimitDelta(tx, amountRR);
  const limitLabel = resolveTransactionLimitLabel(tx);

  const isLimitTx =
    rawType === "limit_adjustment" ||
    rawType === "spend_fixed_credit" ||
    limitDelta !== null ||
    (rawBalance === "limits" && amountRR === 0);

  let amountDisplay = formatRR(amountRR);
  let amountSubLabel = "";

  if (isLimitTx && limitDelta !== null && amountRR === 0) {
    amountDisplay = formatSignedCount(limitDelta);
    amountSubLabel = limitLabel;
  } else if (amountRR !== 0 && limitDelta !== null) {
    amountDisplay = `${formatRR(amountRR)} · ${formatSignedCount(limitDelta)}`;
    amountSubLabel = limitLabel;
  } else if (isLimitTx && limitLabel) {
    amountDisplay = "0 шт.";
    amountSubLabel = limitLabel;
  }

  const typeLabel = (() => {
    if (rawType === "limit_adjustment") {
      if (limitDelta !== null && limitDelta > 0) return "Начисление лимита";
      if (limitDelta !== null && limitDelta < 0) return "Списание лимита";
      return "Корректировка лимитов";
    }
    if (rawType === "spend_fixed_credit") return "Списание лимита";
    if (rawType === "spend_fixed_balance") return "Оплата с баланса";
    if (rawType === "admin" || rawType === "admin_adjustment") return "Корректировка админа";
    if (rawType === "bonus") {
      if (rawBalance === "limits" && amountRR === 0) {
        return limitDelta !== null && limitDelta < 0
          ? "Списание лимита"
          : "Начисление лимита";
      }
      if (rawBalance === "start") return "Стартовый бонус";
      if (rawBalance === "referral") return "Реферальный бонус";
      return "Бонус";
    }
    if (rawType === "purchase" || rawType === "limit_purchase") {
      if (rawBalance === "limits" && amountRR === 0) return "Списание лимита";
      return "Покупка";
    }
    if (rawType === "topup" || rawType === "pay" || rawType === "deposit") return "Пополнение";
    if (rawType === "start") return "Стартовый бонус";
    if (rawType === "referral") return "Реферальный бонус";
    if (rawType === "limits") return "Покупка пакета";
    if (rawType === "expense" || rawType === "ai_cost" || rawType === "spend") return "Списание";
    if (rawType === "test_bonus") return "Тестовый бонус";
    return tx?.type ? String(tx.type) : "Операция";
  })();

  const typeSubLabel = isLimitTx && limitLabel ? limitLabel : "";

  const desc = String(tx?.description ?? "").trim();
  const note = String(tx?.note ?? "").trim();
  const isGenericAdminNote =
    note === "Корректировка администратором" ||
    note === "Корректировка лимита администратором" ||
    note === "Пакетная корректировка лимитов администратором";

  let primaryNote = desc || note || "—";
  let secondaryNote = "";

  if (desc && note && desc !== note) {
    primaryNote = desc;
    if (!isGenericAdminNote) {
      secondaryNote = note;
    }
  }

  if (isLimitTx && limitLabel && primaryNote !== "—" && !primaryNote.toLowerCase().includes(limitLabel.toLowerCase().replace(/^ии-/, ""))) {
    primaryNote = `${limitLabel}: ${primaryNote}`;
  }

  const searchTitle = [primaryNote, secondaryNote, limitLabel].filter(Boolean).join(" — ");

  return {
    isLimitTx,
    limitLabel,
    limitDelta,
    amountRR,
    amountDisplay,
    amountSubLabel,
    typeLabel,
    typeSubLabel,
    primaryNote,
    secondaryNote,
    searchTitle,
  };
}
