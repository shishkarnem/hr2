/**
 * Employer "Общая оценка" — Apple Liquid Glass summary aggregating the three
 * interview stages (resume, checklist, situations) plus AI overall evaluation
 * (employer_overall_feedback). Presentation-only: no AI calls, no mutations.
 *
 * Strictly follows Liquid Glass styling: transparent/blurred surfaces only,
 * white and gold-gradient text/borders, no red or green colors, no uppercase
 * transform, minimum 14px text size.
 */
import React, { useMemo, useState } from "react";
import { FileText, ClipboardCheck, MessageSquare, Sparkles, AlertTriangle, ShieldAlert, TrendingUp, X } from "lucide-react";

type AnyObj = Record<string, any>;

function parseObj(v: unknown): AnyObj {
  if (!v) return {};
  if (typeof v === "object" && !Array.isArray(v)) return v as AnyObj;
  if (typeof v === "string") {
    try {
      const p = JSON.parse(v);
      return p && typeof p === "object" && !Array.isArray(p) ? (p as AnyObj) : {};
    } catch {
      return {};
    }
  }
  return {};
}

function asArr(v: unknown): any[] { return Array.isArray(v) ? v : []; }
function asStr(v: unknown): string { return typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim(); }

function textFromItem(
  v: unknown,
  keys: string[] = ["finding", "text", "title", "name", "criterion", "explanation", "detail", "description"]
): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v === "object") {
    const o = v as Record<string, any>;
    const title = asStr(o.title);
    const evidence = asStr(o.evidence);
    if (title && evidence && evidence !== title) return `${title} — ${evidence}`;
    const finding = asStr(o.finding);
    const impact = asStr(o.impact);
    if (finding && impact && impact !== finding) return `${finding} — ${impact}`;
    for (const k of keys) {
      const s = asStr(o[k]);
      if (s) return s;
    }
  }
  return "";
}

function itemsAsText(v: unknown): string[] {
  return asArr(v).map((x) => textFromItem(x)).filter(Boolean);
}

function mapSourceLabel(src: unknown, fallback: string): string {
  const s = asStr(src).toLowerCase();
  if (s === "resume" || s === "резюме") return "Резюме";
  if (s === "checklist" || s === "анкета" || s === "чек-лист") return "Анкета";
  if (s === "situations" || s === "ситуации") return "Ситуации";
  if (s === "overall" || s === "итог") return "ИИ-итог";
  return fallback;
}

function pct(n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(Number(n))) return null;
  return Math.max(0, Math.min(100, Math.round(Number(n))));
}

function ringStroke(p: number | null): string {
  if (p == null) return "rgba(255,255,255,0.35)";
  return p >= 70 ? "#E7C768" : "rgba(255,255,255,0.82)";
}

function verdictFor(p: number | null): { text: string; isGold: boolean } {
  if (p == null) return { text: "нет данных", isGold: false };
  if (p >= 80) return { text: "сильный кандидат", isGold: true };
  if (p >= 60) return { text: "подходит частично", isGold: true };
  return { text: "не рекомендован", isGold: false };
}

const goldHeadingStyle: React.CSSProperties = {
  backgroundImage: "linear-gradient(90deg, #F9E7A8 0%, #E7C768 55%, #D4AF37 100%)",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
};

