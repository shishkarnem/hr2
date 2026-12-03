import type { PgDBWrapper } from "../../../../db";
import { extractProseText, safeParseJson } from "../../../../aiHelpers/summary/trainingSummaryNormalizer";
import type {
  CompanyVacancyLinks,
  RichContactInfo,
  RichMediaAttachment,
  RichScoreRow,
} from "../../core/types";
import { resolveCompanyAndVacancyLinks } from "../../core/landingLinks";
import { resolveStorageAsset, toPublicBrowserUrl } from "../../media/storageResolver";
import {
  prepareAudioAttachment,
  prepareDocumentAttachment,
  preparePhotoAttachment,
} from "../../media/mediaConverter";
import {
  aiMarkdownToRichHtml,
  escRich,
  formatAiMarkdownForRich,
  tgButtonCopy,
  tgButtonUrl,
  truncateProse,
} from "../../core/markdownBuilder";
import { isStaleResumeErrorText } from "../../../../aiHelpers/common";
import { normalizeOriginUrl } from "../../../telegram";
import {
  CUSTOM_FIELD_PRESET_SUGGESTIONS,
  STANDARD_CANDIDATE_FIELDS,
  buildDefaultVacancyCustomFields,
  extractCustomFieldsFromCandidateRow,
  extractStandardFieldsFromCandidateRow,
  formatFieldValueForDisplay,
  parseVacancyCandidateFieldsConfig,
} from "../../../../../src/lib/candidateFields";

export interface StageFeedbackBlock {
  summary: string;
  strengths: string[];
  gaps: string[];
}

export interface TrainingStageSnapshot {
  stage: "professional" | "product" | "systems";
  title: string;
  bestScore: number | null;
  lastScore: number | null;
  passed: boolean;
  summary: string;
}

export interface CandidateProfileFieldRow {
  label: string;
  value: string;
  group: "contacts" | "standard" | "custom";
}

export interface LoadedCandidateSnapshot {
  candRow: any;
  scoreRow: any;
  projRow: any;
  links: CompanyVacancyLinks;
  candId: string;
  candPub: string;
  fullName: string;
  contacts: RichContactInfo;
  resumeScore: number | null;
  checklistScore: number | null;
  situationsScore: number | null;
  overallScore: number | null;
  passScore: number;
  resumeFeedback: StageFeedbackBlock;
  checklistFeedback: StageFeedbackBlock;
  situationsFeedback: StageFeedbackBlock;
  overallVerdict: string;
  overallRecommendation: string;
  trainingStages: Record<"professional" | "product" | "systems", TrainingStageSnapshot>;
  trainingSummaryText: string;
  trainingRecommendation: string;
  trainingLearnedTopics: string[];
  trainingWeakTopics?: string[];
  trainingInterviewSummary?: string;
  trainingPracticeReadiness: string;
  profileFieldsFull?: CandidateProfileFieldRow[];
  profileFieldsCompact?: CandidateProfileFieldRow[];
  avatarPublicUrl: string | null;
  resumePublicUrl: string | null;
  resumeFilename: string | null;
  resumeIsExternal: boolean;
  audioPublicUrl: string | null;
  avatarMedia: RichMediaAttachment | null;
  resumeMedia: RichMediaAttachment | null;
  audioMedia: RichMediaAttachment | null;
  originDomain?: string | null;
}

function cleanDbStr(raw: any): string {
  if (raw === null || raw === undefined) return "";
  const s = String(raw).trim();
  const low = s.toLowerCase();
  if (!s || low === "null" || low === "undefined" || low === "[object object]") return "";
  return s;
}

function parseFeedbackBlock(raw: any): StageFeedbackBlock {
  if (!cleanDbStr(raw)) return { summary: "", strengths: [], gaps: [] };
  const parsed = safeParseJson(raw);
  if (!parsed || typeof parsed !== "object") {
    return { summary: truncateProse(extractProseText(raw), 30000), strengths: [], gaps: [] };
  }
  const summary = truncateProse(
    extractProseText(
      parsed.summary ??
        parsed.overall_summary ??
        parsed.explanation ??
        parsed.feedback ??
        parsed.comment ??
        parsed.conclusion ??
        parsed
    ),
    30000
  );
  const toList = (val: any): string[] => {
    if (!Array.isArray(val)) return [];
    return val.map((x) => truncateProse(extractProseText(x), 4000)).filter(Boolean).slice(0, 30);
  };
  return {
    summary,
    strengths: toList(parsed.strengths || parsed.pros || parsed.strong_points),
    gaps: toList(parsed.gaps || parsed.weaknesses || parsed.areas_for_improvement || parsed.risks),
  };
}

