import { tryParseLLMJson } from "../../services/utils";

export interface StageBreakdownItem {
  key: string;
  category: "interview" | "training";
  title: string;
  score: number | null;
  status: string;
  summary: string;
  strengths: string[];
  gaps: string[];
}

export interface StageEvidence {
  summary: string;
  strengths: string[];
  gaps: string[];
  fullText: string;
}

export function safeParseJson(val: any): any {
  if (!val) return null;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return null;
  }
}

export function normalizeStageKey(raw: string): "professional" | "product" | "system" | null {
  const s = String(raw || "").toLowerCase();
  if (s.includes("prof") || s.includes("профес")) return "professional";
  if (s.includes("prod") || s.includes("продукт")) return "product";
  if (s.includes("sys") || s.includes("систем")) return "system";
  return null;
}

/**
 * Safely converts any unknown LLM field (string, array, or nested Russian/English object)
 * into clean human-readable prose and NEVER returns "[object Object]".
 */
export function extractProseText(val: any): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    const low = trimmed.toLowerCase();
    if (!trimmed || trimmed === "[object Object]" || low === "null" || low === "undefined" || low === "nan") {
      return "";
    }
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        const parsed = JSON.parse(trimmed);
        return extractProseText(parsed);
      } catch {}
    }
    return trimmed;
  }
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val);
  }
  if (Array.isArray(val)) {
    return val
      .map((item) => extractProseText(item))
      .filter(Boolean)
      .join(" ");
  }
  if (typeof val === "object") {
    const obj = val as Record<string, any>;
    const priorityKeys = [
      "summary",
      "оценка",
      "общий вывод",
      "итоговый вывод",
      "вывод",
      "итог",
      "текст",
      "описание",
      "заключение",
      "text",
      "comment",
      "recommendation",
      "рекомендация",
      "verdict",
      "вердикт",
      "finding",
      "explanation",
    ];
    for (const k of priorityKeys) {
      if (obj[k] !== undefined && obj[k] !== null) {
        const extracted = extractProseText(obj[k]);
        if (extracted) {
          if (k === "заключение" || k === "verdict" || k === "вердикт") {
            const extra = extractProseText(obj["оценка"] ?? obj.summary ?? obj["вывод"]);
            if (extra) return extra;
          }
          return extracted;
        }
      }
    }
    const parts: string[] = [];
    for (const [k, v] of Object.entries(obj)) {
      const textVal = extractProseText(v);
      if (textVal) parts.push(`${k}: ${textVal}`);
    }
    return parts.join(". ");
  }
  return "";
}

function toStrList(v: any): string[] {
  if (Array.isArray(v)) {
    return v
      .map((x) => {
        if (typeof x === "string") {
          const s = x.trim();
          const low = s.toLowerCase();
          return s === "[object Object]" || low === "null" || low === "undefined" ? "" : s;
        }
        if (x && typeof x === "object") {
          if (x.finding && x.impact) return `${String(x.finding).trim()} — ${String(x.impact).trim()}`;
          return (
            extractProseText(
              x.title || x.name || x.topic || x.text || x.finding || x.criterion || x.stage || x.description || x
            ) || ""
          ).trim();
        }
        const s = String(x || "").trim();
        const low = s.toLowerCase();
        return s === "[object Object]" || low === "null" || low === "undefined" ? "" : s;
      })
      .filter(Boolean);
  }
  if (typeof v === "string") {
    const trimmed = v.trim();
    const low = trimmed.toLowerCase();
    if (!trimmed || trimmed === "[object Object]" || low === "null" || low === "undefined") {
      return [];
    }
    return trimmed
      .split(/\n|;/)
      .map((s) => s.replace(/^[-*•\d.)\s]+/, "").trim())
      .filter((s) => s && s.toLowerCase() !== "null" && s.toLowerCase() !== "undefined");
  }
  if (v && typeof v === "object") {
    return Object.entries(v)
      .map(([k, val]) => {
        const text = extractProseText(val);
        return text ? `${k}: ${text}` : "";
      })
      .filter(Boolean);
  }
  return [];
}

