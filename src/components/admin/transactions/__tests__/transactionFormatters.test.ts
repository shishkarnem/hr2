import { describe, expect, it } from "vitest";
import { formatAdminTransaction } from "../transactionFormatters";

describe("formatAdminTransaction", () => {
  it("formats all 5 limit_adjustment categories with signed unit deltas and hides redundant generic note", () => {
    const cases = [
      {
        type_limits: "training_credits",
        amount_limits: "4",
        description: "Корректировка лимита «Обучения»: 0 → 4 (+4)",
        expectedLabel: "ИИ-Обучения",
        expectedAmount: "+4 шт.",
      },
      {
        type_limits: "interview_credits",
        amount_limits: "4",
        description: "Корректировка лимита «Интервью»: 1 → 5 (+4)",
        expectedLabel: "ИИ-Интервью",
        expectedAmount: "+4 шт.",
      },
      {
        type_limits: "training_setup_credits",
        amount_limits: "3",
        description: "Корректировка лимита «Системы обучения»: 0 → 3 (+3)",
        expectedLabel: "ИИ-Системы обучения",
        expectedAmount: "+3 шт.",
      },
      {
        type_limits: "interview_setup_credits",
        amount_limits: "-2",
        description: "Корректировка лимита «Системы найма»: 5 → 3 (-2)",
        expectedLabel: "ИИ-Системы найма",
        expectedAmount: "-2 шт.",
      },
      {
        type_limits: "landing_credits",
        amount_limits: "6",
        description: "Корректировка лимита «Вакансии (лендинги)»: 0 → 6 (+6)",
        expectedLabel: "ИИ-Вакансии",
        expectedAmount: "+6 шт.",
      },
    ];

    for (const c of cases) {
      const fmt = formatAdminTransaction({
        type: "limit_adjustment",
        type_balance: "limits",
        amount_rr: "0",
        amount_limits: c.amount_limits,
        type_limits: c.type_limits,
        description: c.description,
        note: "Корректировка администратором",
      });

      expect(fmt.isLimitTx).toBe(true);
      expect(fmt.limitLabel).toBe(c.expectedLabel);
      expect(fmt.amountDisplay).toBe(c.expectedAmount);
      expect(fmt.amountSubLabel).toBe(c.expectedLabel);
      expect(fmt.typeSubLabel).toBe(c.expectedLabel);
      expect(fmt.primaryNote).toBe(c.description);
      expect(fmt.secondaryNote).toBe("");
    }
  });

  it("preserves custom admin comment in secondaryNote for limit adjustments", () => {
    const fmt = formatAdminTransaction({
      type: "limit_adjustment",
      type_balance: "limits",
      amount_rr: 0,
      amount_limits: 5,
      type_limits: "interview_credits",
      description: "Корректировка лимита «Интервью»: 1 → 6 (+5 шт.)",
      note: "Бонус за подписку на год",
    });

    expect(fmt.amountDisplay).toBe("+5 шт.");
    expect(fmt.typeLabel).toBe("Начисление лимита");
    expect(fmt.primaryNote).toBe("Корректировка лимита «Интервью»: 1 → 6 (+5 шт.)");
    expect(fmt.secondaryNote).toBe("Бонус за подписку на год");
  });

  it("formats spend_fixed_credit transactions clearly", () => {
    const fmt = formatAdminTransaction({
      type: "spend_fixed_credit",
      type_balance: "limits",
      amount_rr: "0",
      amount_limits: "-1",
      type_limits: "interview_setup_credits",
      description: "Списание 1 лимита: «ИИ-Система интервью»",
      note: "Списание 1 лимита: «ИИ-Система интервью»",
    });

    expect(fmt.isLimitTx).toBe(true);
    expect(fmt.typeLabel).toBe("Списание лимита");
    expect(fmt.limitLabel).toBe("ИИ-Системы найма");
    expect(fmt.amountDisplay).toBe("-1 шт.");
    expect(fmt.amountSubLabel).toBe("ИИ-Системы найма");
  });

  it("parses legacy bonus/purchase limit rows where amount_limits and type_limits are null", () => {
    const legacyBonus = formatAdminTransaction({
      type: "bonus",
      type_balance: "limits",
      amount_rr: "0",
      amount_limits: null,
      type_limits: null,
      description: "Корректировка администратором: Интервью (0 → 1)",
      note: "Корректировка администратором: Интервью (0 → 1)",
    });

    expect(legacyBonus.isLimitTx).toBe(true);
    expect(legacyBonus.limitLabel).toBe("ИИ-Интервью");
    expect(legacyBonus.amountDisplay).toBe("+1 шт.");
    expect(legacyBonus.typeLabel).toBe("Начисление лимита");

    const legacySpend = formatAdminTransaction({
      type: "purchase",
      type_balance: "limits",
      amount_rr: "0",
      amount_limits: null,
      type_limits: null,
      description: "ИИ-Система обучения (из лимита)",
      note: "ИИ-Система обучения (из лимита)",
    });

    expect(legacySpend.isLimitTx).toBe(true);
    expect(legacySpend.limitLabel).toBe("ИИ-Системы обучения");
    expect(legacySpend.amountDisplay).toBe("-1 шт.");
    expect(legacySpend.typeLabel).toBe("Списание лимита");
  });

  it("formats RR balance transactions without treating them as unit limit counts", () => {
    const adminRR = formatAdminTransaction({
      type: "admin",
      type_balance: "admin",
      amount_rr: "5000",
      amount_limits: null,
      type_limits: null,
      description: "Корректировка администратором",
      note: "Корректировка администратором",
    });

    expect(adminRR.isLimitTx).toBe(false);
    expect(adminRR.typeLabel).toBe("Корректировка админа");
    expect(adminRR.amountDisplay).toBe("5\u00A0000 RR");
    expect(adminRR.amountSubLabel).toBe("");

    const purchaseRR = formatAdminTransaction({
      type: "purchase",
      type_balance: "limits",
      amount_rr: "300",
      amount_limits: null,
      type_limits: null,
      description: "ИИ-Система обучения",
      note: "ИИ-Система обучения",
    });

    expect(purchaseRR.isLimitTx).toBe(false);
    expect(purchaseRR.typeLabel).toBe("Покупка");
    expect(purchaseRR.amountDisplay).toBe("300 RR");
  });
});