function normalizeTrainingKey(raw: string): "professional" | "product" | "systems" | null {
  const s = String(raw || "").toLowerCase();
  if (s.includes("prof") || s.includes("профес")) return "professional";
  if (s.includes("prod") || s.includes("продукт")) return "product";
  if (s.includes("sys") || s.includes("систем")) return "systems";
  return null;
}

function findStageBreakdownSummary(trEmpParsed: any, stageKey: "professional" | "product" | "systems"): string {
  const list = Array.isArray(trEmpParsed?.stage_breakdown)
    ? trEmpParsed.stage_breakdown
    : Array.isArray(trEmpParsed?.stages)
    ? trEmpParsed.stages
    : [];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const norm = normalizeTrainingKey(String(entry.stage || entry.title || entry.name || ""));
    if (norm === stageKey) {
      const txt = extractProseText(entry.summary || entry.conclusion || entry.feedback || entry.description);
      if (cleanDbStr(txt)) return truncateProse(txt, 30000);
    }
  }
  return "";
}

function isPerQuestionQuizNoise(raw: any): boolean {
  const s = cleanDbStr(raw);
  if (!s) return false;
  const parsed = safeParseJson(s);
  if (Array.isArray(parsed)) return true;
  if (parsed && typeof parsed === "object" && Array.isArray(parsed.per_question) && !parsed.candidate_summary && !parsed.summary) {
    return true;
  }
  const matches = s.match(/(?:ответ\s+(?:правильный|верный|частично|неверный)|ответ\s+не\s+указан)/gi);
  return Boolean(matches && matches.length >= 2);
}

function resolveTrainingStageSummary(
  row: any,
  stageKey: "professional" | "product" | "systems",
  trEmpParsed: any
): string {
  const emp = cleanDbStr(row?.employer_summary);
  if (emp) {
    const t = truncateProse(extractProseText(emp), 30000);
    if (t && !isPerQuestionQuizNoise(t)) return t;
  }

  const candSum = cleanDbStr(row?.candidate_summary);
  if (candSum) {
    const t = truncateProse(extractProseText(candSum), 30000);
    if (t && !isPerQuestionQuizNoise(t)) return t;
  }

  const fromBreakdown = findStageBreakdownSummary(trEmpParsed, stageKey);
  if (fromBreakdown) return fromBreakdown;

  const lastFb = cleanDbStr(row?.last_feedback);
  if (lastFb && !isPerQuestionQuizNoise(lastFb)) {
    const parsedLast = safeParseJson(lastFb);
    if (parsedLast && typeof parsedLast === "object" && !Array.isArray(parsedLast)) {
      const sum = cleanDbStr(parsedLast.candidate_summary || parsedLast.summary || parsedLast.conclusion);
      if (sum) return truncateProse(extractProseText(sum), 30000);
    } else if (!parsedLast) {
      return truncateProse(extractProseText(lastFb), 30000);
    }
  }

  return "";
}

