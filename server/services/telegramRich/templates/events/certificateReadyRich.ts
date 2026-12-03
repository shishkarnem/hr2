import type { PgDBWrapper } from "../../../../db";
import type { RichMediaAttachment, RichMessagePayload, RichNotificationMeta, RichScoreRow } from "../../core/types";
import {
  escRich,
  formatAiMarkdownForRich,
  normalizeAiMarkdownText,
  tgAudio,
  tgButtonCopy,
  tgButtonRow,
  tgButtonUrl,
  tgCollage,
  tgDetails,
  tgDocument,
  tgPhoto,
  tgTable,
} from "../../core/markdownBuilder";
import {
  renderHtmlCompanyVacancyLines,
  renderRichCompanyVacancyHeader,
} from "../../core/landingLinks";
import { resolveBrandOrCertificatePhoto } from "../../media/badgeGenerator";
import {
  buildCandidateContactsHtml,
  extractCandidateProfileFields,
  formatCandidateProfileMarkdown,
  formatFeedbackBulletsMarkdown,
  type LoadedCandidateSnapshot,
} from "../recruiting/candidateDataLoader";

function buildCertificateCombinedRows(
  snap: LoadedCandidateSnapshot,
  scoreByMod: { professional?: number | null; product?: number | null; systems?: number | null }
): RichScoreRow[] {
  const prof = scoreByMod.professional ?? snap.trainingStages.professional.bestScore;
  const prod = scoreByMod.product ?? snap.trainingStages.product.bestScore;
  const sys = scoreByMod.systems ?? snap.trainingStages.systems.bestScore;

  const trainVals = [prof, prod, sys].filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  const trainAvg = trainVals.length ? Math.round(trainVals.reduce((a, b) => a + b, 0) / trainVals.length) : null;

  return [
    {
      label: "1. Скрининг резюме",
      score: snap.resumeScore != null ? `${snap.resumeScore}/100` : "—",
      status: snap.resumeScore != null ? "Зачтено" : "—",
    },
    {
      label: "2. Чек-лист",
      score: snap.checklistScore != null ? `${snap.checklistScore}/100` : "—",
      status: snap.checklistScore != null ? "Зачтено" : "—",
    },
    {
      label: "3. Ролевые ситуации",
      score: snap.situationsScore != null ? `${snap.situationsScore}/100` : "—",
      status: snap.situationsScore != null ? "Зачтено" : "—",
    },
    {
      label: "4. Модуль «Профессия»",
      score: prof != null ? `${Math.round(prof)}` : "—",
      status: "Сертифицирован",
    },
    {
      label: "5. Модуль «Продукт»",
      score: prod != null ? `${Math.round(prod)}` : "—",
      status: "Сертифицирован",
    },
    {
      label: "6. Модуль «Системы»",
      score: sys != null ? `${Math.round(sys)}` : "—",
      status: "Сертифицирован",
    },
    {
      label: "7. Общий итог",
      score: `И: ${snap.overallScore ?? "—"} / О: ${trainAvg ?? "—"}`,
      status: "Готов к выходу",
    },
  ];
}

function buildInterviewStageDetailsMarkdown(snap: LoadedCandidateSnapshot): string {
  const parts: string[] = [];
  const overallText = snap.trainingInterviewSummary || snap.overallVerdict || "";
  const normOverall = normalizeAiMarkdownText(overallText);
  const normResume = normalizeAiMarkdownText(snap.resumeFeedback.summary);

  if (overallText) {
    parts.push(`**Общий итог интервью${snap.overallScore != null ? ` (${snap.overallScore}/100)` : ""}:**\n\n${formatAiMarkdownForRich(overallText)}`);
  }

  const dedupedResume =
    normOverall && normResume && normOverall === normResume
      ? { ...snap.resumeFeedback, summary: "" }
      : snap.resumeFeedback;

  const resumeBlock = formatFeedbackBulletsMarkdown(
    `1. Скрининг резюме${snap.resumeScore != null ? ` (${snap.resumeScore}/100)` : ""}`,
    dedupedResume
  );
  const checklistBlock = formatFeedbackBulletsMarkdown(
    `2. Чек-лист${snap.checklistScore != null ? ` (${snap.checklistScore}/100)` : ""}`,
    snap.checklistFeedback
  );
  const situationsBlock = formatFeedbackBulletsMarkdown(
    `3. Ролевые ситуации${snap.situationsScore != null ? ` (${snap.situationsScore}/100)` : ""}`,
    snap.situationsFeedback
  );

  if (resumeBlock) parts.push(resumeBlock);
  if (checklistBlock) parts.push(checklistBlock);
  if (situationsBlock) parts.push(situationsBlock);

  return parts.filter(Boolean).join("\n\n");
}

/**
 * Single Rich message for `certificate_ready` (Interview + All 3 Training Stages completed).
 * Uses <tg-collage> when candidate avatar + brand/certificate badge are present,
 * 7-row combined results table, collapsed Interview stages summary BEFORE collapsed Training summary,
 * collapsed candidate profile fields, and preserved AI Markdown without truncation.
 */
