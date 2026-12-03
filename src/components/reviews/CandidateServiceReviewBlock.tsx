import React, { useMemo, useState } from "react";
import { CheckCircle2, MessageSquare } from "lucide-react";
import { ReviewModal } from "@/components/ReviewsSection";

interface CandidateServiceReviewBlockProps {
  candidateName?: string | null;
  candidateId?: string | null;
  activeTheme?: any;
  context: "interview" | "certificate";
}

function hexToRgbaSafe(hex: string, opacityPercent: number = 100): string {
  if (!hex) return `rgba(255, 255, 255, ${opacityPercent / 100})`;
  if (hex.startsWith("rgba")) return hex;
  if (hex.startsWith("rgb")) {
    return hex.replace("rgb", "rgba").replace(")", `, ${opacityPercent / 100})`);
  }
  let c = hex.replace("#", "");
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  const num = parseInt(c, 16);
  if (isNaN(num)) return hex;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacityPercent / 100))})`;
}

export function splitCandidateNameForReview(rawName?: string | null): {
  firstName: string;
  lastName: string;
} {
  const clean = String(rawName || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!clean) return { firstName: "", lastName: "" };
  const parts = clean.split(" ");
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  if (parts.length >= 3) {
    // Обычно ФИО: Фамилия Имя Отчество
    return { firstName: parts[1], lastName: parts[0] };
  }
  return { firstName: parts[0], lastName: parts[1] };
}

export default function CandidateServiceReviewBlock({
  candidateName,
  candidateId,
  activeTheme,
  context,
}: CandidateServiceReviewBlockProps) {
  const storageKey = `rr_candidate_service_review_${candidateId || "anon"}`;
  const [modalOpen, setModalOpen] = useState(false);
  const [submitted, setSubmitted] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(storageKey));
    } catch {
      return false;
    }
  });

  const { firstName, lastName } = useMemo(
    () => splitCandidateNameForReview(candidateName),
    [candidateName]
  );

  const cardStyle: React.CSSProperties = useMemo(() => {
    const blur = activeTheme?.glassBlurPx ?? 24;
    const borderRgba = activeTheme?.containerBorderColor
      ? hexToRgbaSafe(activeTheme.containerBorderColor, activeTheme.containerBorderOpacity ?? 25)
      : "rgba(255, 255, 255, 0.2)";
    const radius =
      activeTheme?.containerBorderRadius != null ? `${activeTheme.containerBorderRadius}px` : "16px";
    return {
      backgroundColor: "transparent",
      backdropFilter: `blur(${blur}px)`,
      WebkitBackdropFilter: `blur(${blur}px)`,
      borderColor: borderRgba,
      borderWidth: `${activeTheme?.containerBorderWidth ?? 1}px`,
      borderRadius: radius,
      fontFamily: activeTheme?.fontFamily || undefined,
    };
  }, [activeTheme]);

  const headingStyle: React.CSSProperties = useMemo(() => {
    const font = activeTheme?.fontFamily || undefined;
    if (activeTheme?.headingsColorMode === "gradient-silver") {
      return {
        fontFamily: font,
        backgroundImage: "linear-gradient(to right, #FFFFFF, #E2E8F0, #94A3B8)",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextFillColor: "transparent",
        color: "transparent",
      };
    }
    if (activeTheme?.headingsColorMode === "solid" && activeTheme?.headingsSolidColor) {
      return {
        fontFamily: font,
        color: activeTheme.headingsSolidColor,
        WebkitTextFillColor: activeTheme.headingsSolidColor,
      };
    }
    return {
      fontFamily: font,
      backgroundImage: "linear-gradient(to right, #F5E296, #D4AF37, #AA771C)",
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      WebkitTextFillColor: "transparent",
      color: "transparent",
    };
  }, [activeTheme]);

  const btnStyle: React.CSSProperties = useMemo(() => {
    const radius =
      activeTheme?.btnBorderRadius === 999
        ? "9999px"
        : activeTheme?.btnBorderRadius != null
        ? `${activeTheme.btnBorderRadius}px`
        : "12px";
    const bg = activeTheme?.btnActiveBgColor || "#E7C768";
    const opacity = activeTheme?.btnActiveOpacity != null ? activeTheme.btnActiveOpacity : 100;
    const borderRgba = activeTheme?.btnBorderColor
      ? hexToRgbaSafe(activeTheme.btnBorderColor, activeTheme.btnBorderOpacity ?? 25)
      : "rgba(255, 255, 255, 0.25)";
    return {
      backgroundColor: hexToRgbaSafe(bg, opacity),
      color: activeTheme?.btnActiveTextColor || "#17344F",
      borderColor: borderRgba,
      borderRadius: radius,
      borderWidth: `${activeTheme?.btnBorderWidth ?? 1}px`,
      fontFamily: activeTheme?.fontFamily || undefined,
    };
  }, [activeTheme]);

  const iconColor = activeTheme?.iconColor || "#E7C768";

  const title =
    context === "certificate"
      ? "Поделитесь впечатлением о Роботе Рекрутере"
      : "Оцените работу Робота Рекрутера";

  const subtitle =
    context === "certificate"
      ? "Вы успешно прошли оценку, обучение и получили сертификат. Оставьте отзыв о работе платформы — он попадёт в ленту отзывов сервиса."
      : "Интервью успешно пройдено! Расскажите, как прошла ИИ-оценка через стандартную систему отзывов платформы.";

  return (
    <>
      <div
        className="section-card liquid-glass-card bg-transparent backdrop-blur-2xl border p-5 sm:p-6 text-center space-y-3 shadow-xl"
        style={cardStyle}
      >
        <div className="flex flex-col items-center gap-1.5">
          <MessageSquare className="w-6 h-6" style={{ color: iconColor }} />
          <h4 className="text-base sm:text-lg font-bold" style={headingStyle}>
            {title}
          </h4>
          <p className="text-sm text-white/85 max-w-xl mx-auto leading-relaxed">
            {subtitle}
          </p>
        </div>

        {submitted && (
          <div className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#F4EE8E]">
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
            <span>Ваш отзыв отправлен — благодарим за обратную связь!</span>
          </div>
        )}

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="landing-btn-active w-full sm:w-auto px-6 py-3 font-bold text-sm inline-flex items-center justify-center gap-2 border shadow-lg transition hover:brightness-110 cursor-pointer"
            style={btnStyle}
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>
              {submitted
                ? "Оставить ещё один отзыв о Роботе Рекрутере"
                : "Оставить отзыв о Роботе Рекрутере"}
            </span>
          </button>
        </div>
      </div>

      {modalOpen && (
        <ReviewModal
          initialFirstName={firstName}
          initialLastName={lastName}
          userId={candidateId ? String(candidateId) : undefined}
          activeTheme={activeTheme}
          showSuccessStep={true}
          onSubmitted={() => {
            setSubmitted(true);
            try {
              localStorage.setItem(storageKey, String(Date.now()));
            } catch {}
          }}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
}