export function extractCandidateProfileFields(
  candRow: any,
  projRow: any,
  opts: { excludeLargeFields?: boolean } = {}
): CandidateProfileFieldRow[] {
  if (!candRow || typeof candRow !== "object") return [];
  const rows: CandidateProfileFieldRow[] = [];
  const seenKeys = new Set<string>();
  const std = extractStandardFieldsFromCandidateRow(candRow);
  const custom = extractCustomFieldsFromCandidateRow(candRow);

  const headerDedupKeys = new Set(["full_name", "resume_url", "phone", "email", "social_telegram"]);
  const largeKeys = new Set(["work_experience", "education"]);
  const socialContactKeys = new Set([
    "social_whatsapp",
    "social_instagram",
    "social_vk",
    "social_max",
    "social_setka",
    "social_github",
  ]);

  const primaryTg = String(
    cleanDbStr(candRow?.social_telegram) || cleanDbStr(std?.social_telegram) || cleanDbStr(candRow?.telegram_username)
  )
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "")
    .replace(/^@+/, "")
    .toLowerCase();

  const rawTgUser = cleanDbStr(candRow?.telegram_username).replace(/^@+/, "");
  if (rawTgUser && rawTgUser.toLowerCase() !== primaryTg) {
    rows.push({ label: "Telegram username", value: `@${rawTgUser}`, group: "contacts" });
    seenKeys.add("telegram_username");
  }

  // 1. Extra social contacts first
  for (const def of STANDARD_CANDIDATE_FIELDS) {
    if (!socialContactKeys.has(def.key)) continue;
    const formatted = cleanDbStr(formatFieldValueForDisplay(std[def.key]));
    if (!formatted) continue;
    rows.push({ label: def.label, value: formatted, group: "contacts" });
    seenKeys.add(def.key);
  }

  // 2. Remaining standard fields (city, region, country, salary, schedule, etc.)
  for (const def of STANDARD_CANDIDATE_FIELDS) {
    if (headerDedupKeys.has(def.key) || socialContactKeys.has(def.key) || seenKeys.has(def.key)) continue;
    if (opts.excludeLargeFields && largeKeys.has(def.key)) continue;
    const formatted = cleanDbStr(formatFieldValueForDisplay(std[def.key]));
    if (!formatted) continue;
    rows.push({ label: def.label, value: formatted, group: "standard" });
    seenKeys.add(def.key);
  }

  // 3. Custom fields (configured on vacancy, defaults, presets, or ad-hoc keys)
  const vacCustomDefs = parseVacancyCandidateFieldsConfig(projRow?.candidate_fields_config).customFields;
  const fallbackDefs = buildDefaultVacancyCustomFields(cleanDbStr(projRow?.role_name || candRow?.role_name));
  const labelByKey = new Map<string, string>();
  for (const d of [...CUSTOM_FIELD_PRESET_SUGGESTIONS, ...fallbackDefs, ...vacCustomDefs]) {
    if (d?.key && d?.label) labelByKey.set(d.key, d.label);
  }

  for (const [k, rawVal] of Object.entries(custom || {})) {
    const formatted = cleanDbStr(formatFieldValueForDisplay(rawVal));
    if (!formatted) continue;
    const label = labelByKey.get(k) || k.replace(/_/g, " ");
    rows.push({ label, value: formatted, group: "custom" });
  }

  return rows;
}

export function formatCandidateProfileMarkdown(rows: CandidateProfileFieldRow[]): string {
  if (!Array.isArray(rows) || rows.length === 0) return "";
  return rows
    .map((r) => `- **${formatAiMarkdownForRich(r.label)}:** ${formatAiMarkdownForRich(r.value)}`)
    .join("\n");
}

