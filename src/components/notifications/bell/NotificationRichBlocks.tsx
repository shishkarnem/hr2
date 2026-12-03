import React, { useState } from "react";
import {
  Building2,
  Briefcase,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Volume2,
  Award,
  Sparkles,
  User,
} from "lucide-react";
import { MailingMarkdownView } from "../../admin/mailings/MarkdownPreview";
import type { RichNotificationMeta, RichSection } from "./types";

interface RichBlocksProps {
  meta: RichNotificationMeta;
  containerRadius: string;
  btnRadius: string;
  containerBorder: string;
  iconColor: string;
  boldColor: string;
  headingStyle: React.CSSProperties;
  onNavigateUrl: (url: string) => void;
}

function safeText(raw?: unknown): string {
  if (raw === null || raw === undefined) return "";
  const s = String(raw).trim();
  const low = s.toLowerCase();
  if (!s || low === "null" || low === "undefined" || low === "[object object]") return "";
  return s;
}

function safeHref(raw?: string | null): string | null {
  const trimmed = safeText(raw);
  if (!trimmed) return null;
  if (/^(https?:\/\/|\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return null;
}

function AccordionSection({
  section,
  containerRadius,
  containerBorder,
  boldColor,
  iconColor,
}: {
  section: RichSection;
  containerRadius: string;
  containerBorder: string;
  boldColor: string;
  iconColor: string;
}) {
  const [expanded, setExpanded] = useState(Boolean(section.expanded));
  const items = Array.isArray(section.items) ? section.items.filter(Boolean) : [];

  return (
    <div
      className="bg-transparent backdrop-blur-xl border overflow-hidden transition-all"
      style={{ borderColor: containerBorder, borderRadius: containerRadius }}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-[14px] font-semibold text-white cursor-pointer transition hover:border-white/40"
      >
        <span className="break-words min-w-0 flex-1" style={{ color: boldColor }}>
          {section.title}
        </span>
        {expanded ? (
          <ChevronUp className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
        ) : (
          <ChevronDown className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-3.5 pt-1 border-t border-white/15 space-y-2 text-[14px] text-white/95 leading-relaxed">
          {safeText(section.summary) && (
            <MailingMarkdownView content={safeText(section.summary)} linkColor={boldColor} compact />
          )}
          {items.length > 0 && (
            <ul className="list-disc pl-5 space-y-1.5">
              {items.map((item, idx) => (
                <li key={idx} className="break-words">
                  <MailingMarkdownView content={String(item)} linkColor={boldColor} compact />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function NotificationRichBlocks({
  meta,
  containerRadius,
  btnRadius,
  containerBorder,
  iconColor,
  boldColor,
  headingStyle,
  onNavigateUrl,
}: RichBlocksProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {}
  };

  const companyHref = safeHref(meta.company_url);
  const vacancyHref = safeHref(meta.vacancy_url);
  const resumeHref = safeHref(meta.resume_url);
  const audioHref = safeHref(meta.audio_url);
  const collageUrls = Array.isArray(meta.collage_urls)
    ? meta.collage_urls.filter((u) => Boolean(safeHref(u)))
    : [];
  const avatarHref = safeHref(meta.avatar_url);

  const companyName = safeText(meta.company_name);
  const vacancyName = safeText(meta.vacancy_name);
  const candidateName = safeText(meta.candidate_name);
  const candidateId = safeText(meta.candidate_id);
  const verdictText = safeText(meta.verdict);
  const recommendationText = safeText(meta.recommendation);

  const contactEntries: { key: string; label: string; value: string }[] = [];
  const phoneVal = safeText(meta.contacts?.phone);
  const emailVal = safeText(meta.contacts?.email);
  const tgVal = safeText(meta.contacts?.telegram);
  if (phoneVal) {
    contactEntries.push({ key: "phone", label: "Телефон", value: phoneVal });
  }
  if (emailVal) {
    contactEntries.push({ key: "email", label: "Почта", value: emailVal });
  }
  if (tgVal) {
    contactEntries.push({ key: "telegram", label: "Телеграм", value: tgVal });
  }

  return (
    <div className="space-y-3.5 text-[14px]">
      {/* Company & Vacancy inline clickable buttons */}
      {(companyName || vacancyName || companyHref || vacancyHref) && (
        <div
          className="bg-transparent backdrop-blur-xl border p-3.5 space-y-2.5"
          style={{ borderColor: containerBorder, borderRadius: containerRadius }}
        >
          <div className="flex flex-wrap gap-2">
            {(companyName || companyHref) && (
              <button
                type="button"
                disabled={!companyHref}
                onClick={() => companyHref && onNavigateUrl(companyHref)}
                className="inline-flex items-center gap-2 px-3.5 py-2 border text-[14px] font-semibold text-white bg-transparent backdrop-blur-md transition cursor-pointer disabled:cursor-default hover:border-[#E7C768]"
                style={{ borderColor: containerBorder, borderRadius: btnRadius }}
              >
                <Building2 className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
                <span className="break-words text-left">
                  {companyName || "Страница компании"}
                </span>
                {companyHref && <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />}
              </button>
            )}

            {(vacancyName || vacancyHref) && (
              <button
                type="button"
                disabled={!vacancyHref}
                onClick={() => vacancyHref && onNavigateUrl(vacancyHref)}
                className="inline-flex items-center gap-2 px-3.5 py-2 border text-[14px] font-semibold text-white bg-transparent backdrop-blur-md transition cursor-pointer disabled:cursor-default hover:border-[#E7C768]"
                style={{ borderColor: containerBorder, borderRadius: btnRadius }}
              >
                <Briefcase className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
                <span className="break-words text-left">
                  {vacancyName || "Лендинг вакансии"}
                </span>
                {vacancyHref && <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-80" />}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Candidate header, collage/avatar, and copyable contacts */}
      {(candidateName || avatarHref || collageUrls.length > 0 || contactEntries.length > 0) && (
        <div
          className="bg-transparent backdrop-blur-xl border p-4 space-y-3"
          style={{ borderColor: containerBorder, borderRadius: containerRadius }}
        >
          {(candidateName || avatarHref || collageUrls.length > 0) && (
            <div className="flex flex-wrap items-center gap-3.5">
              {collageUrls.length > 1 ? (
                <div className="flex items-center gap-2 shrink-0">
                  {collageUrls.slice(0, 2).map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt=""
                      className="w-14 h-14 object-cover border border-white/25"
                      style={{ borderRadius: btnRadius }}
                    />
                  ))}
                </div>
              ) : avatarHref ? (
                <img
                  src={avatarHref}
                  alt={candidateName || ""}
                  className="w-14 h-14 object-cover border border-white/25 shrink-0"
                  style={{ borderRadius: btnRadius }}
                />
              ) : (
                <div
                  className="w-12 h-12 border border-white/25 flex items-center justify-center shrink-0"
                  style={{ borderRadius: btnRadius }}
                >
                  <User className="w-6 h-6" style={{ color: iconColor }} />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                {candidateName && (
                  <div className="text-base font-bold break-words" style={headingStyle}>
                    {candidateName}
                  </div>
                )}
                {candidateId && (
                  <div className="text-[14px] text-white/85 font-mono">
                    Номер кандидата: #{candidateId}
                  </div>
                )}
              </div>
            </div>
          )}

          {contactEntries.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {contactEntries.map((c) => {
                const isCopied = copiedKey === c.key;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => handleCopy(c.key, c.value)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 border text-[14px] text-white bg-transparent transition cursor-pointer hover:border-[#E7C768]"
                    style={{ borderColor: containerBorder, borderRadius: btnRadius }}
                    title="Нажмите, чтобы скопировать"
                  >
                    <span className="text-white/75">{c.label}:</span>
                    <span className="font-mono font-semibold break-all" style={{ color: boldColor }}>
                      {c.value}
                    </span>
                    {isCopied ? (
                      <Check className="w-4 h-4 shrink-0" style={{ color: boldColor }} />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Verdict & Recommendation highlight */}
      {(verdictText || recommendationText) && (
        <div
          className="bg-transparent backdrop-blur-xl border p-4 space-y-2.5"
          style={{ borderColor: "#E7C768", borderRadius: containerRadius }}
        >
          {verdictText && (
            <div className="flex items-start gap-2.5">
              <Award className="w-5 h-5 shrink-0 mt-0.5" style={{ color: boldColor }} />
              <MailingMarkdownView content={verdictText} linkColor={boldColor} compact />
            </div>
          )}
          {recommendationText && (
            <div className="flex items-start gap-2.5 text-[14px] text-white/95 leading-relaxed">
              <Sparkles className="w-4 h-4 shrink-0 mt-1" style={{ color: iconColor }} />
              <MailingMarkdownView content={recommendationText} linkColor={boldColor} compact />
            </div>
          )}
        </div>
      )}

      {/* Scores Table (Stages / Training Progress) */}
      {Array.isArray(meta.scores_table) && meta.scores_table.length > 0 && (
        <div
          className="bg-transparent backdrop-blur-xl border overflow-hidden"
          style={{ borderColor: containerBorder, borderRadius: containerRadius }}
        >
          <div className="px-4 py-2.5 border-b border-white/15 font-bold text-[14px]" style={headingStyle}>
            Сводка по этапам и баллам
          </div>
          <div className="divide-y divide-white/10">
            {meta.scores_table.map((row, idx) => (
              <div
                key={idx}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[14px]"
              >
                <span className="text-white font-medium break-words min-w-0 flex-1">
                  {row.label}
                </span>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <span className="font-mono font-bold" style={{ color: boldColor }}>
                    {row.score}
                  </span>
                  <span className="text-white/90">{row.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Finance / Limits Table */}
      {Array.isArray(meta.finance_rows) && meta.finance_rows.length > 0 && (
        <div
          className="bg-transparent backdrop-blur-xl border overflow-hidden"
          style={{ borderColor: containerBorder, borderRadius: containerRadius }}
        >
          <div className="px-4 py-2.5 border-b border-white/15 font-bold text-[14px]" style={headingStyle}>
            Движение баланса и лимитов
          </div>
          <div className="divide-y divide-white/10">
            {meta.finance_rows.map((row, idx) => (
              <div
                key={idx}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[14px]"
              >
                <span className="text-white font-medium break-words min-w-0 flex-1">
                  {row.label}
                </span>
                <div className="flex flex-wrap items-center gap-2.5 font-mono text-[14px] shrink-0">
                  <span className="text-white/80">
                    {row.from} → {row.to}
                  </span>
                  <span
                    className="px-2 py-0.5 border border-white/25 font-bold"
                    style={{ borderRadius: btnRadius, color: boldColor }}
                  >
                    {row.delta}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Detail Sections */}
      {Array.isArray(meta.sections) && meta.sections.length > 0 && (
        <div className="space-y-2.5">
          {meta.sections.map((sec, idx) => (
            <AccordionSection
              key={idx}
              section={sec}
              containerRadius={containerRadius}
              containerBorder={containerBorder}
              boldColor={boldColor}
              iconColor={iconColor}
            />
          ))}
        </div>
      )}

      {/* Audio & Resume Media Attachments */}
      {(audioHref || resumeHref) && (
        <div
          className="bg-transparent backdrop-blur-xl border p-4 space-y-3"
          style={{ borderColor: containerBorder, borderRadius: containerRadius }}
        >
          {audioHref && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[14px] font-semibold" style={{ color: boldColor }}>
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>Голосовая запись кандидата</span>
              </div>
              <audio controls preload="none" src={audioHref} className="w-full h-10" />
            </div>
          )}

          {resumeHref && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
                <span className="text-[14px] text-white break-all">
                  {meta.resume_name || (meta.resume_is_external ? "Внешнее резюме" : "Файл резюме")}
                </span>
              </div>
              <a
                href={resumeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 border text-[14px] font-semibold text-white bg-transparent hover:border-[#E7C768] transition"
                style={{ borderColor: containerBorder, borderRadius: btnRadius, color: boldColor }}
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Открыть резюме</span>
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
