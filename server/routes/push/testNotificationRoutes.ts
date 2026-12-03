import crypto from "crypto";
import type { Router, Request, Response } from "express";
import { getProTalkDB } from "../../db";
import { resolveActor } from "./pushRoutes";
import {
  buildEmployerCrmUrl,
  collectTelegramTargetsFromConfig,
  extractRequestOriginUrl,
  getPublicAppUrl,
} from "../../services/telegram";
import {
  getUserPushSubscriptions,
  parseNotificationsConfig,
  parseVacancyNotificationsConfig,
  sendWebPushToOwner,
} from "../../services/push/pushService";
import { resolveVacancyResponsibleEmployers } from "../../services/notifications/vacancyResponsiblesResolver";
import {
  buildCertificateReadyBellMeta,
  buildCertificateReadyRichPayload,
  buildInterviewResultBellMeta,
  buildInterviewResultRichPayload,
  buildInterviewStageBellMeta,
  buildInterviewStageRichPayload,
  buildLowBalanceOrLimitRichPayload,
  buildNewCandidateBellMeta,
  buildNewCandidateRichPayload,
  buildTrainingProgressBellMeta,
  buildTrainingProgressRichPayload,
  buildTransactionEmployerRichPayload,
  escRich,
  loadCandidateRichSnapshot,
  renderHtmlCompanyVacancyLines,
  renderRichCompanyVacancyHeader,
  resolveCompanyAndVacancyLinks,
  sendTelegramRichMessage,
  tgBlockquoteExpandable,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgTable,
  type CompanyVacancyLinks,
  type LoadedCandidateSnapshot,
  type RichMessagePayload,
} from "../../services/telegramRich";

