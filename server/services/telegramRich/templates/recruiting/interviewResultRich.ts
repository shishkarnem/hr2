import type { RichMediaAttachment, RichMessagePayload, RichNotificationMeta } from "../../core/types";
import {
  escRich,
  formatAiMarkdownForRich,
  normalizeAiMarkdownText,
  tgAudio,
  tgButtonCopy,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgDocument,
  tgPhoto,
  tgTable,
} from "../../core/markdownBuilder";
import {
  renderHtmlCompanyVacancyLines,
  renderRichCompanyVacancyHeader,
} from "../../core/landingLinks";
import {
  buildCandidateContactsHtml,
  buildInterviewScoresRows,
  extractCandidateProfileFields,
  formatCandidateProfileMarkdown,
  formatFeedbackBulletsMarkdown,
  type LoadedCandidateSnapshot,
} from "./candidateDataLoader";

/**
 * Single Rich message covering BOTH interview_success and interview_reject.
 * Avatar is attached ONLY when `passed === true`.
 * When `passed === true`, includes collapsed candidate profile fields (excluding work_experience and education).
 */
export function buildInterviewResultRichPayload(
  snap: LoadedCandidateSnapshot,
  passed: boolean,
  overallScore: number,
  passScore: number,
  crmUrl: string
): RichMessagePayload {
  const roundedOverall = Math.round(Number(overallScore) || 0);
  const header = renderRichCompanyVacancyHeader(snap.links);
  const media: RichMediaAttachment[] = [];
  const showAvatar = Boolean(passed && snap.avatarMedia);
  if (showAvatar && snap.avatarMedia) media.push(snap.avatarMedia);
  if (snap.resumeMedia) media.push(snap.resumeMedia);
  if (snap.audioMedia) media.push(snap.audioMedia);

  const titleEmoji = passed ? "🏆" : "📋";
  const titleText = passed ? "ИИ-интервью пройдено успешно" : "Итоги ИИ-интервью: ниже проходного порога";
  const statusLine = passed
    ? `✅ <b>Статус:</b> Допущен к корпоративному обучению (${roundedOverall}/100 при пороге ${passScore})`
    : `📌 <b>Статус:</b> Ниже проходного порога (${roundedOverall}/100 при пороге ${passScore})`;

  const scoreRows = buildInterviewScoresRows(snap);
  const tableHtml = scoreRows.length
    ? tgTable(
        ["Этап", "Балл", "Оценка"],
        scoreRows.map((r) => [r.label, r.score, r.status])
      )
    : "";

  const contactsHtml = buildCandidateContactsHtml(snap.contacts);

  const verdictText = snap.overallVerdict || snap.overallRecommendation;
  const normVerdict = normalizeAiMarkdownText(verdictText);
  const normResumeSum = normalizeAiMarkdownText(snap.resumeFeedback.summary);
  const dedupedResumeFeedback =
    normVerdict && normResumeSum && normVerdict === normResumeSum
      ? { ...snap.resumeFeedback, summary: "" }
      : snap.resumeFeedback;

  const stageBreakdowns = [
    formatFeedbackBulletsMarkdown("1. Скрининг резюме", dedupedResumeFeedback),
    formatFeedbackBulletsMarkdown("2. Чек-лист", snap.checklistFeedback),
    formatFeedbackBulletsMarkdown("3. Ролевые ситуации", snap.situationsFeedback),
  ].filter(Boolean);

  if (snap.resumeMedia) {
    stageBreakdowns.push(`📎 **Резюме кандидата:**\n\n${tgDocument(snap.resumeMedia.id)}`);
  } else if (snap.resumePublicUrl) {
    stageBreakdowns.push(
      `🔗 **Резюме:** ${tgButtonUrl("Открыть резюме", snap.resumePublicUrl)}`
    );
  }

  if (snap.audioMedia) {
    stageBreakdowns.push(`🎙 **Голосовой ответ:**\n\n${tgAudio(snap.audioMedia.id)}`);
  }

  const compactProfileRows = passed
    ? snap.profileFieldsCompact ??
      extractCandidateProfileFields(snap.candRow, snap.projRow, { excludeLargeFields: true })
    : [];
  const profileMd = passed ? formatCandidateProfileMarkdown(compactProfileRows) : "";

  const bottomButtons: string[] = [tgButtonUrl("🎯 Открыть карточку в CRM", crmUrl, "primary")];
  if (snap.contacts.telegram) {
    bottomButtons.push(tgButtonUrl("💬 Написать в Telegram", `https://t.me/${snap.contacts.telegram}`));
  } else if (snap.contacts.phone) {
    bottomButtons.push(tgButtonCopy("📞 Копировать телефон", snap.contacts.phone));
  }

  const markdown = [
    showAvatar && snap.avatarMedia ? tgPhoto(snap.avatarMedia.id, snap.fullName) : "",
    `${titleEmoji} <b>${escRich(titleText)}</b>`,
    `👤 <b>Кандидат:</b> ${escRich(snap.fullName)} (ID: ${escRich(snap.candPub)})`,
    header,
    statusLine,
    contactsHtml,
    tableHtml,
    stageBreakdowns.length
      ? tgDetails("Детализация по этапам, резюме и файлам", stageBreakdowns.join("\n\n"), false)
      : "",
    profileMd
      ? tgDetails("Анкета и дополнительные контакты кандидата", profileMd, false)
      : "",
    verdictText
      ? tgDetails("💬 Итоговый вывод ИИ", formatAiMarkdownForRich(verdictText), false)
      : "",
    tgButtonRow(bottomButtons, "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = [
    `${titleEmoji} <b>${escRich(titleText)}</b>`,
    `👤 ${escRich(snap.fullName)}`,
    renderHtmlCompanyVacancyLines(snap.links),
    `📊 Итог трёх этапов: <b>${roundedOverall}/100</b> (порог: ${passScore})`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    markdown,
    media,
    fallbackHtml,
    fallbackButton: { text: "🎯 Открыть результаты в CRM", url: crmUrl },
  };
}

export function buildInterviewResultBellMeta(
  snap: LoadedCandidateSnapshot,
  passed: boolean,
  overallScore: number,
  passScore: number,
  crmUrl: string
): RichNotificationMeta {
  const sections: NonNullable<RichNotificationMeta["sections"]> = [];
  if (snap.resumeFeedback.summary || snap.resumeFeedback.strengths.length || snap.resumeFeedback.gaps.length) {
    sections.push({
      title: "1. Скрининг резюме",
      summary: snap.resumeFeedback.summary,
      items: [
        ...snap.resumeFeedback.strengths.map((s) => `Сильная сторона: ${s}`),
        ...snap.resumeFeedback.gaps.map((g) => `Зона внимания: ${g}`),
      ],
      expanded: false,
    });
  }
  if (snap.checklistFeedback.summary || snap.checklistFeedback.strengths.length || snap.checklistFeedback.gaps.length) {
    sections.push({
      title: "2. Чек-лист",
      summary: snap.checklistFeedback.summary,
      items: [
        ...snap.checklistFeedback.strengths.map((s) => `Сильная сторона: ${s}`),
        ...snap.checklistFeedback.gaps.map((g) => `Зона внимания: ${g}`),
      ],
      expanded: false,
    });
  }
  if (snap.situationsFeedback.summary || snap.situationsFeedback.strengths.length || snap.situationsFeedback.gaps.length) {
    sections.push({
      title: "3. Ролевые ситуации",
      summary: snap.situationsFeedback.summary,
      items: [
        ...snap.situationsFeedback.strengths.map((s) => `Сильная сторона: ${s}`),
        ...snap.situationsFeedback.gaps.map((g) => `Зона внимания: ${g}`),
      ],
      expanded: false,
    });
  }

  if (passed) {
    const compactProfileRows =
      snap.profileFieldsCompact ??
      extractCandidateProfileFields(snap.candRow, snap.projRow, { excludeLargeFields: true });
    if (compactProfileRows.length > 0) {
      sections.push({
        title: "Анкета и дополнительные контакты кандидата",
        summary: "",
        items: compactProfileRows.map((r) => `${r.label}: ${r.value}`),
        expanded: false,
      });
    }
  }

  return {
    candidate_id: snap.candPub,
    candidate_name: snap.fullName,
    project_id: snap.links.vacancyId,
    overall_score: Math.round(Number(overallScore) || 0),
    pass_score: passScore,
    passed,
    company_name: snap.links.companyName,
    company_url: snap.links.companyUrl,
    vacancy_name: snap.links.vacancyName,
    vacancy_url: snap.links.vacancyUrl,
    avatar_url: passed ? snap.avatarPublicUrl : null,
    resume_url: snap.resumePublicUrl,
    resume_name: snap.resumeFilename,
    resume_is_external: snap.resumeIsExternal,
    audio_url: snap.audioPublicUrl,
    contacts: snap.contacts,
    scores_table: buildInterviewScoresRows(snap),
    sections,
    verdict: snap.overallVerdict || null,
    recommendation: snap.overallRecommendation || null,
    crm_url: crmUrl,
  };
}
