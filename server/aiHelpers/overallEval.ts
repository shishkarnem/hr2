import { Request, Response } from "express";
import {
  callProTalkLLM,
  getProTalkPrompt,
} from "../services/protalkAi";
import { tryParseLLMJson } from "../services/utils";
import { formatChatIdFromPrefix, resolveCandidate6DigitPublicId } from "../services/chatIdHelpers";
import { getProTalkDB, PgDBWrapper } from "../db";
import {
  candidateAiJobStore,
  isStageManual,
  buildLlmMessagesFromPrompt,
  storeFailedAiJob,
  normalizeAiFlags,
  sanitizeCandidateFeedbackPayload,
  type NormalizedAiFlag,
} from "./common";

function tryParseObj(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  if (typeof raw === "string") {
    try {
      const p = JSON.parse(raw);
      return p && typeof p === "object" ? p : {};
    } catch {}
  }
  return {};
}

function asStrList(val: any, limit = 12): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const item of val) {
    let s = "";
    if (typeof item === "string") s = item.trim();
    else if (item && typeof item === "object") {
      const finding = String(item.finding || item.title || item.criterion || item.text || "").trim();
      const impact = String(item.impact || item.evidence || "").trim();
      s = finding && impact ? `${finding} — ${impact}` : finding || impact;
    }
    if (s && !/^(null|undefined|\[object object\])$/i.test(s)) {
      out.push(s.slice(0, 1200));
    }
    if (out.length >= limit) break;
  }
  return out;
}

