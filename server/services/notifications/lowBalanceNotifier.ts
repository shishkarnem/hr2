import type { PgDBWrapper } from "../../db";

async function resolveEmployerRow(db: PgDBWrapper, employerOrId: any): Promise<any | null> {
  if (!employerOrId) return null;
  if (typeof employerOrId === "object" && employerOrId.id) {
    const fresh = await db.get(`SELECT * FROM employers WHERE id = ? LIMIT 1`, [String(employerOrId.id)]);
    return fresh || employerOrId;
  }
  const raw = String(employerOrId).trim();
  if (!raw) return null;
  const clean = raw.replace(/^emp-?/i, "").trim();
  return await db.get(
    `SELECT * FROM employers WHERE id = ? OR CAST(public_id AS TEXT) = ? OR id = ? OR CAST(public_id AS TEXT) = ? OR user_id = ? LIMIT 1`,
    [raw, raw, `emp-${clean}`, clean, raw]
  );
}

async function hasRecentThresholdAlert(
  db: PgDBWrapper,
  empId: string,
  kind: string,
  subKey?: string
): Promise<boolean> {
  try {
    const row = subKey
      ? await db.get(
          `SELECT id FROM notifications
           WHERE user_id = ? AND user_role = 'employer' AND kind = ? AND meta_json LIKE ?
             AND created_at >= NOW() - INTERVAL '6 hours'
           LIMIT 1`,
          [empId, kind, `%"${subKey}"%`]
        )
      : await db.get(
          `SELECT id FROM notifications
           WHERE user_id = ? AND user_role = 'employer' AND kind = ?
             AND created_at >= NOW() - INTERVAL '6 hours'
           LIMIT 1`,
          [empId, kind]
        );
    return Boolean(row?.id);
  } catch {
    return false;
  }
}

async function sendDirectEmployerRichTargets(
  emp: any,
  cfg: any,
  payloadBuilder: () => Promise<import("../telegramRich/core/types").RichMessagePayload> | import("../telegramRich/core/types").RichMessagePayload
) {
  const { collectTelegramTargetsFromConfig } = await import("../telegram");
  const { sendTelegramRichMessage } = await import("../telegramRich");
  const targets = collectTelegramTargetsFromConfig(cfg, emp.telegram_chat_id);
  if (targets.length === 0) return;
  const payload = await payloadBuilder();
  for (const chatId of targets) {
    try {
      await sendTelegramRichMessage({ chatId, payload });
    } catch {}
  }
}

export async function checkEmployerLowBalanceRR(
  db: PgDBWrapper,
  employerOrId: any,
  prevBalance?: number
) {
  try {
    const emp = await resolveEmployerRow(db, employerOrId);
    if (!emp) return;

    const { parseNotificationsConfig, dispatchUserNotification, isChannelEnabledForEvent } = await import(
      "../push/pushService"
    );
    const cfg = parseNotificationsConfig(emp.notifications_config, "employer");
    const threshold = Math.max(0, Number(cfg.thresholds?.low_balance_rr ?? 100));
    if (threshold <= 0) return;

    const currentBal = Number(emp.balance ?? 0);
    if (currentBal >= threshold) return;

    const crossedJustNow = prevBalance !== undefined && prevBalance >= threshold;
    if (!crossedJustNow && (await hasRecentThresholdAlert(db, String(emp.id), "low_balance_rr"))) {
      return;
    }

    const empPub = String(emp.public_id || emp.id || "").replace(/^emp-?/i, "");
    const link = empPub ? `/emp${empPub}/tariff` : "/emp";
    const roundedBal = Math.round(currentBal);

    const financeRows = [
      { label: "Текущий баланс", from: `${roundedBal} RR`, to: `Порог ${threshold} RR`, delta: "Пополните счёт" },
    ];

    const dispatched = await dispatchUserNotification(db, {
      ownerType: "employer",
      ownerIds: [String(emp.id), String(emp.public_id || ""), String(emp.user_id || "")].filter(Boolean),
      eventKey: "low_balance_rr",
      kind: "low_balance_rr",
      title: `Низкий баланс RR: ${roundedBal} RR`,
      body: `На вашем балансе осталось ${roundedBal} RR — ниже установленного порога ${threshold} RR.`,
      link,
      meta: { balance: roundedBal, threshold, finance_rows: financeRows, button_text: "Пополнить баланс" },
      pushActions: [{ action: "topup", title: "Пополнить баланс", url: link }],
    });

    if (isChannelEnabledForEvent(dispatched.config, "low_balance_rr", "telegram")) {
      const { buildLowBalanceOrLimitRichPayload } = await import("../telegramRich");
      await sendDirectEmployerRichTargets(emp, dispatched.config, () =>
        buildLowBalanceOrLimitRichPayload({
          kind: "low_balance_rr",
          title: "Низкий баланс RR",
          rows: [
            ["Текущий остаток", `${roundedBal} RR`],
            ["Установленный порог", `${threshold} RR`],
          ],
          description: "Пополните баланс, чтобы сервисы ИИ-рекрутинга работали без остановок.",
          buttonText: "💳 Пополнить баланс",
          buttonUrl: link,
        })
      );
    }
  } catch (err: any) {
    console.warn("[checkEmployerLowBalanceRR] Notice:", err?.message || err);
  }
}