export async function loadCandidateRichSnapshot(
  db: PgDBWrapper,
  params: {
    candidateOrId: any;
    projectId?: string | number | null;
    projRow?: any;
    includeAvatar?: boolean;
    includeResumeMedia?: boolean;
    includeAudioMedia?: boolean;
    originDomain?: string | null;
  }
): Promise<LoadedCandidateSnapshot> {
  const rawCand = params.candidateOrId;
  const searchKey = String(typeof rawCand === "object" ? rawCand?.id || rawCand?.public_id || "" : rawCand || "").trim();
  const cleanKey = searchKey.replace(/^cand(idate)?-?/i, "").trim();

  let candRow: any = typeof rawCand === "object" && rawCand ? { ...rawCand } : null;
  if (searchKey) {
    try {
      const dbCand = await db.get(
        `SELECT * FROM candidates WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [searchKey, searchKey, cleanKey]
      );
      if (dbCand) candRow = { ...(candRow || {}), ...dbCand };
    } catch {}
  }

  const stdFields = safeParseJson(candRow?.standard_fields_json) || {};
  const dataFields = safeParseJson(candRow?.data_json) || {};
  const effOrigin =
    normalizeOriginUrl(params.originDomain) ||
    normalizeOriginUrl(dataFields?.origin_domain) ||
    normalizeOriginUrl(stdFields?.origin_domain) ||
    normalizeOriginUrl(candRow?.origin_domain) ||
    null;

  const candId = cleanDbStr(candRow?.id) || cleanDbStr(searchKey);
  const candPub = cleanDbStr(candRow?.public_id) || candId;
  const fullName =
    cleanDbStr(candRow?.full_name) ||
    cleanDbStr(candRow?.name) ||
    cleanDbStr(candRow?.email) ||
    (candPub ? `Кандидат #${candPub}` : "Кандидат");

  const effProjId = params.projRow?.id || params.projectId || candRow?.project_id || null;
  let projRow = params.projRow || null;
  if (!projRow && effProjId) {
    try {
      const cleanPid = String(effProjId).replace(/^vac_?/i, "").trim();
      projRow = await db.get(
        `SELECT * FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [String(effProjId), String(effProjId), cleanPid]
      );
    } catch {}
  }

  const links = await resolveCompanyAndVacancyLinks(db, {
    projectId: effProjId,
    projRow,
    companyId: candRow?.company_id || projRow?.company_id,
    fallbackRoleName: cleanDbStr(candRow?.role_name) || null,
    originDomain: effOrigin,
  });

  let scoreRow: any = null;
  let stageRows: any[] = [];
  if (candId) {
    try {
      scoreRow = await db.get(`SELECT * FROM candidate_scores WHERE candidate_id = ? LIMIT 1`, [candId]);
    } catch {}
    try {
      stageRows =
        (await db.all(`SELECT * FROM candidate_stage_progress WHERE candidate_id = ?`, [candId])) || [];
    } catch {}
  }

  const numOrNull = (v: any): number | null => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  };

  const resumeScore = numOrNull(candRow?.resume_score ?? scoreRow?.resume_score);
  const checklistScore = numOrNull(candRow?.checklist_score ?? scoreRow?.checklist_score);
  const situationsScore = numOrNull(candRow?.situations_score ?? scoreRow?.situations_score);
  const overallScore = numOrNull(candRow?.overall_score ?? scoreRow?.overall_score ?? candRow?.score);
  const passScore = Math.max(1, Number(projRow?.interview_pass_score ?? 70));

  const rawResumeFeedback = parseFeedbackBlock(scoreRow?.resume_feedback || candRow?.resume_ai_feedback);
  const resumeFeedback =
    resumeScore != null && resumeScore > 0 && isStaleResumeErrorText(rawResumeFeedback.summary)
      ? { ...rawResumeFeedback, summary: "" }
      : rawResumeFeedback;
  const checklistFeedback = parseFeedbackBlock(scoreRow?.checklist_feedback || candRow?.checklist_ai_feedback);
  const situationsFeedback = parseFeedbackBlock(scoreRow?.situations_feedback || candRow?.situations_ai_feedback);

  const rawAssessmentSummary = cleanDbStr(scoreRow?.assessment_summary);
  const hasRealScores =
    (resumeScore != null && resumeScore > 0) ||
    (checklistScore != null && checklistScore > 0) ||
    (situationsScore != null && situationsScore > 0) ||
    (overallScore != null && overallScore > 0);
  const safeAssessmentSummary =
    rawAssessmentSummary && !(hasRealScores && isStaleResumeErrorText(rawAssessmentSummary))
      ? rawAssessmentSummary
      : "";

  const empOverallParsed = safeParseJson(scoreRow?.employer_overall_feedback);
  const rawOverallVerdict = truncateProse(
    extractProseText(
      empOverallParsed?.summary ||
        empOverallParsed?.verdict ||
        candRow?.ai_overall_summary ||
        safeAssessmentSummary ||
        scoreRow?.employer_overall_feedback ||
        dataFields?.ai_overall_summary
    ),
    30000
  );
  const overallVerdict =
    hasRealScores && isStaleResumeErrorText(rawOverallVerdict) ? "" : rawOverallVerdict;
  const rawOverallRec = truncateProse(
    extractProseText(empOverallParsed?.recommendation || empOverallParsed || scoreRow?.employer_overall_feedback),
    30000
  );
  const overallRecommendation =
    hasRealScores && isStaleResumeErrorText(rawOverallRec) ? "" : rawOverallRec;

  const trEmpParsed = safeParseJson(scoreRow?.training_employer_feedback);
  const trainingStages: LoadedCandidateSnapshot["trainingStages"] = {
    professional: {
      stage: "professional",
      title: "Профессия",
      bestScore: null,
      lastScore: null,
      passed: false,
      summary: findStageBreakdownSummary(trEmpParsed, "professional"),
    },
    product: {
      stage: "product",
      title: "Продукт",
      bestScore: null,
      lastScore: null,
      passed: false,
      summary: findStageBreakdownSummary(trEmpParsed, "product"),
    },
    systems: {
      stage: "systems",
      title: "Системы",
      bestScore: null,
      lastScore: null,
      passed: false,
      summary: findStageBreakdownSummary(trEmpParsed, "systems"),
    },
  };
  for (const r of stageRows) {
    const k = normalizeTrainingKey(r.stage);
    if (!k) continue;
    trainingStages[k] = {
      stage: k,
      title: k === "professional" ? "Профессия" : k === "product" ? "Продукт" : "Системы",
      bestScore: numOrNull(r.best_score ?? r.last_score),
      lastScore: numOrNull(r.last_score),
      passed: Boolean(r.passed_at),
      summary: resolveTrainingStageSummary(r, k, trEmpParsed),
    };
  }

  const trainingSummaryText = truncateProse(
    extractProseText(trEmpParsed?.summary || trEmpParsed?.overall_summary || trEmpParsed),
    30000
  );
  const trainingRecommendation = truncateProse(
    extractProseText(trEmpParsed?.recommendation || trEmpParsed?.final_recommendation),
    30000
  );
  const rawLearnedTopics = Array.isArray(trEmpParsed?.mastered_topics)
    ? trEmpParsed.mastered_topics
    : Array.isArray(trEmpParsed?.learned_topics)
    ? trEmpParsed.learned_topics
    : [];
  const trainingLearnedTopics = rawLearnedTopics
    .map((x: any) => truncateProse(extractProseText(x), 3000))
    .filter(Boolean)
    .slice(0, 30);
  const trainingWeakTopics = Array.isArray(trEmpParsed?.weak_topics)
    ? trEmpParsed.weak_topics.map((x: any) => truncateProse(extractProseText(x), 3000)).filter(Boolean).slice(0, 30)
    : [];
  const trainingInterviewSummary = truncateProse(
    extractProseText(trEmpParsed?.interview_summary),
    30000
  );
  const trainingPracticeReadiness = truncateProse(
    extractProseText(trEmpParsed?.readiness || trEmpParsed?.practice_readiness),
    30000
  );

  const phone = cleanDbStr(candRow?.phone) || cleanDbStr(stdFields?.phone) || cleanDbStr(dataFields?.phone);
  const email = cleanDbStr(candRow?.email) || cleanDbStr(stdFields?.email) || cleanDbStr(dataFields?.email);
  const rawTg =
    cleanDbStr(candRow?.social_telegram) ||
    cleanDbStr(stdFields?.social_telegram) ||
    cleanDbStr(candRow?.telegram_username);
  const telegram = rawTg.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "").replace(/^@+/, "");

  const isLogoOrPlaceholderUrl = (u: string | null): boolean => {
    if (!u) return false;
    return /(default[-_]?avatar|avatar[-_]?default|no[-_]?avatar|placeholder|rr-logo|pwa-512|pwa-192|favicon\.|\/files\/11(\/|$)|\/files\/110(\/|$)|\/files\/1(\/|$)|GgMpJwQ9JCkYKglyGHQMDkIGOR0fDho9PCs3F1wJCj8mZg4Y)/i.test(
      u
    );
  };
  const candidateAvatarRaw =
    cleanDbStr(candRow?.avatar_url) ||
    cleanDbStr(candRow?.photo_url) ||
    cleanDbStr(stdFields?.avatar_url) ||
    cleanDbStr(stdFields?.photo_url) ||
    cleanDbStr(dataFields?.avatar_url) ||
    cleanDbStr(dataFields?.photo_url) ||
    null;
  const rawAvatar = candidateAvatarRaw && !isLogoOrPlaceholderUrl(candidateAvatarRaw) ? candidateAvatarRaw : null;
  const rawResume = cleanDbStr(candRow?.resume_url) || cleanDbStr(stdFields?.resume_url) || cleanDbStr(dataFields?.resume_url) || null;
  const rawAudio =
    cleanDbStr(candRow?.voice_url) ||
    cleanDbStr(candRow?.audio_url) ||
    cleanDbStr(stdFields?.voice_url) ||
    cleanDbStr(stdFields?.audio_url) ||
    cleanDbStr(dataFields?.voice_url) ||
    cleanDbStr(dataFields?.audio_url) ||
    null;

  const avatarAsset = rawAvatar ? await resolveStorageAsset(db, rawAvatar, `avatar_${candPub || "cand"}`) : null;
  const resumeAsset = rawResume
    ? await resolveStorageAsset(db, rawResume, cleanDbStr(candRow?.resume_name) || `Резюме_${fullName}`)
    : null;
  const audioAsset = rawAudio ? await resolveStorageAsset(db, rawAudio, `Голосовой_ответ_${fullName}`) : null;

  let avatarMedia: RichMediaAttachment | null = null;
  if (params.includeAvatar && avatarAsset?.resolvedUrl) {
    const prep = await preparePhotoAttachment(avatarAsset, `avatar_${candPub}`);
    if (prep) {
      avatarMedia = {
        id: "avatar",
        type: "photo",
        url: avatarAsset.resolvedUrl,
        buffer: prep.buffer,
        filename: prep.filename,
        mimeType: prep.mimeType,
      };
    } else if (/^https?:\/\//i.test(avatarAsset.resolvedUrl)) {
      avatarMedia = {
        id: "avatar",
        type: "photo",
        url: avatarAsset.resolvedUrl,
        filename: avatarAsset.filename || `avatar_${candPub}.jpg`,
      };
    }
  }

  let resumeMedia: RichMediaAttachment | null = null;
  if (params.includeResumeMedia && resumeAsset?.resolvedUrl && !resumeAsset.isExternalWebPage) {
    const prep = await prepareDocumentAttachment(resumeAsset, `Резюме_${fullName}`);
    if (prep) {
      resumeMedia = {
        id: "resume",
        type: "document",
        url: resumeAsset.resolvedUrl,
        buffer: prep.buffer,
        filename: prep.filename,
        mimeType: prep.mimeType,
      };
    }
  }

  let audioMedia: RichMediaAttachment | null = null;
  if (params.includeAudioMedia && audioAsset?.resolvedUrl) {
    const prep = await prepareAudioAttachment(audioAsset, `Голосовой_ответ_${fullName}`);
    if (prep) {
      audioMedia = {
        id: "voice",
        type: "audio",
        url: audioAsset.resolvedUrl,
        buffer: prep.buffer,
        filename: prep.filename,
        mimeType: prep.mimeType,
      };
    }
  }

  const profileFieldsFull = extractCandidateProfileFields(candRow, projRow, { excludeLargeFields: false });
  const profileFieldsCompact = extractCandidateProfileFields(candRow, projRow, { excludeLargeFields: true });

  return {
    candRow,
    scoreRow,
    projRow,
    links,
    candId,
    candPub,
    fullName,
    contacts: { phone, email, telegram },
    resumeScore,
    checklistScore,
    situationsScore,
    overallScore,
    passScore,
    resumeFeedback,
    checklistFeedback,
    situationsFeedback,
    overallVerdict,
    overallRecommendation,
    trainingStages,
    trainingSummaryText,
    trainingRecommendation,
    trainingLearnedTopics,
    trainingWeakTopics,
    trainingInterviewSummary,
    trainingPracticeReadiness,
    profileFieldsFull,
    profileFieldsCompact,
    avatarPublicUrl: avatarAsset?.resolvedUrl || toPublicBrowserUrl(rawAvatar, effOrigin) || null,
    resumePublicUrl: resumeAsset?.resolvedUrl || null,
    resumeFilename: resumeAsset?.filename || candRow?.resume_name || null,
    resumeIsExternal: Boolean(resumeAsset?.isExternalWebPage),
    audioPublicUrl: audioAsset?.resolvedUrl || null,
    avatarMedia,
    resumeMedia,
    audioMedia,
    originDomain: effOrigin,
  };
}

export function buildCandidateContactsHtml(contacts: RichContactInfo): string {
  const parts: string[] = [];
  if (contacts.phone) {
    parts.push(`📞 <b>Телефон:</b> ${tgButtonCopy(contacts.phone, contacts.phone)}`);
  }
  if (contacts.email) {
    parts.push(`✉️ <b>Email:</b> ${tgButtonCopy(contacts.email, contacts.email)}`);
  }
  if (contacts.telegram) {
    const handle = `@${contacts.telegram}`;
    parts.push(
      `💬 <b>Telegram:</b> ${tgButtonUrl(handle, `https://t.me/${contacts.telegram}`)} ${tgButtonCopy("Копировать", handle)}`
    );
  }
  return parts.join("\n\n");
}

export function buildInterviewScoresRows(snap: LoadedCandidateSnapshot): RichScoreRow[] {
  const rows: RichScoreRow[] = [];
  if (snap.resumeScore !== null) {
    rows.push({
      label: "Скрининг резюме",
      score: `${snap.resumeScore}/100`,
      status: snap.resumeScore >= snap.passScore ? "Выше порога" : "Ниже порога",
    });
  }
  if (snap.checklistScore !== null) {
    rows.push({
      label: "Чек-лист",
      score: `${snap.checklistScore}/100`,
      status: snap.checklistScore >= snap.passScore ? "Выше порога" : "Ниже порога",
    });
  }
  if (snap.situationsScore !== null) {
    rows.push({
      label: "Ролевые ситуации",
      score: `${snap.situationsScore}/100`,
      status: snap.situationsScore >= snap.passScore ? "Выше порога" : "Ниже порога",
    });
  }
  if (snap.overallScore !== null) {
    rows.push({
      label: "Итого интервью",
      score: `${snap.overallScore}/100`,
      status: snap.overallScore >= snap.passScore ? `Порог ${snap.passScore} пройден` : `Ниже порога ${snap.passScore}`,
    });
  }
  return rows;
}

export function formatFeedbackBulletsHtml(title: string, block: StageFeedbackBlock): string {
  const lines: string[] = [];
  if (block.summary) {
    const renderedSummary = aiMarkdownToRichHtml(block.summary);
    if (renderedSummary) {
      lines.push(
        renderedSummary.includes("\n")
          ? `<b>${escRich(title)}:</b>\n\n${renderedSummary}`
          : `<b>${escRich(title)}:</b> ${renderedSummary}`
      );
    }
  }
  if (block.strengths.length > 0) {
    lines.push(`• <i>Сильные стороны:</i> ${block.strengths.map((s) => aiMarkdownToRichHtml(s)).filter(Boolean).join("; ")}`);
  }
  if (block.gaps.length > 0) {
    lines.push(`• <i>Зоны внимания:</i> ${block.gaps.map((g) => aiMarkdownToRichHtml(g)).filter(Boolean).join("; ")}`);
  }
  return lines.join("\n\n");
}

export function formatFeedbackBulletsMarkdown(title: string, block: StageFeedbackBlock): string {
  const lines: string[] = [];
  if (block.summary) {
    const renderedSummary = formatAiMarkdownForRich(block.summary);
    if (renderedSummary) {
      lines.push(`### ${escRich(title)}\n\n${renderedSummary}`);
    }
  }
  if (block.strengths.length > 0) {
    lines.push(`**Сильные стороны:**\n${block.strengths.map((s) => `- ${formatAiMarkdownForRich(s)}`).filter(Boolean).join("\n")}`);
  }
  if (block.gaps.length > 0) {
    lines.push(`**Зоны внимания:**\n${block.gaps.map((g) => `- ${formatAiMarkdownForRich(g)}`).filter(Boolean).join("\n")}`);
  }
  return lines.join("\n\n");
}
