import {
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Trophy,
  BookOpen,
  FileText,
  ClipboardCheck,
  MessageSquare,
  Briefcase,
  Gift,
  Settings,
  CheckCircle2,
  ListChecks,
} from "lucide-react";
import { toStrArr, toObjArr } from "@/lib/normalizeArrays";

export type TrainingSummaryStageItem = {
  key: string;
  category?: "interview" | "training";
  title: string;
  score?: number | null;
  status?: string;
  summary?: string;
  strengths?: string[];
  gaps?: string[];
};

export type TrainingSummaryEmployer = {
  score: number;
  data_completeness: number;
  verdict: string;
  summary: string;
  interview_summary?: {
    score?: number | null;
    verdict?: string;
    summary?: string;
  };
  stage_breakdown?: TrainingSummaryStageItem[];
  completed_stages: string[];
  missing_stages: string[];
  mastered_topics: string[];
  weak_topics: string[];
  risks?: { title: string; evidence: string; severity?: string }[];
  red_flags?: { title: string; evidence: string; severity?: string }[];
  revision_plan?: string[];
  readiness?: string;
  recommendation?: string;
};

function safeText(v: unknown, fallback = ""): string {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "string") {
    const t = v.trim();
    if (!t || t === "[object Object]") return fallback;
    return t;
  }
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) {
    const joined = v.map((item) => safeText(item)).filter(Boolean).join(" ");
    return joined || fallback;
  }
  if (typeof v === "object") {
    const o = v as Record<string, any>;
    for (const k of ["summary", "оценка", "общий вывод", "вывод", "итог", "текст", "описание", "заключение", "text", "comment", "verdict"]) {
      const candidate = safeText(o[k]);
      if (candidate) return candidate;
    }
    const vals = Object.entries(o)
      .map(([k, val]) => {
        const txt = safeText(val);
        return txt ? `${k}: ${txt}` : "";
      })
      .filter(Boolean);
    return vals.join(". ") || fallback;
  }
  return fallback;
}

function stageIcon(key: string) {
  const k = String(key || "").toLowerCase();
  if (k.includes("resume") || k.includes("резюм")) return <FileText className="w-4 h-4 text-[#E7C768] shrink-0" />;
  if (k.includes("check") || k.includes("чек") || k.includes("анкет")) return <ClipboardCheck className="w-4 h-4 text-[#E7C768] shrink-0" />;
  if (k.includes("situat") || k.includes("ситуац")) return <MessageSquare className="w-4 h-4 text-[#E7C768] shrink-0" />;
  if (k.includes("prof") || k.includes("профес")) return <Briefcase className="w-4 h-4 text-[#E7C768] shrink-0" />;
  if (k.includes("prod") || k.includes("продукт")) return <Gift className="w-4 h-4 text-[#E7C768] shrink-0" />;
  return <Settings className="w-4 h-4 text-[#E7C768] shrink-0" />;
}

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="text-[14px] font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
      {title}
    </div>
  );
}

