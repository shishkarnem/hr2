import type { RichMessagePayload, RichNotificationMeta, RichScoreRow } from "../../core/types";
import {
  escRich,
  formatAiMarkdownForRich,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgTable,
  truncateProse,
} from "../../core/markdownBuilder";
import {
  renderHtmlCompanyVacancyLines,
  renderRichCompanyVacancyHeader,
} from "../../core/landingLinks";
import type { LoadedCandidateSnapshot } from "../recruiting/candidateDataLoader";

export interface TrainingProgressContext {
  stageLabel: string;
  normStage: string;
  totalEarned: number;
  totalScore: number;
  passed: boolean;
  scoreByMod: { professional?: number | null; product?: number | null; systems?: number | null };
  attemptSummary?: string | null;
}

function buildTrainingScoreRows(
  snap: LoadedCandidateSnapshot,
  ctx: TrainingProgressContext
): RichScoreRow[] {
  const rows: RichScoreRow[] = [
    {
      label: ctx.stageLabel,
      score: `${ctx.totalEarned}/${Math.round(ctx.totalScore)}`,
      status: ctx.passed ? "Сдан" : "Не сдан",
    },
  ];

  const prof = ctx.scoreByMod.professional ?? snap.trainingStages.professional.bestScore;
  const prod = ctx.scoreByMod.product ?? snap.trainingStages.product.bestScore;
  const sys = ctx.scoreByMod.systems ?? snap.trainingStages.systems.bestScore;

  rows.push(
    {
      label: "Модуль: Профессия",
      score: prof != null ? `${Math.round(prof)}` : "—",
      status: snap.trainingStages.professional.passed ? "Пройден" : "В процессе",
    },
    {
      label: "Модуль: Продукт",
      score: prod != null ? `${Math.round(prod)}` : "—",
      status: snap.trainingStages.product.passed ? "Пройден" : "В процессе",
    },
    {
      label: "Модуль: Системы",
      score: sys != null ? `${Math.round(sys)}` : "—",
      status: snap.trainingStages.systems.passed ? "Пройден" : "В процессе",
    }
  );
  return rows;
}

export function buildTrainingProgressRichPayload(
  snap: LoadedCandidateSnapshot,
  ctx: TrainingProgressContext,
  crmUrl: string
): RichMessagePayload {
  const header = renderRichCompanyVacancyHeader(snap.links);
  const rows = buildTrainingScoreRows(snap, ctx);
  const tableHtml = tgTable(
    ["Этап / Модуль", "Баллы", "Статус"],
    rows.map((r) => [r.label, r.score, r.status])
  );

  const proseSummary = truncateProse(ctx.attemptSummary || "", 30000);
  const markdown = [
    `🎓 <b>Прохождение этапа обучения</b>`,
    `👤 <b>Кандидат:</b> ${escRich(snap.fullName)} (ID: ${escRich(snap.candPub)})`,
    header,
    `📘 <b>Текущий этап:</b> ${escRich(ctx.stageLabel)} — <b>${ctx.totalEarned}/${Math.round(
      ctx.totalScore
    )}</b> (${ctx.passed ? "Сдан" : "Не сдан"})`,
    tableHtml,
    proseSummary
      ? tgDetails("Итоги и обратная связь по попытке", formatAiMarkdownForRich(proseSummary), false)
      : "",
    tgButtonRow([tgButtonUrl("🎓 Открыть обучение в CRM", crmUrl, "primary")], "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = [
    `🎓 <b>Прохождение этапа обучения</b>`,
    `👤 ${escRich(snap.fullName)}`,
    renderHtmlCompanyVacancyLines(snap.links),
    `📘 ${escRich(ctx.stageLabel)}: <b>${ctx.totalEarned}/${Math.round(ctx.totalScore)}</b> (${
      ctx.passed ? "Сдан" : "Не сдан"
    })`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    markdown,
    media: [],
    fallbackHtml,
    fallbackButton: { text: "🎓 Открыть обучение в CRM", url: crmUrl },
  };
}

export function buildTrainingProgressBellMeta(
  snap: LoadedCandidateSnapshot,
  ctx: TrainingProgressContext,
  crmUrl: string
): RichNotificationMeta {
  const sections = [];
  if (ctx.attemptSummary) {
    sections.push({
      title: `Обратная связь: ${ctx.stageLabel}`,
      summary: truncateProse(ctx.attemptSummary, 30000),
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
    stage: ctx.normStage,
    score: ctx.totalEarned,
    passed: ctx.passed,
    scores: ctx.scoreByMod,
    scores_table: buildTrainingScoreRows(snap, ctx),
    sections,
    crm_url: crmUrl,
  };
}
