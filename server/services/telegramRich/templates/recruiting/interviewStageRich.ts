import type { RichMessagePayload, RichNotificationMeta } from "../../core/types";
import {
  escRich,
  formatAiMarkdownForRich,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgDocument,
  tgTable,
} from "../../core/markdownBuilder";
import {
  renderHtmlCompanyVacancyLines,
  renderRichCompanyVacancyHeader,
} from "../../core/landingLinks";
import {
  buildInterviewScoresRows,
  formatFeedbackBulletsMarkdown,
  type LoadedCandidateSnapshot,
} from "./candidateDataLoader";

export function buildInterviewStageRichPayload(
  snap: LoadedCandidateSnapshot,
  stageName: "Скрининг резюме" | "Чек-лист" | "Ситуации",
  stageScore: number,
  crmUrl: string
): RichMessagePayload {
  const header = renderRichCompanyVacancyHeader(snap.links);
  const roundedScore = Math.round(Number(stageScore) || 0);
  const scoreRows = buildInterviewScoresRows(snap);
  const tableHtml = scoreRows.length
    ? tgTable(
        ["Этап оценки", "Балл", "Статус"],
        scoreRows.map((r) => [r.label, r.score, r.status])
      )
    : "";

  const stageBlock =
    stageName === "Скрининг резюме"
      ? snap.resumeFeedback
      : stageName === "Чек-лист"
      ? snap.checklistFeedback
      : snap.situationsFeedback;

  const feedbackMd = formatFeedbackBulletsMarkdown(`Оценка: ${stageName}`, stageBlock);
  const media = stageName === "Скрининг резюме" && snap.resumeMedia ? [snap.resumeMedia] : [];

  const detailsParts: string[] = [];
  if (feedbackMd) detailsParts.push(feedbackMd);
  if (stageName === "Скрининг резюме") {
    if (snap.resumeMedia) {
      detailsParts.push(`📎 **Файл резюме:**\n\n${tgDocument(snap.resumeMedia.id)}`);
    } else if (snap.resumePublicUrl) {
      detailsParts.push(`🔗 **Резюме:** ${tgButtonUrl("Открыть резюме", snap.resumePublicUrl)}`);
    }
  }

  const markdown = [
    `📝 <b>Этап интервью: ${escRich(stageName)} — ${roundedScore}/100</b>`,
    `👤 <b>Кандидат:</b> ${escRich(snap.fullName)}`,
    header,
    tableHtml,
    detailsParts.length ? tgDetails(`Разбор этапа «${stageName}»`, detailsParts.join("\n\n"), false) : "",
    stageBlock.summary && !detailsParts.length
      ? tgDetails(`💬 Обратная связь по этапу «${stageName}»`, formatAiMarkdownForRich(stageBlock.summary), false)
      : "",
    tgButtonRow([tgButtonUrl("🎯 Открыть кандидата в CRM", crmUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = [
    `📝 <b>Этап интервью: ${escRich(stageName)}</b>`,
    `👤 ${escRich(snap.fullName)}`,
    renderHtmlCompanyVacancyLines(snap.links),
    `📊 Оценка этапа: <b>${roundedScore}/100</b>`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    markdown,
    media,
    fallbackHtml,
    fallbackButton: { text: "🎯 Открыть кандидата в CRM", url: crmUrl },
  };
}

export function buildInterviewStageBellMeta(
  snap: LoadedCandidateSnapshot,
  stageName: "Скрининг резюме" | "Чек-лист" | "Ситуации",
  stageScore: number,
  crmUrl: string
): RichNotificationMeta {
  const stageBlock =
    stageName === "Скрининг резюме"
      ? snap.resumeFeedback
      : stageName === "Чек-лист"
      ? snap.checklistFeedback
      : snap.situationsFeedback;
  const sections = [];
  if (stageBlock.summary || stageBlock.strengths.length || stageBlock.gaps.length) {
    sections.push({
      title: `Разбор этапа: ${stageName}`,
      summary: stageBlock.summary,
      items: [
        ...stageBlock.strengths.map((s) => `Сильная сторона: ${s}`),
        ...stageBlock.gaps.map((g) => `Зона внимания: ${g}`),
      ],
      expanded: false,
    });
  }

  return {
    candidate_id: snap.candPub,
    candidate_name: snap.fullName,
    project_id: snap.links.vacancyId,
    company_name: snap.links.companyName,
    company_url: snap.links.companyUrl,
    vacancy_name: snap.links.vacancyName,
    vacancy_url: snap.links.vacancyUrl,
    stage_name: stageName,
    score: Math.round(Number(stageScore) || 0),
    scores_table: buildInterviewScoresRows(snap),
    avatar_url: null,
    resume_url: snap.resumePublicUrl,
    resume_name: snap.resumeFilename,
    resume_is_external: snap.resumeIsExternal,
    contacts: snap.contacts,
    sections,
    crm_url: crmUrl,
  };
}