function dedupeFlags(list: NormalizedAiFlag[], limit = 10): NormalizedAiFlag[] {
  const seen = new Set<string>();
  const out: NormalizedAiFlag[] = [];
  for (const item of list) {
    const key = item.title.toLowerCase().replace(/[«»"'.,;:!? ]+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export async function generateAndPersistOverallEvaluation(params: {
  db: PgDBWrapper;
  candidateId: string;
  useProMax?: boolean;
  projRow?: any;
  throwOnLlmError?: boolean;
  allowDeterministicFallback?: boolean;
}) {
  const {
    db,
    candidateId,
    useProMax = false,
    projRow: passedProj,
    throwOnLlmError = false,
    allowDeterministicFallback = true,
  } = params;

  const cleanId = String(candidateId).replace(/^cand(idate)?-?/i, "").trim();
  const cand = candidateId
    ? await db.get(
        "SELECT * FROM candidates WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(public_id AS TEXT) = ? OR id = ? LIMIT 1",
        [String(candidateId), String(candidateId), cleanId, cleanId]
      )
    : null;
  const targetCandId = cand?.id || String(candidateId);

  const proj =
    passedProj ||
    (cand?.project_id
      ? await db.get(
          "SELECT * FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1",
          [String(cand.project_id), String(cand.project_id)]
        )
      : null);

  const [scoreRow, stageProgress] = await Promise.all([
    targetCandId
      ? db.get("SELECT * FROM candidate_scores WHERE candidate_id = ? LIMIT 1", [String(targetCandId)]).catch(() => null)
      : Promise.resolve(null),
    targetCandId
      ? db.all("SELECT * FROM candidate_stage_progress WHERE candidate_id = ?", [String(targetCandId)]).catch(() => [])
      : Promise.resolve([]),
  ]);

  const rf = tryParseObj(scoreRow?.resume_feedback || cand?.resume_ai_feedback);
  const cf = tryParseObj(scoreRow?.checklist_feedback || cand?.checklist_ai_feedback);
  const sf = tryParseObj(scoreRow?.situations_feedback || cand?.situations_ai_feedback);

  const isProMax = Boolean(useProMax);
  const promptKey = isProMax ? "overall_candidate_evaluation_promax" : "overall_candidate_evaluation";
  const promptData = await getProTalkPrompt(promptKey, undefined, isProMax);
  const userPrefix = promptData.bot?.user_prefix || "{id}_RRresume";
  const candPubId = await resolveCandidate6DigitPublicId(cand?.id || candidateId, db);
  const chatId = await formatChatIdFromPrefix(userPrefix, candPubId, "RRresume");

  const resumeScore = Number(scoreRow?.resume_score ?? cand?.resume_score) || 0;
  const checklistScore = Number(scoreRow?.checklist_score ?? cand?.checklist_score) || 0;
  const situationsScore = Number(scoreRow?.situations_score ?? cand?.situations_score) || 0;

  const resumeStageSummary = String(rf.summary || "").slice(0, 2500);
  const checklistStageSummary = String(cf.summary || "").slice(0, 2500);
  const situationsStageSummary = String(sf.summary || sf.advice || "").slice(0, 2500);
  const resumeExcerpt = String(cand?.resume_text || "").slice(0, 3500);

  const stageEvidenceJson = JSON.stringify({
    resume: {
      score: resumeScore,
      summary: resumeStageSummary,
      strengths: asStrList(rf.strengths, 6),
      gaps: asStrList(rf.gaps, 6),
      green_flags: normalizeAiFlags(rf.green_flags),
      red_flags: normalizeAiFlags(rf.red_flags),
      risks: normalizeAiFlags(rf.risks),
    },
    checklist: {
      score: checklistScore,
      summary: checklistStageSummary,
      strengths: asStrList(cf.strengths, 6),
      gaps: asStrList(cf.gaps, 6),
      green_flags: normalizeAiFlags(cf.green_flags),
      red_flags: normalizeAiFlags(cf.red_flags),
      risks: normalizeAiFlags(cf.risks),
    },
    situations: {
      score: situationsScore,
      summary: situationsStageSummary,
      strengths: asStrList(sf.strengths, 6),
      gaps: asStrList(sf.gaps || sf.areas_to_improve, 6),
      green_flags: normalizeAiFlags(sf.green_flags),
      red_flags: normalizeAiFlags(sf.red_flags),
      risks: normalizeAiFlags(sf.risks),
    },
  });

  const fallbackMsg = `Кандидат: ${cand?.full_name || cand?.name || "Соискатель"}
Должность: ${proj?.role_name || cand?.role_name || "Специалист"}
Компания: ${proj?.company_name || "Компания"}
Балл по резюме: ${resumeScore}/100
Балл по чек-листу: ${checklistScore}/100
Балл по ролевым ситуациям: ${situationsScore}/100
Итоги по этапам интервью: ${stageEvidenceJson}
${resumeExcerpt ? `Фрагмент резюме:\n${resumeExcerpt}\n` : ""}
Этапы обучения: ${JSON.stringify(stageProgress)}

Сформируй итоговую оценку кандидата по всем этапам интервью и верни строго валидный JSON без капслока.
Обязательно проанализируй реальные сильные сигналы (green_flags) и критичные риски/противоречия/красные флаги (red_flags, если они есть в резюме, анкете или ответах на ситуации).
{
  "overall_score": 0..100,
  "verdict": "сильный кандидат" | "подходит частично" | "не рекомендован",
  "summary": "Развёрнутое аналитическое заключение для руководителя (4-6 предложений)",
  "strengths": ["Сильная сторона 1", "Сильная сторона 2"],
  "gaps": ["Зона роста 1"],
  "green_flags": [{"title": "Яркий подтверждённый плюс кандидата", "evidence": "Факт из резюме или ответа"}],
  "red_flags": [{"title": "Критический риск или противоречие (при наличии)", "evidence": "Конкретный факт из резюме или ответа", "severity": "high"}],
  "risks": [{"title": "Управленческий риск для проверки", "evidence": "Факт", "severity": "medium"}],
  "recommendation": "Рекомендация для руководителя",
  "candidate_summary": "Поддерживающий итог лично для кандидата на «Вы» (2-4 предложения, без красных флагов и рисков)",
  "candidate_strengths": ["Сильная сторона для кандидата"],
  "candidate_areas_to_improve": ["Что стоит усилить (в мягкой форме на «Вы»)"],
  "candidate_next_steps": ["Следующий шаг для кандидата"]
}`;

  const llmMessages = buildLlmMessagesFromPrompt(
    promptData,
    {
      candidate_name: cand?.full_name || cand?.name || "Соискатель",
      role_name: proj?.role_name || cand?.role_name || "Специалист",
      company_name: proj?.company_name || "Компания",
      resume_score: resumeScore,
      checklist_score: checklistScore,
      situations_score: situationsScore,
      stage_evidence: stageEvidenceJson,
      resume_summary: resumeStageSummary,
      checklist_summary: checklistStageSummary,
      situations_summary: situationsStageSummary,
      stage_progress: JSON.stringify(stageProgress),
    },
    fallbackMsg
  );

  // Always remind the prompt contract to return green_flags and red_flags without caps lock
  if (llmMessages.length > 0) {
    llmMessages[llmMessages.length - 1].content += `\n\nДополнительное требование формата: обязательно включи в JSON массивы "green_flags" ([{title, evidence}]), "red_flags" ([{title, evidence, severity}]) и "risks" ([{title, evidence, severity}]), а также "candidate_summary", "candidate_strengths", "candidate_areas_to_improve". Не используй капслок.`;
  }

  let aiText = "";
  let parsed: any = {};
  let llmUsed = false;

  try {
    aiText = await callProTalkLLM("resume", llmMessages, chatId, undefined, undefined, promptKey, isProMax);
    parsed = tryParseLLMJson<any>(aiText) || {};
    llmUsed = true;
  } catch (err: any) {
    if (throwOnLlmError || !allowDeterministicFallback) {
      throw err;
    }
    console.warn("[generateAndPersistOverallEvaluation] LLM fallback to stage synthesis:", err?.message);
  }

  const rawScores = [resumeScore, checklistScore, situationsScore].filter((s) => s > 0);
  const computedAvg = rawScores.length
    ? Math.round(rawScores.reduce((a, b) => a + b, 0) / rawScores.length)
    : Math.round(((resumeScore || 75) + (checklistScore || 75) + (situationsScore || 75)) / 3);

  const overallScore =
    parsed.overall_score !== undefined
      ? Math.max(0, Math.min(100, Number(parsed.overall_score) || computedAvg))
      : computedAvg;
  const verdict = String(
    parsed.verdict ||
      (overallScore >= 80 ? "сильный кандидат" : overallScore >= 60 ? "подходит частично" : "не рекомендован")
  ).slice(0, 300);

  const stageStrengths = [
    ...asStrList(rf.strengths, 5),
    ...asStrList(cf.strengths, 5),
    ...asStrList(sf.strengths, 5),
  ];
  const stageGaps = [
    ...asStrList(rf.gaps, 5),
    ...asStrList(cf.gaps, 5),
    ...asStrList(sf.gaps || sf.areas_to_improve, 5),
  ];

  const strengths =
    asStrList(parsed.strengths, 10).length > 0
      ? asStrList(parsed.strengths, 10)
      : stageStrengths.length > 0
      ? stageStrengths.slice(0, 8)
      : ["Кандидат завершил основные этапы отбора"];
  const gaps =
    asStrList(parsed.gaps, 10).length > 0
      ? asStrList(parsed.gaps, 10)
      : stageGaps.slice(0, 8);

  const collectedGreen = dedupeFlags(
    [
      ...normalizeAiFlags(parsed.green_flags),
      ...normalizeAiFlags(rf.green_flags),
      ...normalizeAiFlags(cf.green_flags),
      ...normalizeAiFlags(sf.green_flags),
      ...(Array.isArray(rf.matches)
        ? rf.matches
            .filter((m: any) => String(m?.degree || "").toLowerCase().includes("полност"))
            .map((m: any) => ({
              title: String(m?.criterion || m?.evidence || "").trim(),
              evidence: String(m?.evidence || "").trim(),
            }))
            .filter((x: any) => x.title)
        : []),
    ],
    8
  );

  // If still no green flags and stages scored high, promote top verified stage strengths
  const greenFlags =
    collectedGreen.length > 0
      ? collectedGreen
      : overallScore >= 70
      ? dedupeFlags(
          strengths.slice(0, 4).map((s) => ({ title: s, evidence: "Подтверждено по итогам этапов интервью" })),
          5
        )
      : [];

  const collectedRisks = dedupeFlags(
    [
      ...normalizeAiFlags(parsed.risks, { defaultSeverity: "medium" }),
      ...normalizeAiFlags(rf.risks, { defaultSeverity: "medium" }),
      ...normalizeAiFlags(cf.risks, { defaultSeverity: "medium" }),
      ...normalizeAiFlags(sf.risks, { defaultSeverity: "medium" }),
    ],
    8
  );

  const rawRed = [
    ...normalizeAiFlags(parsed.red_flags, { defaultSeverity: "high" }),
    ...normalizeAiFlags(rf.red_flags, { defaultSeverity: "high" }),
    ...normalizeAiFlags(cf.red_flags, { defaultSeverity: "high" }),
    ...normalizeAiFlags(sf.red_flags, { defaultSeverity: "high" }),
    ...collectedRisks.filter((r) => r.severity === "high"),
  ];
  if (rawRed.length === 0 && !llmUsed) {
    const passScore = Number(proj?.interview_pass_score ?? 70);
    if (resumeScore > 0 && resumeScore < 45) {
      rawRed.push({
        title: `Низкое соответствие резюме требованиям (${resumeScore}/100)`,
        evidence: resumeStageSummary || "Резюме существенно ниже проходного профиля.",
        severity: "high",
      });
    }
    if (situationsScore > 0 && situationsScore < 45) {
      rawRed.push({
        title: `Критически слабые решения практических ситуаций (${situationsScore}/100)`,
        evidence: situationsStageSummary || "Ответы в кейсах не подтверждают требуемые навыки.",
        severity: "high",
      });
    }
    if (overallScore < Math.max(40, passScore - 20) && stageGaps[0]) {
      rawRed.push({
        title: stageGaps[0],
        evidence: `Итоговый балл ${overallScore}/100 при пороге ${passScore}.`,
        severity: "high",
      });
    }
  }
  const redFlags = dedupeFlags(rawRed, 6);

  const summaryParts = [
    String(parsed.summary || "").trim(),
    !parsed.summary ? resumeStageSummary : "",
    !parsed.summary ? situationsStageSummary : "",
  ].filter(Boolean);
  const summary = (summaryParts.join(" ") || String(aiText || "").trim() || "Кандидат завершил этапы ИИ-интервью.")
    .slice(0, 16000);
  const recommendation = String(
    parsed.recommendation ||
      (overallScore >= 80
        ? "Рекомендован к следующему этапу и корпоративному обучению."
        : overallScore >= 60
        ? "Рассмотреть с учётом уточнения зон роста."
        : "Не рекомендован на текущем этапе без подтверждения недостающих компетенций.")
  ).slice(0, 12000);

  const employerOverallObj = {
    overall_score: overallScore,
    fit_score: overallScore,
    verdict,
    summary,
    executive_summary: summary,
    strengths,
    gaps,
    green_flags: greenFlags,
    red_flags: redFlags,
    risks: collectedRisks,
    recommendation,
  };

  const candSummary = String(
    parsed.candidate_summary ||
      (overallScore >= Number(proj?.interview_pass_score ?? 70)
        ? `Вы успешно завершили этапы отбора со средним результатом ${overallScore} из 100 баллов. Ваши сильные стороны отмечены в отчёте.`
        : `Вы завершили все три этапа ИИ-собеседования с результатом ${overallScore} из 100 баллов. Ниже собраны ваши сильные стороны и направления для усиления.`)
  ).slice(0, 6000);
  const candidateOverallObj = sanitizeCandidateFeedbackPayload({
    summary: candSummary,
    strengths:
      asStrList(parsed.candidate_strengths, 6).length > 0
        ? asStrList(parsed.candidate_strengths, 6)
        : strengths.slice(0, 4),
    areas_to_improve:
      asStrList(parsed.candidate_areas_to_improve, 6).length > 0
        ? asStrList(parsed.candidate_areas_to_improve, 6)
        : ["Продолжайте развивать практическую аргументацию и измеримые кейсы в ответах."],
    next_steps:
      asStrList(parsed.candidate_next_steps, 4).length > 0
        ? asStrList(parsed.candidate_next_steps, 4)
        : ["Следите за обновлениями статуса в личном кабинете кандидата."],
  });

  if (targetCandId && db) {
    try {
      let dataObj: any = {};
      if (cand?.data_json) {
        try {
          dataObj = typeof cand.data_json === "string" ? JSON.parse(cand.data_json) : cand.data_json;
        } catch {}
      }
      dataObj.overall_score = overallScore;
      dataObj.ai_overall_summary = summary;
      dataObj.ai_overall_verdict = verdict;
      dataObj.ai_overall_strengths = strengths;
      dataObj.ai_overall_gaps = gaps;
      await db.run(
        `UPDATE candidates SET score = ?, overall_score = ?, ai_overall_summary = ?, data_json = ?, updated_at = NOW() WHERE id = ?`,
        [overallScore, overallScore, summary, JSON.stringify(dataObj), String(targetCandId)]
      );
      await db.run(
        `INSERT INTO candidate_scores (candidate_id, overall_score, interview_score, assessment_summary, candidate_overall_feedback, employer_overall_feedback, overall_generated_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
         ON CONFLICT (candidate_id) DO UPDATE SET
           overall_score = EXCLUDED.overall_score,
           interview_score = EXCLUDED.interview_score,
           assessment_summary = EXCLUDED.assessment_summary,
           candidate_overall_feedback = EXCLUDED.candidate_overall_feedback,
           employer_overall_feedback = EXCLUDED.employer_overall_feedback,
           overall_generated_at = NOW(),
           updated_at = NOW()`,
        [
          String(targetCandId),
          overallScore,
          overallScore,
          summary,
          JSON.stringify(candidateOverallObj),
          JSON.stringify(employerOverallObj),
        ]
      );
    } catch (persistErr: any) {
      console.warn("[generateAndPersistOverallEvaluation] Persist warning:", persistErr?.message);
    }
  }

  return {
    ...employerOverallObj,
    candidate_overall_feedback: candidateOverallObj,
    employer_overall_feedback: employerOverallObj,
  };
}

export const handleEvaluateOverallCandidate = async (req: Request, res: Response) => {
  try {
    const { candidate_id, use_promax } = req.body || {};
    const isProMax = Boolean(use_promax || req.body?.useProMax);
    const db = await getProTalkDB();

    let resultPayload: any;
    try {
      resultPayload = await generateAndPersistOverallEvaluation({
        db,
        candidateId: String(candidate_id || ""),
        useProMax: isProMax,
        throwOnLlmError: true,
        allowDeterministicFallback: false,
      });
    } catch (err: any) {
      const failedJobId = storeFailedAiJob(err, "overall_eval", req.body, candidate_id);
      return res.status(502).json({
        ok: false,
        job_id: failedJobId,
        retryable: true,
        error: `Ошибка вызова нейросети: ${err?.message || "Не удалось сформировать заключение"}. Попробуйте повторить с RR ProMax.`,
      });
    }

    const jobId = `job-ovr-${Date.now()}`;
    const status = isProMax ? "fallback_succeeded" : "primary_succeeded";
    candidateAiJobStore.set(jobId, {
      id: jobId,
      candidate_id,
      task_type: "overall_eval",
      status,
      result: resultPayload,
      payload: req.body,
    });

    return res.json({
      ok: true,
      job_id: jobId,
      status,
      terminal: true,
      ...resultPayload,
      result: resultPayload,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || "Failed to evaluate overall candidate" });
  }
};

export const handleCandidateStageAdvanceV2 = async (req: Request, res: Response) => {
  try {
    const { job_id, candidate_id } = req.body || {};
    const db = await getProTalkDB();
    if (!db) {
      return res.status(500).json({ ok: false, error: "Database not available" });
    }
    let candId = candidate_id;
    if (!candId && job_id) {
      const job = candidateAiJobStore.get(job_id);
      if (job?.candidate_id) candId = job.candidate_id;
    }
    if (!candId) {
      const candToken = req.headers["x-candidate-token"] || req.body?.candidate_token;
      if (candToken) {
        const session = await db.get("SELECT candidate_id FROM candidate_sessions WHERE token = ? LIMIT 1", [String(candToken)]);
        if (session?.candidate_id) candId = session.candidate_id;
      }
    }
    if (!candId) {
      return res.json({ ok: true, advanced: false, reason: "no_candidate" });
    }
    const cleanCandId = String(candId).replace(/^candidate/i, "").trim();
    const cand = await db.get(
      "SELECT * FROM candidates WHERE id = ? OR CAST(public_id AS TEXT) = ? OR id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1",
      [String(candId), String(candId), cleanCandId, cleanCandId]
    );
    if (!cand) {
      return res.json({ ok: true, advanced: false, reason: "candidate_not_found" });
    }
    const proj = await db.get(
      "SELECT * FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1",
      [String(cand.project_id), String(cand.project_id)]
    );
    const passScore = Number(proj?.interview_pass_score ?? 70);

    const scores = await db.get("SELECT * FROM candidate_scores WHERE candidate_id = ? LIMIT 1", [cand.id]);
    const resScore = Number(scores?.resume_score ?? cand.resume_score ?? 0);
    const checkScore = Number(scores?.checklist_score ?? cand.checklist_score ?? 0);
    const sitScore = Number(scores?.situations_score ?? cand.situations_score ?? 0);
    const overallScore = Math.round((resScore + checkScore + sitScore) / 3);
    const isSuccess = overallScore >= passScore;
    const isManualStage = isStageManual(cand?.crm_stage_manual);
    const { pickMonotonicCrmStage } = await import("../services/crmReconciler");
    const desiredStage = isSuccess ? "interview_success" : "interview_reject";
    const targetStage = isManualStage
      ? (cand?.crm_stage || desiredStage)
      : pickMonotonicCrmStage(cand?.crm_stage || cand?.stage, desiredStage);

    await db.run(
      `UPDATE candidates SET overall_score = ?, score = ?, crm_stage = ?, stage = ?, current_stage = ?, updated_at = NOW() WHERE id = ?`,
      [overallScore, overallScore, targetStage, targetStage, targetStage, cand.id]
    );
    await db.run(
      `UPDATE candidate_scores SET overall_score = ?, updated_at = NOW() WHERE candidate_id = ?`,
      [overallScore, cand.id]
    );

    return res.json({
      ok: true,
      advanced: isSuccess,
      already: cand.crm_stage === targetStage,
      stage: targetStage,
      overall_score: overallScore,
      pass_score: passScore,
      passed: isSuccess,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
};
