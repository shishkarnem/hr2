import crypto from "crypto";
import { Request, Response } from "express";
import { callProTalkLLM, getProTalkPrompt } from "../../services/protalkAi";
import { formatEmployerChatId, resolveEmployerPublicId } from "../../services/chatIdHelpers";
import { ensureEmployerPublicId, resolveEmployerByToken } from "../../routes/auth/helpers";
import { getProTalkDB, PgDBWrapper } from "../../db";
import { candidateAiJobStore, buildLlmMessagesFromPrompt, storeFailedAiJob } from "../common";
import {
  safeParseJson,
  normalizeStageKey,
  extractProseText,
  extractStageEvidence,
  normalizeTrainingSummaryResponse,
  type StageBreakdownItem,
} from "./trainingSummaryNormalizer";

export { extractProseText, normalizeTrainingSummaryResponse, type StageBreakdownItem };

export async function resolveSummaryLauncherEmployerPublicId(
  db: PgDBWrapper,
  req: Request,
  body: Record<string, any>,
  cand: Record<string, any>,
  proj: Record<string, any> | null
): Promise<string> {
  const authHeader = String(req.headers?.authorization || req.headers?.["x-employer-token"] || "").trim();
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (token) {
    const empByTok = await resolveEmployerByToken(db, token).catch(() => null);
    if (empByTok) {
      const pid = empByTok.public_id
        ? String(empByTok.public_id).replace(/\D/g, "")
        : await ensureEmployerPublicId(db, empByTok).catch(() => "");
      if (pid && pid.length >= 4) {
        return pid === "1100007" ? "100007" : pid;
      }
    }
    if (token.startsWith("emp_token_") || token.startsWith("session_")) {
      const rawId = token.replace(/^(emp_token_|session_)/, "").trim();
      if (rawId) {
        const cleanPid = rawId.replace(/^emp-?/i, "").trim();
        const empRow = await db
          .get(
            `SELECT id, public_id FROM employers WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
            [rawId, rawId, cleanPid]
          )
          .catch(() => null);
        if (empRow?.public_id) {
          const pid = String(empRow.public_id).replace(/\D/g, "");
          if (pid && pid.length >= 4) return pid === "1100007" ? "100007" : pid;
        }
      }
    }
  }

  const headerEmpId = String(req.headers?.["x-employer-id"] || "").trim();
  const explicitIds = [
    body?.employer_public_id,
    body?.employerPublicId,
    body?.employer_id,
    body?.employerId,
    headerEmpId,
  ]
    .map((v) => String(v || "").trim())
    .filter((v) => v && v !== "undefined" && v !== "null");

  for (const rawEmp of explicitIds) {
    const cleanEmp = rawEmp.replace(/^emp-?/i, "").trim();
    const empRow = await db
      .get(
        `SELECT id, public_id FROM employers WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [rawEmp, rawEmp, cleanEmp]
      )
      .catch(() => null);
    if (empRow?.public_id) {
      const pid = String(empRow.public_id).replace(/\D/g, "");
      if (pid && pid.length >= 4) return pid === "1100007" ? "100007" : pid;
    }
    const digitsMatch = cleanEmp.match(/^(\d{4,15})$/);
    if (digitsMatch?.[1]) {
      return digitsMatch[1] === "1100007" ? "100007" : digitsMatch[1];
    }
  }

  return await resolveEmployerPublicId(db, {
    projectId: cand?.project_id,
    companyId: proj?.company_id || cand?.company_id,
  });
}



export const handleEvaluateTrainingSummaryV2 = async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const candidate_id = body.candidate_id || body.candidateId || body.id;
    const isProMax = Boolean(body.use_promax || body.useProMax);
    if (!candidate_id) {
      return res.status(400).json({ ok: false, error: "missing_candidate_id" });
    }

    const db = await getProTalkDB();
    const rawId = String(candidate_id).trim();
    const cleanId = rawId.replace(/^candidate/i, "").replace(/^cand/i, "").trim();
    const cand = await db.get(
      `SELECT * FROM candidates
       WHERE id = ? OR CAST(public_id AS TEXT) = ? OR id = ? OR CAST(public_id AS TEXT) = ?
       LIMIT 1`,
      [rawId, cleanId, cleanId, rawId]
    );
    if (!cand) {
      return res.status(404).json({ ok: false, error: "candidate_not_found" });
    }

    const [proj, scoreRow, stageProgressRows, attemptRows] = await Promise.all([
      cand.project_id
        ? db.get(
            `SELECT p.*, c.name AS company_real_name
             FROM projects p LEFT JOIN companies c ON p.company_id = c.id
             WHERE p.id = ? OR CAST(p.public_id AS TEXT) = ?
             LIMIT 1`,
            [String(cand.project_id), String(cand.project_id)]
          )
        : Promise.resolve(null),
      db.get(
        `SELECT * FROM candidate_scores
         WHERE candidate_id = ? OR candidate_id = ?
         ORDER BY (training_summary_generated_at IS NOT NULL) DESC, updated_at DESC NULLS LAST
         LIMIT 1`,
        [cand.id, String(cand.public_id || "")]
      ),
      db.all(`SELECT * FROM candidate_stage_progress WHERE candidate_id = ? OR candidate_id = ?`, [
        cand.id,
        String(cand.public_id || ""),
      ]),
      db.all(
        `SELECT stage, score, total_score, passed, feedback, created_at
         FROM candidate_training_attempts
         WHERE candidate_id = ? OR candidate_id = ?
         ORDER BY created_at DESC`,
        [cand.id, String(cand.public_id || "")]
      ),
    ]);

    const sc = scoreRow || {};
    const resScore = sc.resume_score ?? cand.resume_score ?? null;
    const chkScore = sc.checklist_score ?? cand.checklist_score ?? null;
    const sitScore = sc.situations_score ?? cand.situations_score ?? null;
    const ovrScore = sc.overall_score ?? cand.overall_score ?? cand.score ?? null;

    const stageMap: Record<
      "professional" | "product" | "system",
      {
        label: string;
        passed: boolean;
        score: number | null;
        summary: string;
        strengths: string[];
        gaps: string[];
        fullText: string;
      }
    > = {
      professional: { label: "Профессия", passed: false, score: null, summary: "", strengths: [], gaps: [], fullText: "" },
      product: { label: "Продукт", passed: false, score: null, summary: "", strengths: [], gaps: [], fullText: "" },
      system: { label: "Система", passed: false, score: null, summary: "", strengths: [], gaps: [], fullText: "" },
    };

    for (const sp of stageProgressRows || []) {
      const k = normalizeStageKey(sp.stage);
      if (!k) continue;
      const ev = extractStageEvidence(safeParseJson(sp.employer_summary) || safeParseJson(sp.last_feedback));
      const passed = Boolean(sp.passed_at) || String(sp.status || "").toLowerCase() === "passed";
      const stScore = sp.best_score ?? sp.last_score ?? null;
      stageMap[k] = {
        label: stageMap[k].label,
        passed: stageMap[k].passed || passed,
        score: stScore != null ? Number(stScore) : stageMap[k].score,
        summary: ev.summary || stageMap[k].summary,
        strengths: ev.strengths.length > 0 ? ev.strengths : stageMap[k].strengths,
        gaps: ev.gaps.length > 0 ? ev.gaps : stageMap[k].gaps,
        fullText: ev.fullText || stageMap[k].fullText,
      };
    }

    for (const att of attemptRows || []) {
      const k = normalizeStageKey(att.stage);
      if (!k) continue;
      const attEv = extractStageEvidence(safeParseJson(att.feedback));
      const attScore = att.score != null ? Number(att.score) : null;
      const passed = Boolean(att.passed === 1 || att.passed === true);
      if (passed) stageMap[k].passed = true;
      if (stageMap[k].score === null && attScore !== null) stageMap[k].score = attScore;
      if (!stageMap[k].summary && attEv.summary) {
        stageMap[k].summary = attEv.summary;
        stageMap[k].strengths = attEv.strengths;
        stageMap[k].gaps = attEv.gaps;
        stageMap[k].fullText = attEv.fullText;
      }
    }

    const isCertified = String(cand.crm_stage || cand.stage || cand.current_stage || "").toLowerCase() === "certified";
    const allTrainingPassed =
      isCertified || (stageMap.professional.passed && stageMap.product.passed && stageMap.system.passed);
    const hasInterviewData =
      resScore != null || chkScore != null || sitScore != null || ovrScore != null || isCertified;

    if (!hasInterviewData || !allTrainingPassed) {
      return res.status(400).json({
        ok: false,
        error: "stages_not_completed",
        message: "Итог формируется только после прохождения всех этапов интервью и всех этапов обучения.",
      });
    }

    const resumeEv = extractStageEvidence(
      safeParseJson(sc.resume_feedback) || safeParseJson(cand.resume_ai_feedback),
      String(sc.assessment_summary || cand.notes || "")
    );
    const checklistEv = extractStageEvidence(
      safeParseJson(sc.checklist_feedback) || safeParseJson(cand.checklist_ai_feedback)
    );
    const situationsEv = extractStageEvidence(
      safeParseJson(sc.situations_feedback) || safeParseJson(cand.situations_ai_feedback)
    );
    const overallEv = extractStageEvidence(
      safeParseJson(sc.employer_overall_feedback) || safeParseJson(cand.ai_overall_summary)
    );

    const interviewSummariesText = [
      `1. Скрининг резюме: балл ${resScore ?? "—"}/100. Саммари: ${resumeEv.fullText || "Этап пройден."}`,
      `2. Чек-лист / Анкета: балл ${chkScore ?? "—"}/100. Саммари: ${checklistEv.fullText || "Этап пройден."}`,
      `3. Ролевые ситуации: балл ${sitScore ?? "—"}/100. Саммари: ${situationsEv.fullText || "Этап пройден."}`,
      `4. Общая оценка интервью: средний балл ${ovrScore ?? "—"}/100. Заключение: ${overallEv.fullText || "Успешно."}`,
    ].join("\n");

    const trainingSummariesText = (["professional", "product", "system"] as const)
      .map((k, idx) => {
        const st = stageMap[k];
        return `${idx + 1}. Этап обучения «${st.label}»: статус ${st.passed ? "пройден" : "в процессе"}, балл ${st.score ?? "—"}/100. Саммари этапа: ${st.fullText || "Тестирование и материал освоены."}`;
      })
      .join("\n");

    const candName = cand.full_name || cand.resume_name || cand.name || "Соискатель";
    const roleName = proj?.role_name || cand.role_name || "Специалист";
    const companyName = proj?.company_real_name || proj?.company_name || "Компания";

    const promptKey = isProMax ? "training_summary_evaluation_promax" : "training_summary_evaluation";
    const promptData = await getProTalkPrompt(promptKey, undefined, isProMax);
    const empPublicId = await resolveSummaryLauncherEmployerPublicId(db, req, body, cand, proj);
    const rawBotPrefix = promptData.bot?.user_prefix || "{id}_RRreview";
    const reviewSuffix =
      rawBotPrefix.includes("_") && !rawBotPrefix.includes("RRschool")
        ? rawBotPrefix.split("_").slice(1).join("_") || "RRreview"
        : "RRreview";
    const chatId = formatEmployerChatId(empPublicId, reviewSuffix);

    const fallbackUserPrompt = `Ты — ведущий HR-эксперт платформы «Робот Рекрутер». Проанализируй ВСЕ этапы кандидата (и этапы собеседования: резюме, анкета, ролевые ситуации; и этапы обучения: профессия, продукт, система) и сформируй развёрнутый итоговый отчёт для руководителя.

Кандидат: ${candName}
Должность: ${roleName}
Компания: ${companyName}

Саммари этапов интервью:
${interviewSummariesText}

Саммари этапов обучения:
${trainingSummariesText}

Требования:
- Обязательно дай развёрнутый общий вывод (4–6 связных предложений), объединяющий резюме, интервью и обучение.
- Обязательно заполни подробный разбор по каждому из 6 этапов в массиве stage_breakdown (ключ: resume, checklist, situations, professional, product, system).
- Без капслока, только подтверждённые факты, строго валидный JSON:
{
  "score": 0..100,
  "data_completeness": 100,
  "verdict": "Краткий вердикт",
  "summary": "Развёрнутый общий вывод по резюме, интервью и обучению (4-6 предложений)",
  "interview_summary": {
    "score": ${ovrScore ?? 0},
    "verdict": "Краткий итог интервью",
    "summary": "Подробное саммари по резюме, анкете и ситуациям (2-3 предложения)"
  },
  "stage_breakdown": [
    {"key": "resume", "title": "Скрининг резюме", "score": ${resScore ?? 0}, "status": "оценка", "summary": "Вывод по резюме (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "checklist", "title": "Чек-лист / Анкета", "score": ${chkScore ?? 0}, "status": "оценка", "summary": "Вывод по анкете", "strengths": ["..."], "gaps": ["..."]},
    {"key": "situations", "title": "Ролевые ситуации", "score": ${sitScore ?? 0}, "status": "оценка", "summary": "Вывод по кейсам", "strengths": ["..."], "gaps": ["..."]},
    {"key": "professional", "title": "Обучение: Профессия", "score": ${stageMap.professional.score ?? 0}, "status": "пройден", "summary": "Вывод по модулю Профессия", "strengths": ["..."], "gaps": ["..."]},
    {"key": "product", "title": "Обучение: Продукт", "score": ${stageMap.product.score ?? 0}, "status": "пройден", "summary": "Вывод по модулю Продукт", "strengths": ["..."], "gaps": ["..."]},
    {"key": "system", "title": "Обучение: Система", "score": ${stageMap.system.score ?? 0}, "status": "пройден", "summary": "Вывод по модулю Система", "strengths": ["..."], "gaps": ["..."]}
  ],
  "completed_stages": ["Резюме", "Чек-лист", "Ситуации", "Профессия", "Продукт", "Система"],
  "missing_stages": [],
  "mastered_topics": ["Ключевая сильная компетенция 1", "Ключевая сильная компетенция 2"],
  "weak_topics": ["Зона внимания или вопрос для проверки на старте"],
  "risks": [{"title": "Риск при наличии", "evidence": "Основание из саммари", "severity": "low"}],
  "red_flags": [],
  "revision_plan": ["Рекомендация на первую неделю адаптации"],
  "readiness": "Развёрнутая оценка готовности к самостоятельной работе",
  "recommendation": "Итоговая управленческая рекомендация для руководителя"
}`;

    const llmMessages = buildLlmMessagesFromPrompt(
      promptData,
      {
        candidate_name: candName,
        role_name: roleName,
        company_name: companyName,
        interview_summaries: interviewSummariesText,
        training_summaries: trainingSummariesText,
        resume_score: resScore ?? "—",
        checklist_score: chkScore ?? "—",
        situations_score: sitScore ?? "—",
        overall_score: ovrScore ?? "—",
        prof_score: stageMap.professional.score ?? "—",
        prod_score: stageMap.product.score ?? "—",
        sys_score: stageMap.system.score ?? "—",
      },
      fallbackUserPrompt
    );

    let aiText = "";
    try {
      aiText = await callProTalkLLM("training_review", llmMessages, undefined, chatId, cand.project_id, promptKey, isProMax);
    } catch (err: any) {
      const failedJobId = storeFailedAiJob(err, "training_summary", req.body, cand.id);
      return res.status(502).json({
        ok: false,
        job_id: failedJobId,
        candidate_id: cand.id,
        retryable: true,
        error: `Ошибка вызова нейросети: ${err?.message || "ИИ временно недоступен"}. Попробуйте повторить с RR ProMax.`,
      });
    }

    const { finalScore, structuredReport } = normalizeTrainingSummaryResponse(aiText, {
      candName,
      ovrScore: ovrScore != null ? Number(ovrScore) : null,
      resScore: resScore != null ? Number(resScore) : null,
      chkScore: chkScore != null ? Number(chkScore) : null,
      sitScore: sitScore != null ? Number(sitScore) : null,
      resumeEv,
      checklistEv,
      situationsEv,
      stageMap,
    });

    const sourceHash = crypto
      .createHash("sha1")
      .update(`${interviewSummariesText}\n${trainingSummariesText}`)
      .digest("hex")
      .slice(0, 16);

    const generatedAtIso = new Date().toISOString();
    const feedbackJsonStr = JSON.stringify(structuredReport);
    const candFeedbackStr = JSON.stringify({
      score: structuredReport.score,
      verdict: structuredReport.verdict,
      summary: structuredReport.summary,
      mastered_topics: structuredReport.mastered_topics,
      recommendation: structuredReport.recommendation,
    });

    // Ensure canonical UUID candidate_id row without split legacy public_id shadows
    if (cand.public_id && String(cand.public_id) !== String(cand.id)) {
      const legacyPubRow = await db.get(
        `SELECT id FROM candidate_scores WHERE candidate_id = ? LIMIT 1`,
        [String(cand.public_id)]
      );
      if (legacyPubRow) {
        const canonicalRow = await db.get(
          `SELECT id FROM candidate_scores WHERE candidate_id = ? LIMIT 1`,
          [cand.id]
        );
        if (!canonicalRow) {
          await db.run(
            `UPDATE candidate_scores SET candidate_id = ? WHERE id = ?`,
            [cand.id, legacyPubRow.id]
          );
        }
      }
    }

    await db.run(
      `INSERT INTO candidate_scores (
        candidate_id, training_employer_feedback, training_candidate_feedback,
        training_summary_score, training_summary_generated_at, training_summary_source_hash, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (candidate_id) DO UPDATE SET
        training_employer_feedback = EXCLUDED.training_employer_feedback,
        training_candidate_feedback = EXCLUDED.training_candidate_feedback,
        training_summary_score = EXCLUDED.training_summary_score,
        training_summary_generated_at = EXCLUDED.training_summary_generated_at,
        training_summary_source_hash = EXCLUDED.training_summary_source_hash,
        updated_at = EXCLUDED.updated_at`,
      [cand.id, feedbackJsonStr, candFeedbackStr, String(finalScore), generatedAtIso, sourceHash, generatedAtIso]
    );

    // Authoritative readback from PostgreSQL so caller receives verified DB truth
    const persistedRow = await db.get(
      `SELECT training_employer_feedback, training_candidate_feedback, training_summary_score,
              training_summary_generated_at, training_summary_source_hash
       FROM candidate_scores
       WHERE candidate_id = ?
       LIMIT 1`,
      [cand.id]
    );
    if (!persistedRow || !persistedRow.training_employer_feedback) {
      throw new Error("Не удалось подтвердить сохранение итогового отчёта в базе данных.");
    }

    const persistedFeedback = safeParseJson(persistedRow.training_employer_feedback) || structuredReport;
    const persistedCandFeedback = safeParseJson(persistedRow.training_candidate_feedback) || undefined;
    const persistedScore =
      persistedRow.training_summary_score != null ? Number(persistedRow.training_summary_score) : finalScore;
    const persistedGeneratedAt = persistedRow.training_summary_generated_at || generatedAtIso;

    const jobId = `job-tsum-${Date.now()}`;
    candidateAiJobStore.set(jobId, {
      id: jobId,
      candidate_id: cand.id,
      task_type: "training_summary",
      status: isProMax ? "fallback_succeeded" : "primary_succeeded",
      result: persistedFeedback,
      payload: req.body,
    });

    return res.json({
      ok: true,
      persisted_in_db: true,
      job_id: jobId,
      status: isProMax ? "fallback_succeeded" : "primary_succeeded",
      terminal: true,
      chat_id: chatId,
      score: persistedScore,
      training_summary_score: persistedScore,
      training_summary_generated_at: persistedGeneratedAt,
      training_summary_source_hash: persistedRow.training_summary_source_hash || sourceHash,
      generated_at: persistedGeneratedAt,
      training_employer_feedback: persistedFeedback,
      training_candidate_feedback: persistedCandFeedback,
      report: persistedFeedback,
    });
  } catch (err: any) {
    console.error("[evaluate-training-summary-v2 Error]:", err);
    return res.status(500).json({ ok: false, error: err?.message || "summary_failed" });
  }
};
