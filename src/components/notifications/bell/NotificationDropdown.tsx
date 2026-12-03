import React from "react";
import {
  Sparkles,
  CheckCheck,
  Loader2,
  CreditCard,
  Building2,
  UserCheck,
  Award,
} from "lucide-react";
import { stripMarkdownPreview } from "../../admin/mailings/MarkdownPreview";
import {
  formatTimeAgo,
  isTransactionNotification,
  type NotificationItem,
} from "./types";

interface NotificationDropdownProps {
  items: NotificationItem[];
  loading: boolean;
  unread: number;
  containerRadius: string;
  containerBorder: string;
  containerBlur: number;
  btnRadius: string;
  iconColor: string;
  boldColor: string;
  activeBadgeColor: string;
  headingStyle: React.CSSProperties;
  onMarkAllRead: () => void;
  onItemClick: (item: NotificationItem) => void;
  onClose: () => void;
}

function getKindIcon(n: NotificationItem, iconColor: string) {
  if (n.kind === "certificate_ready" || n.kind === "certificate_issued") {
    return <Award className="w-4 h-4" style={{ color: iconColor }} />;
  }
  if (isTransactionNotification(n)) {
    return <CreditCard className="w-4 h-4" style={{ color: iconColor }} />;
  }
  if (n.meta?.candidate_id || n.kind === "new_candidate" || n.kind.includes("interview")) {
    return <UserCheck className="w-4 h-4" style={{ color: iconColor }} />;
  }
  return <Sparkles className="w-4 h-4" style={{ color: iconColor }} />;
}

export default function NotificationDropdown({
  items,
  loading,
  unread,
  containerRadius,
  containerBorder,
  containerBlur,
  btnRadius,
  iconColor,
  boldColor,
  activeBadgeColor,
  headingStyle,
  onMarkAllRead,
  onItemClick,
  onClose,
}: NotificationDropdownProps) {
  return (
    <div
      className="absolute right-0 mt-3 w-[400px] max-w-[92vw] bg-transparent shadow-2xl z-[100] overflow-hidden text-left animate-in fade-in zoom-in-95 border"
      style={{
        borderColor: containerBorder,
        borderRadius: containerRadius,
        backdropFilter: `blur(${containerBlur}px)`,
        WebkitBackdropFilter: `blur(${containerBlur}px)`,
      }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-white/15 bg-transparent">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-5 h-5 shrink-0" style={{ color: iconColor }} />
          <h3 className="text-base font-bold truncate" style={headingStyle}>
            Уведомления и транзакции
          </h3>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-[14px] text-white/90 hover:text-white inline-flex items-center gap-1.5 font-semibold transition cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
            <span>Прочитать все</span>
          </button>
        )}
      </div>

      {/* List Area */}
      <div className="max-h-[65vh] overflow-y-auto divide-y divide-white/15">
        {loading && items.length === 0 ? (
          <div className="px-5 py-10 text-center text-white/90 inline-flex items-center justify-center gap-2 w-full text-[14px]">
            <Loader2 className="w-5 h-5 animate-spin" style={{ color: iconColor }} />
            <span>Загрузка данных...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-12 text-center text-white/85 text-[14px]">
            <p className="font-semibold text-white mb-1">Нет новых уведомлений</p>
            <p className="text-white/80">
              Здесь отображаются отклики кандидатов, этапы интервью, обучение и операции по балансу.
            </p>
          </div>
        ) : (
          <ul className="list-none m-0 p-0">
            {items.map((n) => {
              const isUnread = !n.read_at;
              const isTx = isTransactionNotification(n);
              const companyOrVacancy = [n.meta?.company_name, n.meta?.vacancy_name]
                .map((s) => (typeof s === "string" ? s.trim() : ""))
                .filter((s) => s && s.toLowerCase() !== "null" && s.toLowerCase() !== "undefined")
                .join(" · ");

              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onItemClick(n)}
                    className={`w-full text-left px-5 py-3.5 transition flex items-start gap-3 cursor-pointer bg-transparent ${
                      isUnread ? "border-l-2 border-l-[#E7C768]" : "opacity-85 hover:opacity-100"
                    }`}
                  >
                    <div
                      className="mt-0.5 shrink-0 flex items-center justify-center w-9 h-9 bg-transparent border border-white/25 overflow-hidden"
                      style={{ borderRadius: btnRadius }}
                    >
                      {n.meta?.avatar_url ? (
                        <img
                          src={n.meta.avatar_url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        getKindIcon(n, iconColor)
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[14px] font-bold break-words leading-snug"
                          style={{ color: isUnread ? boldColor : "#FFFFFF" }}
                        >
                          {stripMarkdownPreview(n.title)}
                        </span>
                        {isUnread && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: activeBadgeColor }}
                          />
                        )}
                      </div>

                      {companyOrVacancy && (
                        <div className="mt-1 flex items-center gap-1.5 text-[14px] text-white/85 truncate">
                          <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: iconColor }} />
                          <span className="truncate">{companyOrVacancy}</span>
                        </div>
                      )}

                      {n.body && (
                        <p className="text-[14px] text-white/90 mt-1 line-clamp-2 leading-snug break-words">
                          {stripMarkdownPreview(n.body)}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[14px] text-white/80">
                        <span>{formatTimeAgo(n.created_at)}</span>
                        {isTx && n.meta?.amount_rr !== undefined && n.meta.amount_rr !== 0 && (
                          <span className="font-mono font-bold" style={{ color: boldColor }}>
                            {n.meta.amount_rr >= 0 ? "+" : ""}
                            {n.meta.amount_rr} RR
                          </span>
                        )}
                        {isTx &&
                          (n.meta?.amount_rr === undefined || n.meta.amount_rr === 0) &&
                          n.meta?.amount_limits !== undefined &&
                          n.meta.amount_limits !== 0 && (
                            <span className="font-mono font-bold" style={{ color: boldColor }}>
                              {n.meta.amount_limits >= 0 ? "+" : ""}
                              {n.meta.amount_limits} шт.
                            </span>
                          )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-3 border-t border-white/15 bg-transparent flex items-center justify-between text-[14px] text-white/85">
        <span>Всего записей: {items.length}</span>
        <button
          type="button"
          onClick={onClose}
          className="text-white hover:opacity-85 font-bold cursor-pointer"
        >
          Свернуть
        </button>
      </div>
    </div>
  );
}