function ScoreRing({ score }: { score: number | null }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const p = score ?? 0;
  const dash = (p / 100) * c;
  const color = ringStroke(score);
  return (
    <div className="relative w-[68px] h-[68px] shrink-0">
      <svg viewBox="0 0 68 68" className="w-full h-full -rotate-90">
        <circle cx="34" cy="34" r={r} stroke="rgba(255,255,255,0.22)" strokeWidth="6" fill="none" />
        <circle
          cx="34" cy="34" r={r}
          stroke={color} strokeWidth="6" fill="none"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c - dash}`}
          style={{ transition: "stroke-dasharray .6s ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="text-[15px] font-bold tracking-tight text-white">
          {score != null ? score : "—"}
        </span>
      </div>
    </div>
  );
}

function StageCard({ icon, title, score, headline }: {
  icon: React.ReactNode; title: string; score: number | null; headline: string;
}) {
  const v = verdictFor(score);
  const [open, setOpen] = useState(false);
  const hasText = Boolean(headline);
  return (
    <>
      <div
        className={`bg-transparent rounded-2xl p-4 min-w-0 border border-white/30 ${hasText ? "cursor-pointer hover:border-[#E7C768] transition" : ""}`}
        style={{
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        }}
        onClick={hasText ? () => setOpen(true) : undefined}
        role={hasText ? "button" : undefined}
        tabIndex={hasText ? 0 : undefined}
        onKeyDown={hasText ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } } : undefined}
      >
        <div className="float-left mr-3 mb-1">
          <ScoreRing score={score} />
        </div>
        <div className="flex items-center gap-1.5 text-[14px] font-bold text-white" style={goldHeadingStyle}>
          <span className="text-[#E7C768]">{icon}</span>{title}
        </div>
        <div
          className={`text-[14px] font-semibold mt-0.5 ${v.isGold ? "" : "text-white/85"}`}
          style={v.isGold ? goldHeadingStyle : undefined}
        >
          {v.text}
        </div>
        {headline && (
          <div
            className="text-[14px] text-white/90 mt-1.5 leading-snug break-words overflow-hidden"
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 6,
              WebkitBoxOrient: "vertical",
            }}
          >
            {headline}
          </div>
        )}
        <div className="clear-both" />
        {hasText && (
          <div className="mt-2 text-[14px] font-semibold" style={goldHeadingStyle}>
            Читать полностью →
          </div>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[10000] grid place-items-center p-4 bg-transparent"
          style={{ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }}
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl p-6 border text-white bg-transparent"
            style={{
              borderColor: "rgba(231,199,104,0.65)",
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-3 right-3 grid place-items-center w-9 h-9 rounded-full bg-transparent hover:border-[#E7C768] border border-white/30 transition cursor-pointer"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4 text-white" />
            </button>
            <div className="flex items-center gap-3 mb-4 pr-10">
              <ScoreRing score={score} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[15px] font-bold" style={goldHeadingStyle}>
                  <span className="text-[#E7C768]">{icon}</span>{title}
                </div>
                <div className="text-[14px] font-semibold mt-0.5 text-white/90">{v.text}</div>
              </div>
            </div>
            <div className="text-[14px] text-white leading-relaxed whitespace-pre-wrap break-words">
              {headline}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

type TagItem = { text: string; source: string };

function Panel({
  icon, title, goldAccent, items, empty, testId,
}: {
  icon: React.ReactNode;
  title: string;
  goldAccent?: boolean;
  items: TagItem[];
  empty: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="bg-transparent rounded-2xl p-4 border"
      style={{
        borderColor: goldAccent ? "rgba(231,199,104,0.65)" : "rgba(255,255,255,0.32)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
      }}
    >
      <div className="flex items-center gap-2 text-[15px] font-bold mb-3">
        <span
          className="grid place-items-center w-7 h-7 rounded-full bg-transparent border"
          style={{ borderColor: goldAccent ? "rgba(231,199,104,0.65)" : "rgba(255,255,255,0.35)" }}
        >
          {icon}
        </span>
        <span style={goldAccent ? goldHeadingStyle : undefined} className={goldAccent ? "" : "text-white"}>
          {title}
        </span>
        <span className="ml-auto text-white/80 text-[14px] font-semibold">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <div className="text-[14px] text-white/80">{empty}</div>
      ) : (
        <ul className="space-y-2.5">
          {items.map((it, i) => (
            <li key={i} className="flex gap-2.5 text-[14px] text-white leading-snug">
              <span
                className="mt-[8px] w-1.5 h-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: goldAccent ? "#E7C768" : "#FFFFFF" }}
              />
              <div className="min-w-0">
                <div className="break-words">{it.text}</div>
                <div className="text-[14px] text-white/70 font-medium mt-0.5">{it.source}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function dedupe(list: TagItem[], limit = 6): TagItem[] {
  const seen = new Set<string>();
  const out: TagItem[] = [];
  for (const it of list) {
    const key = it.text.toLowerCase().replace(/[«»"'.,;: ]+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(it);
    if (out.length >= limit) break;
  }
  return out;
}

export default function EmployerOverallSummary({
  resumeScore, resumeFeedback,
  checklistScore, checklistFeedback,
  situationsScore, situationsFeedback,
  overallScore,
  employerOverallFeedback,
}: {
  resumeScore: number | null | undefined;
  resumeFeedback: AnyObj | string | null | undefined;
  checklistScore: number | null | undefined;
  checklistFeedback: AnyObj | string | null | undefined;
  situationsScore: number | null | undefined;
  situationsFeedback: AnyObj | string | null | undefined;
  overallScore: number | null | undefined;
  employerOverallFeedback?: AnyObj | string | null | undefined;
}) {
  const view = useMemo(() => {
    const rf = parseObj(resumeFeedback);
    const cf = parseObj(checklistFeedback);
    const sf = parseObj(situationsFeedback);
    const eo = parseObj(employerOverallFeedback);

    const strengths: TagItem[] = [];
    const weak: TagItem[] = [];
    const greenFlags: TagItem[] = [];
    const redFlags: TagItem[] = [];

    const pushRisks = (arr: unknown, defaultSrc: string) => {
      asArr(arr).forEach((r: any) => {
        const title = textFromItem(r, ["title", "finding", "text", "evidence", "name"]);
        if (!title) return;
        const src = mapSourceLabel(r?.source, defaultSrc);
        const sev = asStr(r?.severity).toLowerCase();
        if (sev.includes("высок") || sev.includes("critical") || sev.includes("high")) {
          redFlags.push({ text: title, source: src });
        } else {
          weak.push({ text: title, source: src });
        }
      });
    };

    const pushFlags = (arr: unknown, target: TagItem[], defaultSrc: string) => {
      asArr(arr).forEach((item: any) => {
        const text = textFromItem(item, ["title", "finding", "text", "evidence", "name"]);
        if (!text) return;
        target.push({ text, source: mapSourceLabel(item?.source, defaultSrc) });
      });
    };

    // ---- Overall AI evaluation (generated when interview situations complete) ----
    itemsAsText(eo.strengths).forEach((t) => strengths.push({ text: t, source: "ИИ-итог" }));
    itemsAsText(eo.gaps).forEach((t) => weak.push({ text: t, source: "ИИ-итог" }));
    pushFlags(eo.green_flags, greenFlags, "ИИ-итог");
    pushFlags(eo.red_flags, redFlags, "ИИ-итог");
    pushRisks(eo.risks, "ИИ-итог");

    // ---- Resume ----
    itemsAsText(rf.strengths).forEach((t) => strengths.push({ text: t, source: "Резюме" }));
    itemsAsText(rf.gaps).forEach((t) => weak.push({ text: t, source: "Резюме" }));
    pushRisks(rf.risks, "Резюме");
    pushFlags(rf.red_flags, redFlags, "Резюме");
    pushFlags(rf.green_flags, greenFlags, "Резюме");
    asArr(rf.matches).forEach((m: any) => {
      const degree = asStr(m?.degree).toLowerCase();
      if (!degree.includes("полност")) return;
      const t = asStr(m?.criterion) || asStr(m?.evidence);
      if (t) greenFlags.push({ text: t, source: "Резюме" });
    });

    // ---- Checklist ----
    itemsAsText(cf.strengths).forEach((t) => strengths.push({ text: t, source: "Анкета" }));
    itemsAsText(cf.gaps).forEach((t) => weak.push({ text: t, source: "Анкета" }));
    pushRisks(cf.risks, "Анкета");
    pushFlags(cf.red_flags, redFlags, "Анкета");
    pushFlags(cf.green_flags, greenFlags, "Анкета");

    // ---- Situations ----
    itemsAsText(sf.strengths).forEach((t) => strengths.push({ text: t, source: "Ситуации" }));
    itemsAsText(sf.competencies_demonstrated).forEach((t) => strengths.push({ text: t, source: "Ситуации" }));
    itemsAsText(sf.areas_to_improve).forEach((t) => weak.push({ text: t, source: "Ситуации" }));
    itemsAsText(sf.competencies_weak).forEach((t) => weak.push({ text: t, source: "Ситуации" }));
    pushRisks(sf.risks, "Ситуации");
    pushFlags(sf.red_flags, redFlags, "Ситуации");
    pushFlags(sf.green_flags, greenFlags, "Ситуации");

    // Situations items scored >=85/100 (only concise insights, never raw quiz questions)
    asArr(sf.items).forEach((it: any) => {
      const sc = Number(it?.score);
      if (Number.isFinite(sc) && sc >= 85) {
        const t = asStr(it?.title || it?.feedback);
        if (t && !t.endsWith("?")) greenFlags.push({ text: t, source: "Ситуации" });
      }
    });

    return {
      strengths: dedupe(strengths, 6),
      weak: dedupe(weak, 6),
      greenFlags: dedupe(greenFlags, 6),
      redFlags: dedupe(redFlags, 6),
      resumeHead: asStr(rf.summary),
      checklistHead: asStr(cf.summary),
      situationsHead: asStr(sf.summary) || asStr(sf.advice),
    };
  }, [resumeFeedback, checklistFeedback, situationsFeedback, employerOverallFeedback]);

  const rs = pct(resumeScore);
  const cs = pct(checklistScore);
  const ss = pct(situationsScore);
  const os = pct(overallScore);
  const overallV = verdictFor(os);

  const hasAny =
    rs != null || cs != null || ss != null ||
    view.strengths.length + view.weak.length + view.greenFlags.length + view.redFlags.length > 0;

  if (!hasAny) {
    return (
      <div
        data-testid="overall-summary-empty"
        className="bg-transparent rounded-2xl p-6 text-center border border-white/30 text-white"
        style={{
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        }}
      >
        <Sparkles className="w-6 h-6 mx-auto mb-2 text-[#E7C768]" />
        <div className="text-[15px] font-bold" style={goldHeadingStyle}>Данных для общей оценки пока нет</div>
        <div className="text-[14px] text-white/85 mt-1">
          Как только кандидат завершит этапы интервью, здесь появится сводный ИИ-разбор.
        </div>
      </div>
    );
  }

  return (
    <div data-testid="overall-summary" className="space-y-4">
      <div
        className="bg-transparent rounded-2xl p-5 border flex items-center gap-4"
        style={{
          borderColor: "rgba(231,199,104,0.65)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
        }}
      >
        <div
          className="grid place-items-center w-14 h-14 rounded-2xl border bg-transparent shrink-0"
          style={{ borderColor: "rgba(231,199,104,0.65)" }}
        >
          <TrendingUp className="w-7 h-7 text-[#E7C768]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-bold" style={goldHeadingStyle}>
            Средний балл по интервью
          </div>
          <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
            <span className="text-3xl font-bold text-white">{os != null ? os : "—"}</span>
            <span className="text-white/80 text-[14px]">/ 100</span>
            <span
              className="ml-1 text-[15px] font-bold text-white"
              style={overallV.isGold ? goldHeadingStyle : undefined}
            >
              · {overallV.text}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <StageCard icon={<FileText className="w-4 h-4" />} title="Резюме" score={rs} headline={view.resumeHead} />
        <StageCard icon={<ClipboardCheck className="w-4 h-4" />} title="Анкета" score={cs} headline={view.checklistHead} />
        <StageCard icon={<MessageSquare className="w-4 h-4" />} title="Ситуации" score={ss} headline={view.situationsHead} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Panel
          testId="overall-strengths"
          icon={<Sparkles className="w-4 h-4 text-[#E7C768]" />}
          title="Сильные стороны"
          goldAccent
          items={view.strengths}
          empty="ИИ не выделил явных сильных сторон."
        />
        <Panel
          testId="overall-weak"
          icon={<AlertTriangle className="w-4 h-4 text-white" />}
          title="Слабые стороны"
          items={view.weak}
          empty="Слабых сторон по этапам не выявлено."
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Panel
          testId="overall-green-flags"
          icon={<Sparkles className="w-4 h-4 text-[#E7C768]" />}
          title="Green flags"
          goldAccent
          items={view.greenFlags}
          empty="Явных положительных сигналов пока нет."
        />
        <Panel
          testId="overall-red-flags"
          icon={<ShieldAlert className="w-4 h-4 text-white" />}
          title="Red flags"
          items={view.redFlags}
          empty="Красных флагов не обнаружено."
        />
      </div>
    </div>
  );
}