export async function buildCertificateReadyRichPayload(
  db: PgDBWrapper,
  snap: LoadedCandidateSnapshot,
  scoreByMod: { professional?: number | null; product?: number | null; systems?: number | null },
  crmUrl: string
): Promise<RichMessagePayload> {
  const header = renderRichCompanyVacancyHeader(snap.links);
  const badgeMedia = snap.avatarMedia
    ? await resolveBrandOrCertificatePhoto(
        db,
        snap.links.companyLogoUrl,
        snap.links.companyName
      )
    : null;

  const media: RichMediaAttachment[] = [];
  const collageItems: Array<{ mediaId: string; type: "photo" }> = [];
  if (snap.avatarMedia) {
    media.push(snap.avatarMedia);
    collageItems.push({ mediaId: snap.avatarMedia.id, type: "photo" });
    if (badgeMedia) {
      media.push(badgeMedia);
      collageItems.push({ mediaId: badgeMedia.id, type: "photo" });
    }
  }
  if (snap.resumeMedia) media.push(snap.resumeMedia);
  if (snap.audioMedia) media.push(snap.audioMedia);

  const visualBlock =
    collageItems.length > 1
      ? tgCollage(collageItems)
      : collageItems.length === 1
      ? tgPhoto(collageItems[0].mediaId, snap.fullName)
      : "";

  const rows = buildCertificateCombinedRows(snap, scoreByMod);
  const tableHtml = tgTable(
    ["Этап пути кандидата", "Балл", "Итог"],
    rows.map((r) => [r.label, r.score, r.status])
  );

  const stageSummariesList = (["professional", "product", "systems"] as const)
    .map((k) => {
      const st = snap.trainingStages[k];
      if (!st?.summary) return "";
      const sc = st.bestScore ?? st.lastScore;
      return `### ${escRich(st.title)}${sc != null ? ` (${Math.round(sc)}/100)` : ""}\n\n${formatAiMarkdownForRich(st.summary)}`;
    })
    .filter(Boolean);

  const finalRec = snap.trainingRecommendation || snap.overallRecommendation || snap.overallVerdict || "";
  const normFinal = normalizeAiMarkdownText(finalRec);
  const normTrainSum = normalizeAiMarkdownText(snap.trainingSummaryText);

  const interviewDetailsBody = buildInterviewStageDetailsMarkdown(snap);
  const contactsHtml = buildCandidateContactsHtml(snap.contacts);

  const trainingDetailsParts: string[] = [];
  if (snap.trainingSummaryText && (!normFinal || normTrainSum !== normFinal)) {
    trainingDetailsParts.push(`### Общий итог обучения\n\n${formatAiMarkdownForRich(snap.trainingSummaryText)}`);
  }
  if (stageSummariesList.length > 0) {
    trainingDetailsParts.push(`### Разбор этапов обучения\n\n${stageSummariesList.join("\n\n")}`);
  }
  if (Array.isArray(snap.trainingLearnedTopics) && snap.trainingLearnedTopics.length > 0) {
    trainingDetailsParts.push(
      `### Усвоенные темы\n\n${snap.trainingLearnedTopics.map((t) => `- ${formatAiMarkdownForRich(t)}`).join("\n")}`
    );
  }
  if (Array.isArray(snap.trainingWeakTopics) && snap.trainingWeakTopics.length > 0) {
    trainingDetailsParts.push(
      `### Темы для внимания\n\n${snap.trainingWeakTopics.map((t) => `- ${formatAiMarkdownForRich(t)}`).join("\n")}`
    );
  }
  if (snap.trainingPracticeReadiness) {
    trainingDetailsParts.push(`**Готовность к практике:**\n\n${formatAiMarkdownForRich(snap.trainingPracticeReadiness)}`);
  }
  if (snap.resumeMedia) {
    trainingDetailsParts.push(`📎 **Резюме кандидата:**\n\n${tgDocument(snap.resumeMedia.id)}`);
  } else if (snap.resumePublicUrl) {
    trainingDetailsParts.push(`🔗 **Резюме:** ${tgButtonUrl("Открыть резюме", snap.resumePublicUrl)}`);
  }
  if (snap.audioMedia) {
    trainingDetailsParts.push(`🎙 **Голосовой ответ:**\n\n${tgAudio(snap.audioMedia.id)}`);
  }

  const profileRows =
    snap.profileFieldsFull ?? extractCandidateProfileFields(snap.candRow, snap.projRow, { excludeLargeFields: false });
  const profileMd = formatCandidateProfileMarkdown(profileRows);

  const bottomButtons: string[] = [tgButtonUrl("🏆 Открыть сертификат и итоги в CRM", crmUrl, "primary")];
  if (snap.contacts.telegram) {
    bottomButtons.push(tgButtonUrl("💬 Пригласить в Telegram", `https://t.me/${snap.contacts.telegram}`));
  } else if (snap.contacts.phone) {
    bottomButtons.push(tgButtonCopy("📞 Копировать телефон", snap.contacts.phone));
  }

  const markdown = [
    visualBlock,
    `🏆 <b>Сертификат готов — кандидат завершил все этапы!</b>`,
    `👤 <b>Кандидат:</b> ${escRich(snap.fullName)} (ID: ${escRich(snap.candPub)})`,
    header,
    contactsHtml,
    tableHtml,
    interviewDetailsBody
      ? tgDetails("Подробное саммари этапов интервью", interviewDetailsBody, false)
      : "",
    trainingDetailsParts.length
      ? tgDetails("Подробный отчёт обучения, темы и файлы кандидата", trainingDetailsParts.join("\n\n"), false)
      : "",
    profileMd
      ? tgDetails("Анкета и дополнительные контакты кандидата", profileMd, false)
      : "",
    finalRec
      ? tgDetails("💬 Рекомендация руководителю", formatAiMarkdownForRich(finalRec), false)
      : "",
    tgButtonRow(bottomButtons, "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = [
    `🏆 <b>Сертификат Готов!</b>`,
    `👤 ${escRich(snap.fullName)}`,
    renderHtmlCompanyVacancyLines(snap.links),
    `✅ Интервью и все 3 этапа обучения успешно пройдены.`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    markdown,
    media,
    fallbackHtml,
    fallbackButton: { text: "🏆 Открыть сертификат в CRM", url: crmUrl },
  };
}

export function buildCertificateReadyBellMeta(
  snap: LoadedCandidateSnapshot,
  scoreByMod: { professional?: number | null; product?: number | null; systems?: number | null },
  crmUrl: string
): RichNotificationMeta {
  const sections: NonNullable<RichNotificationMeta["sections"]> = [];

  const interviewItems: string[] = [];
  if (snap.resumeFeedback.summary) {
    interviewItems.push(`1. Скрининг резюме${snap.resumeScore != null ? ` (${snap.resumeScore}/100)` : ""}: ${snap.resumeFeedback.summary}`);
  }
  if (snap.checklistFeedback.summary) {
    interviewItems.push(`2. Чек-лист${snap.checklistScore != null ? ` (${snap.checklistScore}/100)` : ""}: ${snap.checklistFeedback.summary}`);
  }
  if (snap.situationsFeedback.summary) {
    interviewItems.push(`3. Ролевые ситуации${snap.situationsScore != null ? ` (${snap.situationsScore}/100)` : ""}: ${snap.situationsFeedback.summary}`);
  }
  const interviewOverall = snap.trainingInterviewSummary || snap.overallVerdict || "";
  if (interviewOverall || interviewItems.length > 0) {
    sections.push({
      title: "Подробное саммари этапов интервью",
      summary: interviewOverall,
      items: interviewItems,
      expanded: false,
    });
  }

  const stageItems = (["professional", "product", "systems"] as const)
    .map((k) => {
      const st = snap.trainingStages[k];
      if (!st?.summary) return "";
      const sc = st.bestScore ?? st.lastScore;
      return `${st.title}${sc != null ? ` (${Math.round(sc)}/100)` : ""}: ${st.summary}`;
    })
    .filter(Boolean);

  if (snap.trainingSummaryText || snap.trainingLearnedTopics.length > 0 || snap.trainingPracticeReadiness) {
    sections.push({
      title: "Итоговый разбор обучения",
      summary: snap.trainingSummaryText || snap.trainingPracticeReadiness,
      items: [...snap.trainingLearnedTopics, ...stageItems],
      expanded: false,
    });
  } else if (stageItems.length > 0) {
    sections.push({
      title: "Разбор этапов обучения",
      summary: "",
      items: stageItems,
      expanded: false,
    });
  }

  const profileRows =
    snap.profileFieldsFull ?? extractCandidateProfileFields(snap.candRow, snap.projRow, { excludeLargeFields: false });
  if (profileRows.length > 0) {
    sections.push({
      title: "Анкета и дополнительные контакты кандидата",
      summary: "",
      items: profileRows.map((r) => `${r.label}: ${r.value}`),
      expanded: false,
    });
  }

  const fallbackVerdict =
    snap.trainingRecommendation ||
    snap.overallRecommendation ||
    snap.overallVerdict ||
    "Кандидат успешно прошёл ИИ-интервью и все 3 этапа обучения и готов к выходу.";

  return {
    candidate_id: snap.candPub,
    candidate_name: snap.fullName,
    certified: true,
    project_id: snap.links.vacancyId,
    company_name: snap.links.companyName,
    company_url: snap.links.companyUrl,
    vacancy_name: snap.links.vacancyName,
    vacancy_url: snap.links.vacancyUrl,
    avatar_url: snap.avatarPublicUrl,
    resume_url: snap.resumePublicUrl,
    resume_name: snap.resumeFilename,
    resume_is_external: snap.resumeIsExternal,
    audio_url: snap.audioPublicUrl,
    contacts: snap.contacts,
    scores: scoreByMod,
    scores_table: buildCertificateCombinedRows(snap, scoreByMod),
    sections,
    verdict: fallbackVerdict,
    crm_url: crmUrl,
  };
}