function dedupeStrings(items: string[], limit = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = String(raw || "").trim();
    if (!clean || clean === "[object Object]") continue;
    const norm = clean.toLowerCase().replace(/[«»"'.,;:!? ]+/g, " ").trim();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}

export function extractStageEvidence(feedback: any, fallbackText = ""): StageEvidence {
  if (!feedback) {
    return {
      summary: fallbackText,
      strengths: [],
      gaps: [],
      fullText: fallbackText,
    };
  }
  if (typeof feedback === "string") {
    const clean = feedback.trim();
    return {
      summary: clean || fallbackText,
      strengths: [],
      gaps: [],
      fullText: clean || fallbackText,
    };
  }
  if (Array.isArray(feedback)) {
    const items = feedback.filter((it) => it && typeof it === "object");
    const total = items.length;
    let correctCount = 0;
    const strengths: string[] = [];
    const gaps: string[] = [];
    for (const it of items) {
      const sc = Number(it.score);
      const mx = Number(it.max) > 0 ? Number(it.max) : 1;
      const isRight = it.verdict === "correct" || (Number.isFinite(sc) && sc >= mx);
      if (isRight) correctCount += 1;
      const rightNote = extractProseText(it.what_was_right);
      const wrongNote = extractProseText(it.what_was_wrong);
      const commentNote = extractProseText(it.comment || it.feedback);
      if (isRight && (rightNote || commentNote)) {
        strengths.push(rightNote || commentNote);
      } else if (!isRight && (wrongNote || commentNote)) {
        gaps.push(wrongNote || commentNote);
      }
      if (wrongNote && isRight) {
        gaps.push(wrongNote);
      }
    }
    const cleanStrengths = dedupeStrings(strengths, 5);
    const cleanGaps = dedupeStrings(gaps, 5);
    const summary =
      total > 0
        ? `Выполнено заданий: ${correctCount} из ${total} без замечаний.${cleanStrengths[0] ? ` Освоено: ${cleanStrengths[0]}` : ""}${cleanGaps[0] ? ` Требует внимания: ${cleanGaps[0]}` : ""}`
        : fallbackText;
    const parts: string[] = [summary];
    if (cleanStrengths.length > 0) parts.push(`Освоенные темы: ${cleanStrengths.join("; ")}`);
    if (cleanGaps.length > 0) parts.push(`Ошибки и пробелы: ${cleanGaps.join("; ")}`);
    return {
      summary,
      strengths: cleanStrengths,
      gaps: cleanGaps,
      fullText: parts.filter(Boolean).join(" | ") || fallbackText,
    };
  }
  if (typeof feedback === "object") {
    const summaryText = extractProseText(feedback.summary || feedback.advice || feedback.verdict || fallbackText);
    const strengths = dedupeStrings(
      toStrList(feedback.strengths || feedback.competencies_demonstrated || feedback.pros || feedback.mastered_topics),
      6
    );
    const gaps = dedupeStrings(
      toStrList(feedback.gaps || feedback.areas_to_improve || feedback.competencies_weak || feedback.cons),
      6
    );
    const risks = toStrList(feedback.risks);
    const rec = extractProseText(feedback.recommendation);
    const parts: string[] = [];
    if (summaryText) parts.push(summaryText);
    if (strengths.length > 0) parts.push(`Сильные стороны: ${strengths.join("; ")}`);
    if (gaps.length > 0) parts.push(`Зоны роста: ${gaps.join("; ")}`);
    if (risks.length > 0) parts.push(`Риски: ${risks.slice(0, 3).join("; ")}`);
    if (rec) parts.push(`Рекомендация: ${rec}`);
    return {
      summary: summaryText || fallbackText,
      strengths,
      gaps: dedupeStrings([...gaps, ...risks], 6),
      fullText: parts.join(" | ") || fallbackText,
    };
  }
  return { summary: fallbackText, strengths: [], gaps: [], fullText: fallbackText };
}

function buildBaselineStageBreakdown(opts: {
  resScore: number | null;
  chkScore: number | null;
  sitScore: number | null;
  resumeEv?: StageEvidence;
  checklistEv?: StageEvidence;
  situationsEv?: StageEvidence;
  stageMap: Record<
    "professional" | "product" | "system",
    { label: string; passed: boolean; score: number | null; summary: string; strengths?: string[]; gaps?: string[] }
  >;
}): StageBreakdownItem[] {
  const { resScore, chkScore, sitScore, resumeEv, checklistEv, situationsEv, stageMap } = opts;
  return [
    {
      key: "resume",
      category: "interview",
      title: "Скрининг резюме",
      score: resScore != null ? Math.round(Number(resScore)) : null,
      status: resScore != null ? (Number(resScore) >= 70 ? "пройден уверенно" : "требует уточнения") : "нет оценки",
      summary: resumeEv?.summary || "Скрининг резюме завершён.",
      strengths: resumeEv?.strengths || [],
      gaps: resumeEv?.gaps || [],
    },
    {
      key: "checklist",
      category: "interview",
      title: "Чек-лист / Анкета",
      score: chkScore != null ? Math.round(Number(chkScore)) : null,
      status: chkScore != null ? (Number(chkScore) >= 70 ? "пройден" : "есть пробелы") : "нет оценки",
      summary: checklistEv?.summary || "Этап анкетирования завершён.",
      strengths: checklistEv?.strengths || [],
      gaps: checklistEv?.gaps || [],
    },
    {
      key: "situations",
      category: "interview",
      title: "Ролевые ситуации",
      score: sitScore != null ? Math.round(Number(sitScore)) : null,
      status: sitScore != null ? (Number(sitScore) >= 70 ? "пройден" : "есть пробелы") : "нет оценки",
      summary: situationsEv?.summary || "Этап ролевых кейсов завершён.",
      strengths: situationsEv?.strengths || [],
      gaps: situationsEv?.gaps || [],
    },
    {
      key: "professional",
      category: "training",
      title: "Обучение: Профессия",
      score: stageMap.professional.score != null ? Math.round(Number(stageMap.professional.score)) : null,
      status: stageMap.professional.passed ? "пройден" : "в процессе",
      summary: stageMap.professional.summary || "Профессиональный модуль освоен.",
      strengths: stageMap.professional.strengths || [],
      gaps: stageMap.professional.gaps || [],
    },
    {
      key: "product",
      category: "training",
      title: "Обучение: Продукт",
      score: stageMap.product.score != null ? Math.round(Number(stageMap.product.score)) : null,
      status: stageMap.product.passed ? "пройден" : "в процессе",
      summary: stageMap.product.summary || "Продуктовый модуль освоен.",
      strengths: stageMap.product.strengths || [],
      gaps: stageMap.product.gaps || [],
    },
    {
      key: "system",
      category: "training",
      title: "Обучение: Система",
      score: stageMap.system.score != null ? Math.round(Number(stageMap.system.score)) : null,
      status: stageMap.system.passed ? "пройден" : "в процессе",
      summary: stageMap.system.summary || "Системный модуль освоен.",
      strengths: stageMap.system.strengths || [],
      gaps: stageMap.system.gaps || [],
    },
  ];
}

function matchStageBreakdownKey(raw: string): StageBreakdownItem["key"] | null {
  const s = String(raw || "").toLowerCase();
  if (s.includes("резюм") || s.includes("resume") || s.includes("скрининг")) return "resume";
  if (s.includes("чек") || s.includes("анкет") || s.includes("check")) return "checklist";
  if (s.includes("ситуац") || s.includes("кейс") || s.includes("situat")) return "situations";
  if (s.includes("профес") || s.includes("prof")) return "professional";
  if (s.includes("продукт") || s.includes("prod")) return "product";
  if (s.includes("систем") || s.includes("sys")) return "system";
  return null;
}

export function normalizeTrainingSummaryResponse(
  aiText: string,
  opts: {
    candName: string;
    ovrScore: number | null;
    resScore?: number | null;
    chkScore?: number | null;
    sitScore?: number | null;
    resumeEv?: StageEvidence;
    checklistEv?: StageEvidence;
    situationsEv?: StageEvidence;
    stageMap: Record<
      "professional" | "product" | "system",
      { label: string; passed: boolean; score: number | null; summary: string; strengths?: string[]; gaps?: string[] }
    >;
  }
) {
  const { candName, ovrScore, resScore = null, chkScore = null, sitScore = null, resumeEv, checklistEv, situationsEv, stageMap } = opts;
  const parsedRaw = tryParseLLMJson<any>(aiText);
  const parsed = parsedRaw && typeof parsedRaw === "object" ? parsedRaw : {};
  const stageScores = [stageMap.professional.score, stageMap.product.score, stageMap.system.score].filter(
    (n): n is number => n !== null && Number.isFinite(n)
  );
  const avgTrainingScore =
    stageScores.length > 0 ? Math.round(stageScores.reduce((a, b) => a + b, 0) / stageScores.length) : 85;

  const rawScore =
    parsed.score ??
    parsed["балл"] ??
    parsed["итоговый балл"] ??
    parsed["итоговая оценка"] ??
    parsed["оценка"];
  const finalScore =
    rawScore !== undefined && rawScore !== null && !Number.isNaN(Number(rawScore))
      ? Math.max(0, Math.min(100, Math.round(Number(rawScore))))
      : avgTrainingScore;

  const masteredTopics = dedupeStrings(
    toStrList(
      parsed.mastered_topics ??
        parsed["сильные стороны"] ??
        parsed["усвоенные темы"] ??
        parsed["сильные_стороны"] ??
        parsed["обучение"]?.["сильные стороны"] ??
        parsed["обучение"]?.["усвоенные темы"]
    ),
    10
  );

  let weakTopics = dedupeStrings(
    toStrList(
      parsed.weak_topics ??
        parsed["основные зоны внимания"] ??
        parsed["зоны внимания"] ??
        parsed["зоны для уточнения"] ??
        parsed["основные_зоны_внимания"] ??
        parsed["зоны_внимания"] ??
        parsed["зоны роста"] ??
        parsed["слабые темы"] ??
        parsed["слабые стороны"] ??
        parsed["что усилить"] ??
        parsed["обучение"]?.["зоны внимания"]
    ),
    10
  );

  const rawStagesEval = parsed["оценка этапов интервью"] || parsed["этапы интервью"];
  if (weakTopics.length === 0 && rawStagesEval) {
    const stageItems = Array.isArray(rawStagesEval) ? rawStagesEval : Object.values(rawStagesEval);
    const extractedWeak: string[] = [];
    for (const st of stageItems) {
      if (st && typeof st === "object") {
        const w = st["что усилить"] || st["зоны внимания"] || st["слабые стороны"] || st["зоны роста"] || st.weak_topics;
        if (w) extractedWeak.push(...toStrList(w));
      }
    }
    if (extractedWeak.length > 0) weakTopics = dedupeStrings(extractedWeak, 10);
  }

  if (weakTopics.length === 0) {
    weakTopics = dedupeStrings(
      [
        ...(resumeEv?.gaps || []),
        ...(checklistEv?.gaps || []),
        ...(situationsEv?.gaps || []),
        ...(stageMap.professional.gaps || []),
        ...(stageMap.product.gaps || []),
        ...(stageMap.system.gaps || []),
      ],
      6
    );
  }

  const revisionPlan = dedupeStrings(
    toStrList(
      parsed.revision_plan ??
        parsed["план адаптации"] ??
        parsed["план повторения"] ??
        parsed["рекомендации по адаптации"] ??
        parsed["рекомендации на первую неделю"]
    ),
    8
  );

  const recText = extractProseText(
    parsed.recommendation ||
      parsed["рекомендация"] ||
      parsed["итоговая рекомендация"] ||
      parsed["обучение"]?.["рекомендация"]
  );

  const verdictCandidate = extractProseText(
    parsed.verdict ||
      parsed["вердикт"] ||
      parsed["обучение"]?.["вердикт"] ||
      parsed["итог интервью"]?.["заключение"]
  );
  const verdictText =
    verdictCandidate ||
    (finalScore >= 85
      ? "Рекомендован к выходу на работу"
      : finalScore >= 70
      ? "Успешно прошёл отбор и обучение"
      : "Требует дополнительного внимания");

  let summaryProse = extractProseText(
    parsed.summary ??
      parsed["общий вывод"] ??
      parsed["итоговый вывод"] ??
      parsed["итог"] ??
      parsed["резюме"] ??
      parsed["вывод"] ??
      parsed["итог интервью"] ??
      parsed["обучение"]?.["вывод"]
  );

  if (!summaryProse) {
    const cleanRaw = !parsedRaw && aiText && !String(aiText).trim().startsWith("{") ? String(aiText).trim() : "";
    if (cleanRaw && cleanRaw !== "[object Object]") {
      summaryProse = cleanRaw;
    } else {
      const parts: string[] = [
        `Кандидат ${candName} прошёл этапы собеседования (средний балл интервью: ${ovrScore ?? "—"}/100 — резюме ${resScore ?? "—"}/100, анкета ${chkScore ?? "—"}/100, ситуации ${sitScore ?? "—"}/100) и завершил корпоративное обучение (Профессия: ${stageMap.professional.score ?? "—"}/100, Продукт: ${stageMap.product.score ?? "—"}/100, Система: ${stageMap.system.score ?? "—"}/100).`,
      ];
      if (masteredTopics.length > 0) {
        parts.push(`Подтверждённые сильные стороны: ${masteredTopics.slice(0, 3).join("; ")}.`);
      }
      if (weakTopics.length > 0) {
        parts.push(`Зоны внимания при адаптации: ${weakTopics.slice(0, 2).join("; ")}.`);
      }
      if (recText) {
        parts.push(recText);
      }
      summaryProse = parts.join(" ");
    }
  }

  const baselineStages = buildBaselineStageBreakdown({
    resScore,
    chkScore,
    sitScore,
    resumeEv,
    checklistEv,
    situationsEv,
    stageMap,
  });

  const llmStageEntries: any[] = [];
  if (Array.isArray(parsed.stage_breakdown)) llmStageEntries.push(...parsed.stage_breakdown);
  if (Array.isArray(parsed["разбор этапов"])) llmStageEntries.push(...parsed["разбор этапов"]);
  if (Array.isArray(parsed["этапы"])) llmStageEntries.push(...parsed["этапы"]);
  if (parsed["результаты обучения"] && typeof parsed["результаты обучения"] === "object") {
    for (const [k, v] of Object.entries(parsed["результаты обучения"])) {
      llmStageEntries.push({ stage: k, summary: extractProseText(v) });
    }
  }
  if (rawStagesEval && typeof rawStagesEval === "object") {
    const arr = Array.isArray(rawStagesEval)
      ? rawStagesEval
      : Object.entries(rawStagesEval).map(([k, v]: [string, any]) => ({
          stage: k,
          ...(typeof v === "object" ? v : { summary: v }),
        }));
    llmStageEntries.push(...arr);
  }

  const stageBreakdown: StageBreakdownItem[] = baselineStages.map((base) => {
    const matched = llmStageEntries.find((item) => {
      const k = matchStageBreakdownKey(
        String(item?.key || item?.stage || item?.title || item?.["этап"] || item?.name || "")
      );
      return k === base.key;
    });
    if (!matched) return base;
    const llmSum = extractProseText(matched.summary || matched["вывод"] || matched["комментарий"] || matched["оценка"]);
    const llmStr = toStrList(matched.strengths || matched["сильные стороны"]);
    const llmGap = toStrList(matched.gaps || matched["зоны внимания"] || matched["что усилить"]);
    const llmScore = matched.score ?? matched["балл"];
    return {
      ...base,
      score: llmScore !== undefined && Number.isFinite(Number(llmScore)) ? Math.round(Number(llmScore)) : base.score,
      status: extractProseText(matched.status || matched["статус"]) || base.status,
      summary: llmSum && llmSum.length > 15 ? llmSum : base.summary,
      strengths: llmStr.length > 0 ? dedupeStrings([...llmStr, ...base.strengths], 5) : base.strengths,
      gaps: llmGap.length > 0 ? dedupeStrings([...llmGap, ...base.gaps], 5) : base.gaps,
    };
  });

  const interviewObj = parsed.interview_summary || parsed["итог интервью"] || {};
  const interviewSummaryText =
    extractProseText(interviewObj) ||
    [resumeEv?.summary, checklistEv?.summary, situationsEv?.summary].filter(Boolean).slice(0, 2).join(" ") ||
    `Средний балл интервью: ${ovrScore ?? "—"}/100.`;

  const parsedCompleted = toStrList(parsed.completed_stages || parsed["пройденные этапы"] || parsed["завершенные этапы"]);
  const structuredReport = {
    score: finalScore,
    data_completeness: Number.isFinite(Number(parsed.data_completeness)) ? Math.round(Number(parsed.data_completeness)) : 100,
    verdict: verdictText,
    summary: summaryProse,
    interview_summary: {
      score: ovrScore != null && Number.isFinite(Number(ovrScore)) ? Math.round(Number(ovrScore)) : null,
      verdict:
        extractProseText(interviewObj?.verdict || interviewObj?.["заключение"]) ||
        (ovrScore != null && Number(ovrScore) >= 70 ? "успешно" : "требует внимания"),
      summary: interviewSummaryText,
    },
    stage_breakdown: stageBreakdown,
    completed_stages:
      parsedCompleted.length > 0 ? parsedCompleted : ["Резюме", "Чек-лист", "Ситуации", "Профессия", "Продукт", "Система"],
    missing_stages: toStrList(parsed.missing_stages || parsed["не пройдено"]),
    mastered_topics: masteredTopics,
    weak_topics: weakTopics,
    risks: Array.isArray(parsed.risks) ? parsed.risks : Array.isArray(parsed["риски"]) ? parsed["риски"] : [],
    red_flags: Array.isArray(parsed.red_flags) ? parsed.red_flags : [],
    revision_plan: revisionPlan,
    readiness:
      extractProseText(parsed.readiness || parsed["готовность"] || parsed["готовность к работе"]) ||
      "Кандидат готов к выполнению рабочих задач по стандартам компании.",
    recommendation:
      recText || "Рекомендуется согласовать дату выхода и план адаптации на первую неделю.",
  };

  return { finalScore, structuredReport };
}