export async function checkEmployerLowGeneralLimits(
  db: PgDBWrapper,
  employerOrId: any,
  prevTotal?: number
) {
  try {
    const emp = await resolveEmployerRow(db, employerOrId);
    if (!emp) return;

    const { parseNotificationsConfig, dispatchUserNotification, isChannelEnabledForEvent } = await import(
      "../push/pushService"
    );
    const cfg = parseNotificationsConfig(emp.notifications_config, "employer");
    const threshold = Math.max(0, Number(cfg.thresholds?.low_general_limits ?? 10));
    if (threshold <= 0) return;

    const intCredits = Math.max(0, Number(emp.interview_credits ?? 0));
    const trainCredits = Math.max(0, Number(emp.training_credits ?? 0));
    const totalCredits = intCredits + trainCredits;
    if (totalCredits >= threshold) return;

    const crossedJustNow = prevTotal !== undefined && prevTotal >= threshold;
    if (!crossedJustNow && (await hasRecentThresholdAlert(db, String(emp.id), "low_general_limits"))) {
      return;
    }

    const empPub = String(emp.public_id || emp.id || "").replace(/^emp-?/i, "");
    const link = empPub ? `/emp${empPub}/tariff` : "/emp";

    const financeRows = [
      { label: "Интервью в пуле", from: `${intCredits} шт.`, to: `Порог ${threshold}`, delta: "Пополните лимит" },
      { label: "Обучения в пуле", from: `${trainCredits} шт.`, to: `Итого ${totalCredits}`, delta: "Общий пул" },
    ];

    const dispatched = await dispatchUserNotification(db, {
      ownerType: "employer",
      ownerIds: [String(emp.id), String(emp.public_id || ""), String(emp.user_id || "")].filter(Boolean),
      eventKey: "low_general_limits",
      kind: "low_general_limits",
      title: `Мало общих лимитов: ${totalCredits} шт.`,
      body: `В общем пуле осталось ${totalCredits} шт. (Интервью: ${intCredits}, Обучения: ${trainCredits}) при пороге ${threshold} шт.`,
      link,
      meta: {
        interview_credits: intCredits,
        training_credits: trainCredits,
        total: totalCredits,
        threshold,
        finance_rows: financeRows,
        button_text: "Пополнить лимиты",
      },
      pushActions: [{ action: "topup_limits", title: "Пополнить лимиты", url: link }],
    });

    if (isChannelEnabledForEvent(dispatched.config, "low_general_limits", "telegram")) {
      const { buildLowBalanceOrLimitRichPayload } = await import("../telegramRich");
      await sendDirectEmployerRichTargets(emp, dispatched.config, () =>
        buildLowBalanceOrLimitRichPayload({
          kind: "low_general_limits",
          title: "Заканчиваются общие лимиты кабинета",
          rows: [
            ["Осталось в общем пуле", `${totalCredits} шт.`],
            ["Лимиты интервью", `${intCredits} шт.`],
            ["Лимиты обучения", `${trainCredits} шт.`],
            ["Установленный порог", `${threshold} шт.`],
          ],
          description: "Докупите лимиты в кабинете, чтобы не прерывать потоки интервью и обучения.",
          buttonText: "📊 Пополнить лимиты",
          buttonUrl: link,
        })
      );
    }
  } catch (err: any) {
    console.warn("[checkEmployerLowGeneralLimits] Notice:", err?.message || err);
  }
}