function StageCard({ item }: { item: TrainingSummaryStageItem }) {
  const sc = item.score != null && Number.isFinite(Number(item.score)) ? Math.round(Number(item.score)) : null;
  const stSummary = safeText(item.summary);
  const stStrengths = toStrArr(item.strengths);
  const stGaps = toStrArr(item.gaps);
  const stStatus = safeText(item.status);

  return (
    <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 space-y-2.5 min-w-0">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {stageIcon(item.key)}
          <span className="text-[14px] font-bold text-white break-words">{safeText(item.title, item.key)}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {stStatus && (
            <span className="text-[14px] px-2.5 py-0.5 rounded-lg border border-white/20 text-white/85 bg-transparent">
              {stStatus}
            </span>
          )}
          <span className="text-[14px] font-mono font-bold px-2.5 py-0.5 rounded-lg border border-[#d4af37]/60 text-[#fceabb] bg-transparent">
            {sc != null ? `${sc}/100` : "—"}
          </span>
        </div>
      </div>

      {stSummary && <p className="text-[14px] text-white/90 leading-relaxed break-words">{stSummary}</p>}

      {stStrengths.length > 0 && (
        <div className="space-y-1 pt-1">
          <div className="text-[14px] font-semibold text-[#E7C768]">Подтверждено</div>
          <ul className="text-[14px] text-white/85 space-y-1 list-disc list-inside break-words">
            {stStrengths.slice(0, 3).map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {stGaps.length > 0 && (
        <div className="space-y-1 pt-1">
          <div className="text-[14px] font-semibold text-white/90">На что обратить внимание</div>
          <ul className="text-[14px] text-white/80 space-y-1 list-disc list-inside break-words">
            {stGaps.slice(0, 3).map((g, idx) => (
              <li key={idx}>{g}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function EmployerTrainingSummaryReport({ report }: { report: TrainingSummaryEmployer | string | null }) {
  let resolvedReport: any = report;
  if (typeof resolvedReport === "string") {
    const trimmed = resolvedReport.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") {
          resolvedReport = parsed;
        }
      } catch {}
    }
  }
  if (!resolvedReport || typeof resolvedReport !== "object") {
    return (
      <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-6 text-center text-[14px] text-white/85">
        Итоговый отчёт по обучению ещё не сформирован. Нажмите «Сформировать итог», когда будут готовы результаты этапов.
      </div>
    );
  }

  const r = resolvedReport as any;
  const verdict = safeText(r.verdict, "—");
  const readiness = safeText(r.readiness);
  const recommendation = safeText(r.recommendation);
  const scoreNum = r.score !== undefined && r.score !== null && Number.isFinite(Number(r.score)) ? Math.round(Number(r.score)) : null;
  const completenessNum =
    r.data_completeness !== undefined && r.data_completeness !== null && Number.isFinite(Number(r.data_completeness))
      ? Math.round(Number(r.data_completeness))
      : null;

  const interviewObj = r.interview_summary && typeof r.interview_summary === "object" ? r.interview_summary : null;
  const interviewScore =
    interviewObj?.score !== undefined && interviewObj?.score !== null && Number.isFinite(Number(interviewObj.score))
      ? Math.round(Number(interviewObj.score))
      : null;
  const interviewSummaryText = safeText(interviewObj?.summary || interviewObj);

  const stageBreakdown: TrainingSummaryStageItem[] = Array.isArray(r.stage_breakdown)
    ? r.stage_breakdown.filter((it: any) => it && typeof it === "object")
    : [];
  const interviewStages = stageBreakdown.filter(
    (s) => s.category === "interview" || ["resume", "checklist", "situations"].includes(String(s.key || "").toLowerCase())
  );
  const trainingStages = stageBreakdown.filter(
    (s) => s.category === "training" || ["professional", "product", "system"].includes(String(s.key || "").toLowerCase())
  );

  let summaryText = safeText(r.summary);
  if (!summaryText) {
    const fallbackParts = [interviewSummaryText, readiness, recommendation].filter(Boolean);
    summaryText = fallbackParts.join(" ");
  }

  const completedStages = toStrArr(r.completed_stages);
  const missingStages = toStrArr(r.missing_stages);
  const masteredTopics = toStrArr(r.mastered_topics);
  const weakTopics = toStrArr(r.weak_topics);
  const revisionPlan = toStrArr(r.revision_plan);
  type RR = { title: string; evidence: string; severity?: string };
  const risks = toObjArr<RR>(r.risks, (s) => ({ title: s, evidence: "" }));
  const redFlags = toObjArr<RR>(r.red_flags, (s) => ({ title: s, evidence: "" }));

  return (
    <div
      className="bg-transparent backdrop-blur-xl border border-[#d4af37]/45 rounded-2xl p-4 sm:p-5 space-y-5 shadow-[0_12px_40px_-15px_rgba(212,175,55,0.2)] min-w-0"
      data-testid="emp-training-summary"
    >
      {/* Header summary */}
      <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl border border-[#d4af37]/60 bg-transparent flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5 text-[#E7C768]" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="text-[16px] font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent break-words">
              Итоговый отчёт: интервью и обучение
            </div>
            <div className="text-[14px] text-white/90 break-words">
              Вердикт: <span className="font-semibold text-[#fceabb]">{verdict}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {interviewScore != null && (
                <span className="text-[14px] px-2.5 py-0.5 rounded-lg border border-white/20 text-white/90">
                  Интервью: {interviewScore}/100
                </span>
              )}
              <span className="text-[14px] px-2.5 py-0.5 rounded-lg border border-white/20 text-white/85">
                Полнота данных: {completenessNum != null ? `${completenessNum}%` : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <div className="text-[14px] text-white/75">Итоговый балл</div>
          <div className="text-3xl font-mono font-black bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
            {scoreNum != null ? `${scoreNum}/100` : "—"}
          </div>
        </div>
      </div>

      {/* Executive summary */}
      {summaryText && (
        <div className="bg-transparent backdrop-blur-xl border border-[#d4af37]/35 rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E7C768] shrink-0" />
            <SectionHeading title="Общий вывод" />
          </div>
          <p className="text-[14px] text-white/95 leading-relaxed break-words whitespace-pre-line">{summaryText}</p>
        </div>
      )}

      {/* Detailed breakdown: Interview stages */}
      {interviewStages.length > 0 && (
        <div className="space-y-3">
          <SectionHeading title="Анализ резюме и этапов собеседования" />
          {interviewSummaryText && (
            <p className="text-[14px] text-white/90 leading-relaxed break-words bg-transparent backdrop-blur-xl border border-white/15 rounded-2xl p-3.5">
              {interviewSummaryText}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3">
            {interviewStages.map((st, idx) => (
              <StageCard key={st.key || idx} item={st} />
            ))}
          </div>
        </div>
      )}

      {/* Detailed breakdown: Training stages */}
      {trainingStages.length > 0 && (
        <div className="space-y-3">
          <SectionHeading title="Анализ этапов обучения" />
          <div className="grid grid-cols-1 gap-3">
            {trainingStages.map((st, idx) => (
              <StageCard key={st.key || idx} item={st} />
            ))}
          </div>
        </div>
      )}

      {/* Completed / Missing stages pills (shown when stage_breakdown is absent or missing stages exist) */}
      {(stageBreakdown.length === 0 || missingStages.length > 0) && (completedStages.length > 0 || missingStages.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {completedStages.length > 0 && (
            <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 space-y-2">
              <SectionHeading title="Завершено" />
              <ul className="text-[14px] text-white/90 space-y-1 list-disc list-inside break-words">
                {completedStages.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {missingStages.length > 0 && (
            <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 space-y-2">
              <SectionHeading title="Не пройдено" />
              <ul className="text-[14px] text-white/80 space-y-1 list-disc list-inside break-words">
                {missingStages.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Strengths and Focus areas */}
      {(masteredTopics.length > 0 || weakTopics.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {masteredTopics.length > 0 && (
            <div className="bg-transparent backdrop-blur-xl border border-[#d4af37]/35 rounded-2xl p-4 space-y-2.5 min-w-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#E7C768] shrink-0" />
                <SectionHeading title="Сильные стороны и усвоенные темы" />
              </div>
              <ul className="text-[14px] text-white/90 space-y-1.5 list-disc list-inside break-words">
                {masteredTopics.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {weakTopics.length > 0 && (
            <div className="bg-transparent backdrop-blur-xl border border-white/25 rounded-2xl p-4 space-y-2.5 min-w-0">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E7C768] shrink-0" />
                <SectionHeading title="Зоны внимания и вопросы для проверки" />
              </div>
              <ul className="text-[14px] text-white/85 space-y-1.5 list-disc list-inside break-words">
                {weakTopics.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Risks and Red flags */}
      {risks.length > 0 && (
        <div className="space-y-2">
          <SectionHeading title="Риски" />
          <div className="space-y-2">
            {risks.map((risk, i) => (
              <div key={i} className="text-[14px] bg-transparent border border-white/20 rounded-2xl p-3.5 backdrop-blur-xl break-words">
                <div className="flex items-center gap-2 text-white font-semibold">
                  <AlertTriangle className="w-4 h-4 text-[#E7C768] shrink-0" />
                  <span>{safeText(risk.title)}</span>
                </div>
                {safeText(risk.evidence) && <div className="text-white/80 mt-1">{safeText(risk.evidence)}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
      {redFlags.length > 0 && (
        <div className="space-y-2">
          <SectionHeading title="Особые отметки" />
          <div className="space-y-2">
            {redFlags.map((rf, i) => (
              <div key={i} className="text-[14px] bg-transparent border border-[#d4af37]/45 rounded-2xl p-3.5 backdrop-blur-xl break-words">
                <div className="flex items-center gap-2 text-white font-semibold">
                  <ShieldAlert className="w-4 h-4 text-[#E7C768] shrink-0" />
                  <span>{safeText(rf.title)}</span>
                </div>
                {safeText(rf.evidence) && <div className="text-white/80 mt-1">{safeText(rf.evidence)}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Adaptation plan */}
      {revisionPlan.length > 0 && (
        <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[#E7C768] shrink-0" />
            <SectionHeading title="План адаптации и повторения" />
          </div>
          <ul className="text-[14px] text-white/90 space-y-1.5 list-disc list-inside break-words">
            {revisionPlan.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Readiness & Final recommendation */}
      {(readiness || recommendation) && (
        <div className="space-y-3">
          {readiness && (
            <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 space-y-1.5">
              <SectionHeading title="Готовность к практике" />
              <div className="text-[14px] text-white/95 flex items-start gap-2 break-words">
                <BookOpen className="w-4 h-4 mt-0.5 text-[#E7C768] shrink-0" />
                <span>{readiness}</span>
              </div>
            </div>
          )}

          {recommendation && (
            <div className="bg-transparent backdrop-blur-xl border border-[#d4af37]/55 rounded-2xl p-4 space-y-1.5">
              <SectionHeading title="Итоговая рекомендация" />
              <div className="text-[14px] text-white/95 flex items-start gap-2 break-words">
                <Sparkles className="w-4 h-4 mt-0.5 text-[#E7C768] shrink-0" />
                <span>{recommendation}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}