function buildCandidateResultRichPayload(params: {
  kind: string;
  title: string;
  links: CompanyVacancyLinks;
  profileUrl: string;
  rows: string[][];
  summary: string;
  ctaText: string;
}): RichMessagePayload {
  const header = renderRichCompanyVacancyHeader(params.links);
  const emoji =
    params.kind === "certificate_issued"
      ? "🏆"
      : params.kind === "training_progress"
      ? "🎓"
      : params.kind === "hire_decision"
      ? "🤝"
      : "📋";
  const markdown = [
    `${emoji} <b>${escRich(params.title)}</b>`,
    header,
    tgTable(["Показатель", "Значение"], params.rows),
    params.summary ? tgDetails("💬 Подробности", tgBlockquoteExpandable(escRich(params.summary)), false) : "",
    tgButtonRow([tgButtonUrl(params.ctaText, params.profileUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = [
    `${emoji} <b>${escRich(params.title)}</b>`,
    renderHtmlCompanyVacancyLines(params.links),
    escRich(params.summary),
  ]
    .filter(Boolean)
    .join("\n");

  return {
    markdown,
    media: [],
    fallbackHtml,
    fallbackButton: { text: params.ctaText, url: params.profileUrl },
  };
}

function prefixTestTitle(title: string): string {
  const clean = String(title || "").trim();
  return clean.startsWith("🧪") ? clean : `🧪 Тест: ${clean}`;
}

function decorateTestPayload(payload: RichMessagePayload): RichMessagePayload {
  const banner = `🧪 <b>Тестовое уведомление</b> <i>(проверка доставки и оформления)</i>`;
  return {
    ...payload,
    markdown: `${banner}\n\n${payload.markdown}`,
    fallbackHtml: `🧪 <b>Тестовое уведомление</b>\n\n${payload.fallbackHtml}`,
  };
}

async function resolveEmployerSampleData(db: any, actor: any, projectId?: string | null, originDomain?: string | null) {
  let projRow: any = null;
  if (projectId) {
    const cleanPid = String(projectId).replace(/^vac_?/i, "").trim();
    projRow = await db.get(
      `SELECT * FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? OR slug = ? OR id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
      [String(projectId), String(projectId), String(projectId), cleanPid, cleanPid]
    );
  }
  if (!projRow) {
    const empIds = Array.from(new Set([actor.ownerId, actor.ownerPublicId].filter(Boolean).map(String)));
    if (empIds.length > 0) {
      const ph = empIds.map(() => "?").join(", ");
      projRow = await db.get(
        `SELECT * FROM projects
         WHERE (employer_id IN (${ph})
            OR CAST(employer_public_id AS TEXT) IN (${ph})
            OR responsible_employer_id IN (${ph}))
           AND deleted_at IS NULL
         ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST
         LIMIT 1`,
        [...empIds, ...empIds, ...empIds]
      );
    }
  }

  // Strictly match candidate ONLY to the resolved projectId so companies/vacancies never leak data into each other
  let candRow: any = null;
  if (projRow?.id) {
    candRow = await db.get(
      `SELECT * FROM candidates
       WHERE project_id = ? OR project_id = ?
       ORDER BY
         CASE WHEN avatar_url IS NOT NULL AND TRIM(avatar_url) NOT IN ('', 'null', 'undefined') THEN 0 ELSE 1 END ASC,
         overall_score DESC NULLS LAST,
         created_at DESC NULLS LAST
       LIMIT 1`,
      [String(projRow.id), String(projRow.public_id || projRow.id)]
    );
  } else if (!projectId) {
    const empIds = Array.from(new Set([actor.ownerId, actor.ownerPublicId].filter(Boolean).map(String)));
    if (empIds.length > 0) {
      const ph = empIds.map(() => "?").join(", ");
      candRow = await db.get(
        `SELECT * FROM candidates
         WHERE employer_id IN (${ph})
         ORDER BY
           CASE WHEN avatar_url IS NOT NULL AND TRIM(avatar_url) NOT IN ('', 'null', 'undefined') THEN 0 ELSE 1 END ASC,
           overall_score DESC NULLS LAST,
           created_at DESC NULLS LAST
         LIMIT 1`,
        empIds
      );
    }
  }

  const links = await resolveCompanyAndVacancyLinks(db, {
    projectId: projRow?.id || projectId || null,
    projRow,
    companyId: projRow?.company_id || null,
    fallbackCompanyName: actor.row?.company_name || "Ваша компания",
    fallbackRoleName: projRow?.role_name || "Вакансия",
    originDomain,
  });

  return { projRow, candRow, links };
}

function buildFallbackSnapshot(actor: any, projRow: any, links: any, includeScores: boolean): LoadedCandidateSnapshot {
  const empPub = String(actor.ownerPublicId || actor.ownerId || "100001").replace(/^emp-?/i, "");
  const vacTitle = String(links?.vacancyName || projRow?.role_name || "Вакансия").trim();
  const compTitle = String(links?.companyName || "Компания").trim();
  return {
    candRow: { id: "test-cand", public_id: "200001", full_name: "Александр Смирнов (тестовый кандидат)" },
    scoreRow: null,
    projRow,
    links,
    candId: "test-cand",
    candPub: "200001",
    fullName: "Александр Смирнов (тестовый кандидат)",
    contacts: {
      phone: "+7 999 123-45-67",
      email: "candidate.test@example.com",
      telegram: "test_candidate_rr",
    },
    resumeScore: includeScores ? 86 : null,
    checklistScore: includeScores ? 90 : null,
    situationsScore: includeScores ? 84 : null,
    overallScore: includeScores ? 87 : null,
    passScore: Number(projRow?.interview_pass_score ?? 70),
    resumeFeedback: {
      summary: `Подтверждён релевантный опыт по профилю вакансии «${vacTitle}» в компании «${compTitle}».`,
      strengths: ["Уверенное выполнение целевых KPI", "Чёткая структура самопрезентации"],
      gaps: ["Уточнить детали предыдущих проектов на собеседовании"],
    },
    checklistFeedback: {
      summary: `Высокое соответствие обязательным требованиям вакансии «${vacTitle}».`,
      strengths: ["Соответствие ключевым условиям и инструментам"],
      gaps: [],
    },
    situationsFeedback: {
      summary: `Грамотное решение практических кейсов по стандартам компании «${compTitle}».`,
      strengths: ["Уверенная аргументация и инициатива в диалоге"],
      gaps: ["Стоит быстрее переходить к фиксации следующего шага"],
    },
    overallVerdict: `Кандидат успешно прошёл отбор на вакансию «${vacTitle}» (${compTitle}) и готов к обучению.`,
    overallRecommendation: `Рекомендуем пригласить кандидата на финальное знакомство с руководителем компании «${compTitle}».`,
    trainingStages: {
      professional: { stage: "professional", title: "Профессия", bestScore: 92, lastScore: 92, passed: true, summary: "Отлично усвоен профессиональный блок." },
      product: { stage: "product", title: "Продукт", bestScore: 88, lastScore: 88, passed: true, summary: `Свободно ориентируется в продуктах компании «${compTitle}».` },
      systems: { stage: "systems", title: "Системы", bestScore: 95, lastScore: 95, passed: true, summary: "Уверенное знание регламентов и рабочих систем." },
    },
    trainingSummaryText: `Все три модуля обучения для компании «${compTitle}» по вакансии «${vacTitle}» пройдены с высоким баллом.`,
    trainingRecommendation: `Готов к выходу на стажировку по вакансии «${vacTitle}».`,
    trainingLearnedTopics: [`Стандарты работы в компании «${compTitle}»`, "Ключевые рабочие сценарии", "Внутренние регламенты и отчётность"],
    trainingPracticeReadiness: "Высокая готовность к практике",
    avatarPublicUrl: null,
    resumePublicUrl: null,
    resumeFilename: "Резюме_тест.pdf",
    resumeIsExternal: false,
    audioPublicUrl: null,
    avatarMedia: null,
    resumeMedia: null,
    audioMedia: null,
    ...(empPub ? {} : {}),
  };
}

async function resolveTelegramTestTargets(params: {
  db: any;
  actor: any;
  projectId?: string | null;
  vacancyCustomEnabled?: boolean;
  responsibleIdsOverride?: string[];
  telegramTargetsOverride?: {
    telegram_user_ids?: string;
    telegram_group_ids?: string;
    telegram_channel_ids?: string;
  };
}): Promise<{ targets: string[]; source: string }> {
  const { db, actor, projectId, vacancyCustomEnabled, responsibleIdsOverride, telegramTargetsOverride } = params;
  const cfg = parseNotificationsConfig(actor.row?.notifications_config, actor.role);

  if (actor.role === "candidate") {
    const mergedCfg = {
      telegram_user_ids: telegramTargetsOverride?.telegram_user_ids ?? cfg.telegram_user_ids,
      telegram_group_ids: telegramTargetsOverride?.telegram_group_ids ?? cfg.telegram_group_ids,
      telegram_channel_ids: telegramTargetsOverride?.telegram_channel_ids ?? cfg.telegram_channel_ids,
    };
    const fallbackPersonal =
      telegramTargetsOverride?.telegram_user_ids !== undefined
        ? undefined
        : actor.row?.telegram_id || actor.row?.social_telegram;
    return {
      targets: collectTelegramTargetsFromConfig(mergedCfg, fallbackPersonal),
      source: "candidate_profile",
    };
  }

  // Vacancy scope
  if (projectId) {
    const cleanPid = String(projectId).replace(/^vac_?/i, "").trim();
    const projRow = await db.get(
      `SELECT id, public_id, slug, employer_id, responsible_employer_id, responsible_employer_ids, company_id, role_name, notifications_config
       FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? OR slug = ? OR id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
      [String(projectId), String(projectId), String(projectId), cleanPid, cleanPid]
    );
    const effectiveProj = projRow ? { ...projRow } : { id: String(projectId) };
    if (Array.isArray(responsibleIdsOverride) && responsibleIdsOverride.length > 0) {
      effectiveProj.responsible_employer_ids = JSON.stringify(responsibleIdsOverride);
      effectiveProj.responsible_employer_id = responsibleIdsOverride[0];
    }

    const vacCfg = parseVacancyNotificationsConfig(projRow?.notifications_config, cfg);
    const isCustom = vacancyCustomEnabled !== undefined ? Boolean(vacancyCustomEnabled) : vacCfg.custom_enabled;

    if (telegramTargetsOverride) {
      const overrideTargets = collectTelegramTargetsFromConfig({
        telegram_user_ids: telegramTargetsOverride.telegram_user_ids,
        telegram_group_ids: telegramTargetsOverride.telegram_group_ids,
        telegram_channel_ids: telegramTargetsOverride.telegram_channel_ids,
      });
      if (overrideTargets.length > 0) {
        return { targets: overrideTargets, source: "vacancy_test_override" };
      }
    }

    if (isCustom) {
      const customCfg = {
        telegram_user_ids: vacCfg.telegram_user_ids,
        telegram_group_ids: vacCfg.telegram_group_ids,
        telegram_channel_ids: vacCfg.telegram_channel_ids,
      };
      const customTargets = collectTelegramTargetsFromConfig(customCfg);
      if (customTargets.length > 0) {
        return { targets: customTargets, source: "vacancy_custom" };
      }
    }

    const responsibles = await resolveVacancyResponsibleEmployers(db, effectiveProj, actor.ownerId);
    const combined = new Map<string, string>();
    const addList = (list: string[]) => {
      for (const t of list) {
        const key = t.toLowerCase();
        if (!combined.has(key)) combined.set(key, t);
      }
    };
    for (const resp of responsibles) {
      const empCfg = parseNotificationsConfig(resp.empRow?.notifications_config, "employer");
      addList(collectTelegramTargetsFromConfig(empCfg, resp.empRow?.telegram_chat_id));
    }
    if (combined.size === 0) {
      addList(collectTelegramTargetsFromConfig(cfg, actor.row?.telegram_chat_id));
    }
    return {
      targets: Array.from(combined.values()),
      source: isCustom ? "vacancy_responsibles_fallback" : "vacancy_responsibles_profile",
    };
  }

  // Employer profile scope
  const effCfg = {
    telegram_user_ids: telegramTargetsOverride?.telegram_user_ids ?? cfg.telegram_user_ids,
    telegram_group_ids: telegramTargetsOverride?.telegram_group_ids ?? cfg.telegram_group_ids,
    telegram_channel_ids: telegramTargetsOverride?.telegram_channel_ids ?? cfg.telegram_channel_ids,
  };
  const fallbackPersonal =
    telegramTargetsOverride?.telegram_user_ids !== undefined ? undefined : actor.row?.telegram_chat_id;

  return {
    targets: collectTelegramTargetsFromConfig(effCfg, fallbackPersonal),
    source: telegramTargetsOverride ? "profile_unsaved_override" : "profile_saved",
  };
}

export function registerTestNotificationRoutes(pushRouter: Router) {
  pushRouter.post("/notifications/test-event", async (req: Request, res: Response) => {
    try {
      const db = await getProTalkDB();
      const actor = await resolveActor(db, req);
      if (!actor) {
        return res.status(401).json({ ok: false, error: "unauthorized", message: "Требуется авторизация" });
      }

      const eventKey = String(req.body?.eventKey || "new_candidate").trim();
      const channel = String(req.body?.channel || "telegram").trim().toLowerCase() as
        | "telegram"
        | "bell"
        | "push";
      const projectId = req.body?.projectId ? String(req.body.projectId).trim() : null;
      const vacancyCustomEnabled =
        typeof req.body?.vacancyCustomEnabled === "boolean" ? req.body.vacancyCustomEnabled : undefined;
      const responsibleIdsOverride = Array.isArray(req.body?.responsibleIdsOverride)
        ? req.body.responsibleIdsOverride.map(String)
        : undefined;
      const telegramTargetsOverride = req.body?.telegramTargetsOverride || undefined;

      if (!["telegram", "bell", "push"].includes(channel)) {
        return res.status(400).json({ ok: false, error: "invalid_channel", message: "Неизвестный канал теста" });
      }

      const empPub = String(actor.ownerPublicId || actor.ownerId || "").replace(/^emp-?/i, "");
      const candPubSelf = String(actor.ownerPublicId || actor.ownerId || "").replace(/^cand(idate)?-?/i, "");
      const dateStr = new Date().toLocaleString("ru-RU", { timeZone: "Europe/Moscow" });
      const originDomain = extractRequestOriginUrl(req);
      const appBase = getPublicAppUrl(originDomain);

      let payload: RichMessagePayload | null = null;
      let bellKind = eventKey;
      let bellTitle = "Тестовое уведомление";
      let bellBody = "Проверка уведомления прошла успешно.";
      let bellLink =
        actor.role === "candidate"
          ? `${appBase}/cand${candPubSelf}/profile`
          : buildEmployerCrmUrl(empPub, null, originDomain);
      let bellMeta: Record<string, any> = { test: true, eventKey };
      let pushImage: string | null = null;

      if (actor.role === "candidate") {
        const candSnap = await loadCandidateRichSnapshot(db, {
          candidateOrId: actor.row,
          projectId: actor.row?.project_id || null,
          includeAvatar: false,
          includeResumeMedia: false,
          includeAudioMedia: false,
          originDomain,
        });
        const profUrl = `${getPublicAppUrl(candSnap.originDomain || originDomain)}/cand${candPubSelf}/profile`;
        bellLink = profUrl;

        if (eventKey === "interview_result") {
          bellKind = "interview";
          bellTitle = prefixTestTitle("Итоги ИИ-интервью (87/100)");
          bellBody = `Компания «${candSnap.links.companyName}», вакансия «${candSnap.links.vacancyName}». Вы успешно прошли отбор.`;
          bellMeta = { ...buildInterviewResultBellMeta(candSnap, true, 87, 70, profUrl), test: true };
          payload = buildCandidateResultRichPayload({
            kind: "interview_result",
            title: "Итоги вашего ИИ-интервью",
            links: candSnap.links,
            profileUrl: profUrl,
            rows: [
              ["Итоговый балл", "87/100"],
              ["Проходной порог", "70/100"],
              ["Результат", "Допущены к обучению"],
            ],
            summary: "Вы уверенно проявили себя на всех этапах интервью и допущены к корпоративному обучению.",
            ctaText: "🎓 Перейти к обучению",
          });
        } else if (eventKey === "training_progress") {
          bellKind = "training";
          bellTitle = prefixTestTitle("Прохождение этапа обучения (92/100)");
          bellBody = `Этап «Продукт» по вакансии «${candSnap.links.vacancyName}» успешно сдан.`;
          bellMeta = {
            company_name: candSnap.links.companyName,
            company_url: candSnap.links.companyUrl,
            vacancy_name: candSnap.links.vacancyName,
            vacancy_url: candSnap.links.vacancyUrl,
            test: true,
          };
          payload = buildCandidateResultRichPayload({
            kind: "training_progress",
            title: "Результат аттестации по обучению",
            links: candSnap.links,
            profileUrl: profUrl,
            rows: [
              ["Модуль", "Этап 2: Продукт"],
              ["Балл", "92/100"],
              ["Статус", "Аттестация пройдена"],
            ],
            summary: "Отличная работа! Можете переходить к следующему модулю.",
            ctaText: "📘 Открыть обучение",
          });
        } else if (eventKey === "certificate_issued") {
          bellKind = "certificate";
          bellTitle = prefixTestTitle("Электронный сертификат выдан!");
          bellBody = `Поздравляем! Вы завершили все 3 этапа обучения для компании «${candSnap.links.companyName}».`;
          bellMeta = {
            certified: true,
            company_name: candSnap.links.companyName,
            company_url: candSnap.links.companyUrl,
            vacancy_name: candSnap.links.vacancyName,
            vacancy_url: candSnap.links.vacancyUrl,
            test: true,
          };
          payload = buildCandidateResultRichPayload({
            kind: "certificate_issued",
            title: "Ваш электронный сертификат готов!",
            links: candSnap.links,
            profileUrl: profUrl,
            rows: [
              ["Сертификат", "Выдан"],
              ["Статус", "Передан работодателю"],
            ],
            summary: "Все три этапа корпоративного обучения успешно пройдены.",
            ctaText: "🏆 Открыть сертификат",
          });
        } else {
          bellKind = "hire_decision";
          bellTitle = prefixTestTitle("Приглашение на финальное знакомство");
          bellBody = `Работодатель «${candSnap.links.companyName}» приглашает вас на следующий этап по вакансии «${candSnap.links.vacancyName}».`;
          bellMeta = {
            company_name: candSnap.links.companyName,
            company_url: candSnap.links.companyUrl,
            vacancy_name: candSnap.links.vacancyName,
            vacancy_url: candSnap.links.vacancyUrl,
            test: true,
          };
          payload = buildCandidateResultRichPayload({
            kind: "hire_decision",
            title: "Решение работодателя по вашему отклику",
            links: candSnap.links,
            profileUrl: profUrl,
            rows: [
              ["Статус", "Приглашение на знакомство"],
              ["Компания", candSnap.links.companyName],
            ],
            summary: "Менеджер вакансии изучил ваш профиль и приглашает вас на созвон.",
            ctaText: "👤 Открыть кабинет кандидата",
          });
        }
      } else {
        // Employer events
        const { projRow, candRow, links } = await resolveEmployerSampleData(db, actor, projectId, originDomain);
        const needAvatar =
          eventKey === "interview_stages" ||
          eventKey === "interview_reject" ||
          eventKey === "interview_success" ||
          eventKey === "certificate_ready";
        const needResume =
          eventKey === "new_candidate" ||
          eventKey === "interview_stages" ||
          eventKey === "interview_reject" ||
          eventKey === "interview_success" ||
          eventKey === "certificate_ready";
        const needAudio =
          eventKey === "interview_reject" ||
          eventKey === "interview_success" ||
          eventKey === "certificate_ready";

        const snap = candRow
          ? await loadCandidateRichSnapshot(db, {
              candidateOrId: candRow,
              projectId: projRow?.id || projectId || null,
              projRow,
              includeAvatar: needAvatar,
              includeResumeMedia: needResume,
              includeAudioMedia: needAudio,
              originDomain,
            })
          : buildFallbackSnapshot(actor, projRow, links, eventKey !== "new_candidate");

        const crmOrigin = snap.originDomain || originDomain;
        const crmUrl = buildEmployerCrmUrl(empPub, snap.candPub, crmOrigin);
        const effAppBase = getPublicAppUrl(crmOrigin);
        const tariffUrl = empPub ? `${effAppBase}/emp${empPub}/tariff` : `${effAppBase}/emp`;
        const projectsUrl = empPub ? `${effAppBase}/emp${empPub}/projects` : `${effAppBase}/emp`;

        if (eventKey === "new_candidate") {
          bellKind = "new_candidate";
          bellTitle = prefixTestTitle(`Новый отклик: ${snap.fullName}`);
          bellBody = `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Кандидат зарегистрировался на вакансию.`;
          bellLink = crmUrl;
          bellMeta = { ...buildNewCandidateBellMeta(snap, crmUrl, "Форма регистрации (тест)"), test: true };
          payload = buildNewCandidateRichPayload(snap, crmUrl, "Форма регистрации (тест)");
        } else if (eventKey === "interview_stages") {
          bellKind = "interview_stage";
          const stScore = snap.situationsScore ?? snap.checklistScore ?? snap.resumeScore ?? 85;
          bellTitle = prefixTestTitle(`Ролевые ситуации: ${snap.fullName} (${stScore}/100)`);
          bellBody = `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Этап оценён на ${stScore} из 100 баллов.`;
          bellLink = crmUrl;
          bellMeta = { ...buildInterviewStageBellMeta(snap, "Ситуации", stScore, crmUrl), test: true };
          payload = buildInterviewStageRichPayload(snap, "Ситуации", stScore, crmUrl);
        } else if (eventKey === "interview_reject") {
          bellKind = "interview_reject";
          const ov = snap.overallScore !== null && snap.overallScore < snap.passScore ? snap.overallScore : 54;
          bellTitle = prefixTestTitle(`Интервью Отказ: ${snap.fullName} (${ov}/100)`);
          bellBody = `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Итог трёх этапов: ${ov} из 100 (проходной: ${snap.passScore}).`;
          bellLink = crmUrl;
          bellMeta = { ...buildInterviewResultBellMeta(snap, false, ov, snap.passScore, crmUrl), test: true };
          pushImage = snap.avatarPublicUrl || null;
          payload = buildInterviewResultRichPayload(snap, false, ov, snap.passScore, crmUrl);
        } else if (eventKey === "interview_success") {
          bellKind = "interview_success";
          const ov = snap.overallScore !== null && snap.overallScore >= snap.passScore ? snap.overallScore : 88;
          bellTitle = prefixTestTitle(`Интервью Успех: ${snap.fullName} (${ov}/100)`);
          bellBody = `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Итог трёх этапов: ${ov} из 100 (проходной: ${snap.passScore}).`;
          bellLink = crmUrl;
          bellMeta = { ...buildInterviewResultBellMeta(snap, true, ov, snap.passScore, crmUrl), test: true };
          pushImage = snap.avatarPublicUrl || null;
          payload = buildInterviewResultRichPayload(snap, true, ov, snap.passScore, crmUrl);
        } else if (eventKey === "training_progress") {
          bellKind = "training";
          const ctx = {
            stageLabel: "Этап 2: Продукт",
            normStage: "product",
            totalEarned: 92,
            totalScore: 100,
            passed: true,
            scoreByMod: {
              professional: snap.trainingStages.professional.bestScore ?? 90,
              product: 92,
              systems: snap.trainingStages.systems.bestScore ?? 88,
            },
            attemptSummary: "Кандидат уверенно ответил на вопросы по продукту и ключевым сценариям.",
          };
          bellTitle = prefixTestTitle(`Обучение (Этап 2: Продукт): ${snap.fullName}`);
          bellBody = `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». 92/100 (Сдан).`;
          bellLink = crmUrl;
          bellMeta = { ...buildTrainingProgressBellMeta(snap, ctx, crmUrl), test: true };
          payload = buildTrainingProgressRichPayload(snap, ctx, crmUrl);
        } else if (eventKey === "certificate_ready") {
          bellKind = "certificate";
          const scoreByMod = {
            professional: snap.trainingStages.professional.bestScore ?? 92,
            product: snap.trainingStages.product.bestScore ?? 88,
            systems: snap.trainingStages.systems.bestScore ?? 95,
          };
          bellTitle = prefixTestTitle(`Сертификат Готов: ${snap.fullName}`);
          bellBody = `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Кандидат успешно прошёл ИИ-интервью и все 3 этапа обучения.`;
          bellLink = crmUrl;
          bellMeta = { ...buildCertificateReadyBellMeta(snap, scoreByMod, crmUrl), test: true };
          pushImage = snap.avatarPublicUrl || null;
          payload = await buildCertificateReadyRichPayload(db, snap, scoreByMod, crmUrl);
        } else if (eventKey === "balance_change") {
          bellKind = "balance";
          bellTitle = prefixTestTitle("Изменение баланса: +500 RR");
          bellBody = "На ваш баланс зачислено +500 RR (тестовая проверка финансового уведомления).";
          bellLink = tariffUrl;
          bellMeta = {
            amount_rr: 500,
            finance_rows: [
              { label: "Сумма операции", from: "1 000 RR", to: "1 500 RR", delta: "+500 RR" },
              { label: "Основание", from: "—", to: "Тест пополнения", delta: "Успешно" },
            ],
            button_text: "Открыть баланс и тариф",
            test: true,
          };
          payload = buildTransactionEmployerRichPayload({
            txId: `TEST-${Date.now().toString().slice(-6)}`,
            empRouteId: empPub || "100007",
            amountStr: "+500 RR",
            limitsDeltaStr: "Интервью: +5 шт.",
            description: "Тестовая операция изменения баланса и лимитов",
            note: "Проверка формата Rich-уведомлений в Telegram",
            dateStr,
          });
        } else if (eventKey === "low_balance_rr") {
          bellKind = "low_balance_rr";
          const cfg = parseNotificationsConfig(actor.row?.notifications_config, "employer");
          const thr = Number(cfg.thresholds?.low_balance_rr ?? 100);
          bellTitle = prefixTestTitle(`Низкий баланс RR: 45 RR`);
          bellBody = `На балансе осталось 45 RR при пороге предупреждения ${thr} RR.`;
          bellLink = tariffUrl;
          bellMeta = {
            finance_rows: [{ label: "Текущий баланс", from: "45 RR", to: `Порог ${thr} RR`, delta: "Пополните счёт" }],
            button_text: "Пополнить баланс",
            test: true,
          };
          payload = buildLowBalanceOrLimitRichPayload({
            kind: "low_balance_rr",
            title: "Низкий баланс RR",
            rows: [
              ["Текущий остаток", "45 RR"],
              ["Установленный порог", `${thr} RR`],
            ],
            description: "Пополните баланс, чтобы сервисы ИИ-рекрутинга работали без остановок.",
            buttonText: "💳 Пополнить баланс",
            buttonUrl: tariffUrl,
          });
        } else if (eventKey === "low_general_limits") {
          bellKind = "low_general_limits";
          const cfg = parseNotificationsConfig(actor.row?.notifications_config, "employer");
          const thr = Number(cfg.thresholds?.low_general_limits ?? 10);
          bellTitle = prefixTestTitle("Мало общих лимитов: 4 шт.");
          bellBody = `В общем пуле осталось 4 шт. (Интервью: 2, Обучения: 2) при пороге ${thr} шт.`;
          bellLink = tariffUrl;
          bellMeta = {
            finance_rows: [
              { label: "Интервью в пуле", from: "2 шт.", to: `Порог ${thr}`, delta: "Пополните лимит" },
              { label: "Обучения в пуле", from: "2 шт.", to: "Итого 4", delta: "Общий пул" },
            ],
            button_text: "Пополнить лимиты",
            test: true,
          };
          payload = buildLowBalanceOrLimitRichPayload({
            kind: "low_general_limits",
            title: "Заканчиваются общие лимиты кабинета",
            rows: [
              ["Осталось в общем пуле", "4 шт."],
              ["Лимиты интервью", "2 шт."],
              ["Лимиты обучения", "2 шт."],
              ["Установленный порог", `${thr} шт.`],
            ],
            description: "Докупите лимиты в кабинете, чтобы не прерывать потоки интервью и обучения.",
            buttonText: "📊 Пополнить лимиты",
            buttonUrl: tariffUrl,
          });
        } else {
          // low_vacancy_limits or fallback
          bellKind = "low_vacancy_limits";
          const cfg = parseNotificationsConfig(actor.row?.notifications_config, "employer");
          const thr = Number(cfg.thresholds?.low_vacancy_limits ?? 10);
          bellTitle = prefixTestTitle(`Мало лимитов по вакансии «${links.vacancyName}»: 3 шт.`);
          bellBody = `Компания «${links.companyName}», вакансия «${links.vacancyName}». Осталось 3 шт. при пороге ${thr} шт.`;
          bellLink = projectsUrl;
          bellMeta = {
            company_name: links.companyName,
            company_url: links.companyUrl,
            vacancy_name: links.vacancyName,
            vacancy_url: links.vacancyUrl,
            finance_rows: [
              { label: "Интервью по вакансии", from: "17 исп.", to: "2 ост.", delta: "19" },
              { label: "Обучения по вакансии", from: "9 исп.", to: "1 ост.", delta: "10" },
            ],
            button_text: "Добавить лимиты вакансии",
            test: true,
          };
          payload = buildLowBalanceOrLimitRichPayload({
            kind: "low_vacancy_limits",
            title: "Заканчиваются лимиты по вакансии",
            links,
            rows: [
              ["Осталось всего", "3 шт."],
              ["Интервью (остаток)", "2 шт."],
              ["Обучения (остаток)", "1 шт."],
              ["Установленный порог", `${thr} шт.`],
            ],
            description: "Распределите дополнительные лимиты на вакансию, чтобы новые кандидаты могли проходить отбор.",
            buttonText: "📊 Добавить лимиты вакансии",
            buttonUrl: projectsUrl,
          });
        }
      }

      if (channel === "bell") {
        const notifId = `notif_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
        await db.run(
          `INSERT INTO notifications (id, user_id, user_role, kind, title, body, link, meta_json, created_at, recipient_kind, candidate_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?)`,
          [
            notifId,
            actor.ownerId,
            actor.role,
            bellKind,
            bellTitle,
            bellBody,
            bellLink,
            JSON.stringify({ ...bellMeta, test: true }),
            actor.role,
            actor.role === "candidate" ? actor.ownerId : null,
          ]
        );
        return res.json({
          ok: true,
          channel: "bell",
          eventKey,
          bellId: notifId,
          message: "Тест отправлен в колокольчик",
        });
      }

      if (channel === "push") {
        const subs = await getUserPushSubscriptions(db, actor.role, actor.allIds);
        if (subs.length === 0) {
          return res.json({
            ok: false,
            channel: "push",
            eventKey,
            sent: 0,
            failed: 0,
            removed: 0,
            subscriptionsCount: 0,
            message: "На этом устройстве нет активной Push-подписки. Нажмите «Включить Push» вверху настроек.",
          });
        }
        const pushRes = await sendWebPushToOwner(db, {
          ownerType: actor.role,
          ownerIds: actor.allIds,
          title: bellTitle,
          body: bellBody,
          url: bellLink,
          tag: `rr-test-${eventKey}-${Date.now()}`,
          image: pushImage,
          actions: [{ action: "open", title: "Открыть", url: bellLink }],
          data: { kind: bellKind, eventKey, test: true, ...(bellMeta || {}) },
        });
        return res.json({
          ok: pushRes.sent > 0,
          channel: "push",
          eventKey,
          ...pushRes,
          subscriptionsCount: subs.length,
          message:
            pushRes.sent > 0
              ? `Push отправлен (${pushRes.sent} устр.)`
              : "Push не доставлен: браузер отклонил подписку или она устарела.",
        });
      }

      // Telegram Rich dispatch across all configured personal/group/channel targets
      const { targets, source } = await resolveTelegramTestTargets({
        db,
        actor,
        projectId,
        vacancyCustomEnabled,
        responsibleIdsOverride,
        telegramTargetsOverride,
      });

      if (targets.length === 0) {
        return res.json({
          ok: false,
          channel: "telegram",
          eventKey,
          source,
          sent: 0,
          total: 0,
          targets: [],
          message: "Не заданы цели Telegram (укажите личный ID, группу -100... или @канал).",
        });
      }

      const testPayload = decorateTestPayload(payload!);
      const targetResults: Array<{ target: string; ok: boolean; messageId?: number | null; error?: string }> = [];
      let sent = 0;

      for (const chatId of targets) {
        const sendRes = await sendTelegramRichMessage({ chatId, payload: testPayload });
        if (sendRes.ok) sent++;
        targetResults.push({
          target: chatId,
          ok: Boolean(sendRes.ok),
          messageId: sendRes.messageId || null,
          error: sendRes.error,
        });
      }

      const failedTargets = targetResults.filter((t) => !t.ok);
      return res.json({
        ok: sent > 0,
        channel: "telegram",
        eventKey,
        source,
        sent,
        failed: failedTargets.length,
        total: targets.length,
        targets: targetResults,
        message:
          sent === targets.length
            ? `Отправлено в Telegram (${sent}/${targets.length}): ${targets.join(", ")}`
            : sent > 0
            ? `Отправлено частично (${sent}/${targets.length}). Ошибки: ${failedTargets
                .map((f) => `${f.target} (${f.error || "ошибка"})`)
                .join("; ")}`
            : `Не удалось отправить в Telegram: ${failedTargets
                .map((f) => `${f.target} (${f.error || "ошибка"})`)
                .join("; ")}`,
      });
    } catch (err: any) {
      console.error("[TestNotificationRoutes] Error:", err);
      return res.status(500).json({
        ok: false,
        error: err?.message || "test_event_failed",
        message: err?.message || "Ошибка тестовой отправки уведомления",
      });
    }
  });
}
