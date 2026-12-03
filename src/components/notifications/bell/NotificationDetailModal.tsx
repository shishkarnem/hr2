import React from "react";
import { createPortal } from "react-dom";
import { X, Receipt, UserSquare2, ArrowRight } from "lucide-react";
import { MailingMarkdownView } from "../../admin/mailings/MarkdownPreview";
import NotificationRichBlocks from "./NotificationRichBlocks";
import {
  formatFullDate,
  extractCandidateId,
  isCandidateProgressionNotification,
  hasRichMetaBlocks,
  resolveBellCrmHref,
  type NotificationItem,
} from "./types";

interface NotificationDetailModalProps {
  detail: NotificationItem;
  isCandidateCabinet: boolean;
  employerId: string;
  containerRadius: string;
  containerBorder: string;
  containerBlur: number;
  btnRadius: string;
  iconColor: string;
  boldColor: string;
  headingStyle: React.CSSProperties;
  activeBtnStyle: React.CSSProperties;
  inactiveBtnStyle: React.CSSProperties;
  onClose: () => void;
  onNavigate: (url: string) => void;
}

export default function NotificationDetailModal({
  detail,
  isCandidateCabinet,
  employerId,
  containerRadius,
  containerBorder,
  containerBlur,
  btnRadius,
  iconColor,
  boldColor,
  headingStyle,
  activeBtnStyle,
  inactiveBtnStyle,
  onClose,
  onNavigate,
}: NotificationDetailModalProps) {
  const handleUrlNavigation = (rawUrl: string) => {
    const href = rawUrl.trim();
    if (!href) return;
    onClose();
    if (/^https?:\/\//i.test(href)) {
      try {
        const parsed = new URL(href);
        if (parsed.origin === window.location.origin) {
          onNavigate(`${parsed.pathname}${parsed.search}${parsed.hash}`);
          return;
        }
      } catch {}
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
      return;
    }
    onNavigate(href);
  };

  const hasTransactionCard =
    detail.meta &&
    (detail.meta.amount_rr !== undefined ||
      detail.meta.amount_limits !== undefined ||
      detail.meta.transaction_id) &&
    !(Array.isArray(detail.meta.finance_rows) && detail.meta.finance_rows.length > 0);

  const showRichBlocks = hasRichMetaBlocks(detail.meta);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-transparent flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-transparent shadow-2xl p-5 sm:p-7 w-full max-w-2xl text-white flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 text-left border"
        style={{
          borderColor: containerBorder,
          borderRadius: containerRadius,
          backdropFilter: `blur(${containerBlur}px)`,
          WebkitBackdropFilter: `blur(${containerBlur}px)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 mb-4 flex-shrink-0 border-b border-white/15 pb-3.5">
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-bold break-words" style={headingStyle}>
              {detail.title}
            </h3>
            <p className="text-[14px] text-white/80 mt-1">
              Дата события: {formatFullDate(detail.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/85 hover:text-white border border-white/25 transition cursor-pointer shrink-0 bg-transparent"
            style={{ borderRadius: btnRadius }}
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-4 overflow-y-auto flex-1 pr-1 text-[14px]">
          {detail.meta?.image_url && (
            <div
              className="overflow-hidden border border-white/25"
              style={{ borderRadius: containerRadius }}
            >
              <img
                src={detail.meta.image_url}
                alt=""
                className="w-full max-h-64 object-cover"
              />
            </div>
          )}

          {showRichBlocks && detail.meta && (
            <NotificationRichBlocks
              meta={detail.meta}
              containerRadius={containerRadius}
              btnRadius={btnRadius}
              containerBorder={containerBorder}
              iconColor={iconColor}
              boldColor={boldColor}
              headingStyle={headingStyle}
              onNavigateUrl={handleUrlNavigation}
            />
          )}

          {hasTransactionCard && detail.meta && (
            <div
              className="bg-transparent backdrop-blur-xl border border-white/25 p-4 space-y-2.5"
              style={{ borderRadius: containerRadius }}
            >
              <div className="flex items-center gap-2 text-[14px] font-bold" style={{ color: boldColor }}>
                <Receipt className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
                <span>Сведения о транзакции</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 font-mono text-[14px]">
                {detail.meta.amount_rr !== undefined && detail.meta.amount_rr !== null && (
                  <div className="bg-transparent border border-white/15 p-2.5" style={{ borderRadius: btnRadius }}>
                    <span className="text-white/80 block text-[14px]">Изменение баланса</span>
                    <span className="text-base font-bold" style={{ color: boldColor }}>
                      {detail.meta.amount_rr >= 0 ? "+" : ""}
                      {detail.meta.amount_rr} RR
                    </span>
                  </div>
                )}

                {detail.meta.amount_limits !== undefined &&
                  detail.meta.amount_limits !== null &&
                  detail.meta.amount_limits !== 0 && (
                    <div className="bg-transparent border border-white/15 p-2.5" style={{ borderRadius: btnRadius }}>
                      <span className="text-white/80 block text-[14px]">
                        {detail.meta.limit_label || "Изменение лимитов"}
                      </span>
                      <span className="text-base font-bold text-white">
                        {detail.meta.amount_limits >= 0 ? "+" : ""}
                        {detail.meta.amount_limits} шт.
                      </span>
                    </div>
                  )}

                {detail.meta.type && (
                  <div className="bg-transparent border border-white/15 p-2.5" style={{ borderRadius: btnRadius }}>
                    <span className="text-white/80 block text-[14px]">Тип операции</span>
                    <span className="text-[14px] font-medium text-white break-words">
                      {detail.meta.type}
                    </span>
                  </div>
                )}

                {detail.meta.transaction_id && (
                  <div className="bg-transparent border border-white/15 p-2.5" style={{ borderRadius: btnRadius }}>
                    <span className="text-white/80 block text-[14px]">Номер транзакции</span>
                    <span className="text-[14px] font-mono text-white/90 break-all block">
                      {detail.meta.transaction_id}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Markdown or plain body summary */}
          {(detail.meta?.markdown_body || detail.body) && (
            <div
              className="bg-transparent backdrop-blur-xl border border-white/25 p-4 text-[14px] text-white leading-relaxed"
              style={{ borderRadius: containerRadius }}
            >
              <MailingMarkdownView
                content={String(detail.meta?.markdown_body || detail.body)}
                linkColor={boldColor}
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap gap-2.5 justify-end mt-5 pt-3.5 border-t border-white/15 flex-shrink-0 text-[14px]">
          {(() => {
            if (!isCandidateCabinet) {
              const candidateId = extractCandidateId(detail);
              const isCandidateNotif = isCandidateProgressionNotification(detail);

              const crmHref = resolveBellCrmHref(detail, employerId);

              if (crmHref && (candidateId || isCandidateNotif)) {
                return (
                  <a
                    href={crmHref}
                    onClick={(e) => {
                      e.preventDefault();
                      const id = candidateId;
                      onClose();
                      if (id) {
                        window.dispatchEvent(
                          new CustomEvent("open-candidate-card", { detail: { id } })
                        );
                      }
                      handleUrlNavigation(crmHref);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 font-bold text-[14px] transition cursor-pointer shadow-md border no-underline"
                    style={activeBtnStyle}
                  >
                    <UserSquare2 className="w-4 h-4 shrink-0" />
                    <span>Перейти к кандидату</span>
                  </a>
                );
              }
            }

            if (detail.link && (detail.kind === "admin_mailing" || detail.meta?.button_text)) {
              return (
                <button
                  type="button"
                  onClick={() => handleUrlNavigation(detail.link!)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 font-bold text-[14px] transition cursor-pointer shadow-md border"
                  style={activeBtnStyle}
                >
                  <ArrowRight className="w-4 h-4 shrink-0" />
                  <span>{detail.meta?.button_text || "Перейти"}</span>
                </button>
              );
            }

            if (detail.link) {
              return (
                <button
                  type="button"
                  onClick={() => handleUrlNavigation(detail.link!)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 font-bold text-[14px] transition cursor-pointer shadow-md border"
                  style={activeBtnStyle}
                >
                  <ArrowRight className="w-4 h-4 shrink-0" />
                  <span>Открыть страницу</span>
                </button>
              );
            }

            return null;
          })()}

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 font-semibold text-[14px] transition cursor-pointer border"
            style={inactiveBtnStyle}
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