export async function checkVacancyLowLimits(
  db: PgDBWrapper,
  projectId: string | number,
  fallbackEmpId?: string,
  prevRem?: number,
  originDomain?: string | null
) {
  try {
    if (!projectId) return;
    const proj = await db.get(
      `SELECT id, public_id, slug, employer_id, responsible_employer_id, responsible_employer_ids, company_id, role_name,
              interview_limit, max_interviews, interview_used, training_limit, max_trainings, training_used, notifications_config
       FROM projects
       WHERE id = ? OR CAST(public_id AS TEXT) = ?
       LIMIT 1`,
      [String(projectId), String(projectId)]
    );
    if (!proj) return;

    const iLimit = Math.max(0, Number(proj.interview_limit ?? proj.max_interviews ?? 0));
    const tLimit = Math.max(0, Number(proj.training_limit ?? proj.max_trainings ?? 0));
    if (iLimit <= 0 && tLimit <= 0) return;

    const iUsed = Math.max(0, Number(proj.interview_used ?? 0));
    const tUsed = Math.max(0, Number(proj.training_used ?? 0));
    const remI = iLimit > 0 ? Math.max(0, iLimit - iUsed) : 0;
    const remT = tLimit > 0 ? Math.max(0, tLimit - tUsed) : 0;
    const totalRem = remI + remT;

    const { resolveVacancyResponsibleEmployers } = await import("./vacancyResponsiblesResolver");
    const responsibles = await resolveVacancyResponsibleEmployers(db, proj, fallbackEmpId);
    if (responsibles.length === 0) return;

    const { resolveCompanyAndVacancyLinks, buildLowBalanceOrLimitRichPayload, sendVacancyTelegramRichNotification } =
      await import("../telegramRich");
    const links = await resolveCompanyAndVacancyLinks(db, { projectId: proj.id, projRow: proj, originDomain });

    const {
      parseNotificationsConfig,
      parseVacancyNotificationsConfig,
      isVacancyChannelEnabledForEvent,
      dispatchUserNotification,
    } = await import("../push/pushService");
    const primaryProfileCfg = responsibles[0]?.empRow
      ? parseNotificationsConfig(responsibles[0].empRow.notifications_config, "employer")
      : null;
    const vacCfg = parseVacancyNotificationsConfig(proj.notifications_config, primaryProfileCfg);
    const vacancyOverrides = vacCfg.custom_enabled
      ? {
          bell: isVacancyChannelEnabledForEvent(vacCfg, "low_vacancy_limits", "bell"),
          push: isVacancyChannelEnabledForEvent(vacCfg, "low_vacancy_limits", "push"),
        }
      : undefined;

    const roleName = links.vacancyName || String(proj.role_name || "Вакансия");
    let anyTriggeredTelegram = false;
    let firstTriggerThreshold = 10;
    let primaryLink = "/emp";

    const financeRows = [
      { label: "Интервью по вакансии", from: `${iUsed} исп.`, to: iLimit > 0 ? `${remI} ост.` : "Без лимита", delta: `${iLimit}` },
      { label: "Обучения по вакансии", from: `${tUsed} исп.`, to: tLimit > 0 ? `${remT} ост.` : "Без лимита", delta: `${tLimit}` },
    ];

    for (const resp of responsibles) {
      const emp = resp.empRow;
      const cfg = parseNotificationsConfig(emp?.notifications_config, "employer");
      const threshold = Math.max(0, Number(cfg.thresholds?.low_vacancy_limits ?? 10));
      if (threshold <= 0 || totalRem >= threshold) continue;

      const crossedJustNow = prevRem !== undefined && prevRem >= threshold;
      if (!crossedJustNow && (await hasRecentThresholdAlert(db, String(emp.id), "low_vacancy_limits", String(proj.id)))) {
        continue;
      }

      const empPub = String(emp.public_id || emp.id || "").replace(/^emp-?/i, "");
      const link = empPub ? `/emp${empPub}/projects` : "/emp";
      if (!anyTriggeredTelegram) {
        firstTriggerThreshold = threshold;
        primaryLink = link;
      }

      await dispatchUserNotification(db, {
        ownerType: "employer",
        ownerIds: [String(emp.id), String(emp.public_id || ""), String(emp.user_id || "")].filter(Boolean),
        eventKey: "low_vacancy_limits",
        kind: "low_vacancy_limits",
        title: `Мало лимитов по вакансии «${roleName}»: ${totalRem} шт.`,
        body: `Компания «${links.companyName}», вакансия «${roleName}». Осталось ${totalRem} шт. (Интервью: ${
          iLimit > 0 ? remI : "—"
        }, Обучения: ${tLimit > 0 ? remT : "—"}) при пороге ${threshold} шт.`,
        link,
        meta: {
          project_id: proj.id,
          rem_interview: remI,
          rem_training: remT,
          total: totalRem,
          threshold,
          company_name: links.companyName,
          company_url: links.companyUrl,
          vacancy_name: links.vacancyName,
          vacancy_url: links.vacancyUrl,
          finance_rows: financeRows,
          button_text: "Добавить лимиты вакансии",
        },
        pushActions: [
          { action: "add_limits", title: "Добавить лимиты", url: link },
          { action: "open_vacancy", title: "Вакансия", url: links.vacancyUrl },
        ],
        channelOverrides: vacancyOverrides,
      });
      anyTriggeredTelegram = true;
    }

    if (anyTriggeredTelegram) {
      const hourBucket = Math.floor(Date.now() / (3600 * 1000));
      await sendVacancyTelegramRichNotification(
        db,
        String(proj.id),
        () =>
          buildLowBalanceOrLimitRichPayload({
            kind: "low_vacancy_limits",
            title: "Заканчиваются лимиты по вакансии",
            links,
            rows: [
              ["Осталось всего", `${totalRem} шт.`],
              ["Интервью (остаток)", iLimit > 0 ? `${remI} шт.` : "Без лимита"],
              ["Обучения (остаток)", tLimit > 0 ? `${remT} шт.` : "Без лимита"],
              ["Установленный порог", `${firstTriggerThreshold} шт.`],
            ],
            description: "Распределите дополнительные лимиты на вакансию, чтобы новые кандидаты могли проходить отбор.",
            buttonText: "📊 Добавить лимиты вакансии",
            buttonUrl: primaryLink,
          }),
        {
          eventKey: "low_vacancy_limits",
          dedupKey: `low_vac_${totalRem}_${hourBucket}`,
        }
      );
    }
  } catch (err: any) {
    console.warn("[checkVacancyLowLimits] Notice:", err?.message || err);
  }
}
