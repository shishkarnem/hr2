import React, { useMemo } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, ClipboardCheck, X } from "lucide-react";
import {
  CONTRACT_MACROS,
  CompanyRequisite,
  ContractCanvasObject,
  extractUsedMacroKeys,
} from "@/lib/contracts/contractMacros";

interface ContractAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  contentHtml: string;
  headerHtml: string;
  footerHtml: string;
  activeRequisite: CompanyRequisite | null;
  canvasObjects: ContractCanvasObject[];
  wordCount: number;
  charCount: number;
  onOpenRequisitesModal: () => void;
}

export default function ContractAuditModal({
  isOpen,
  onClose,
  contentHtml,
  headerHtml,
  footerHtml,
  activeRequisite,
  canvasObjects,
  wordCount,
  charCount,
  onOpenRequisitesModal,
}: ContractAuditModalProps) {
  const report = useMemo(() => {
    const usedMacros = extractUsedMacroKeys([contentHtml, headerHtml, footerHtml]);
    const knownKeys = new Set(CONTRACT_MACROS.map((m) => m.key));
    const unknownMacros = usedMacros.filter((k) => !knownKeys.has(k));

    const checks: Array<{ ok: boolean; title: string; detail: string }> = [];

    checks.push({
      ok: Boolean(activeRequisite),
      title: "Профиль реквизитов компании",
      detail: activeRequisite
        ? `Привязан профиль «${activeRequisite.title}» (${activeRequisite.legal_form})`
        : "Не выбран профиль реквизитов. Заполните ИНН, ОГРН и банк в модальном окне реквизитов.",
    });

    const missingCompanyFields: string[] = [];
    if (activeRequisite) {
      if (!activeRequisite.inn) missingCompanyFields.push("ИНН");
      if (!activeRequisite.ogrn) missingCompanyFields.push("ОГРН");
      if (!activeRequisite.signer_fio) missingCompanyFields.push("ФИО подписанта");
      if (!activeRequisite.checking_account) missingCompanyFields.push("Расчётный счёт");
    }
    checks.push({
      ok: Boolean(activeRequisite && missingCompanyFields.length === 0),
      title: "Заполненность обязательных реквизитов",
      detail:
        !activeRequisite
          ? "Реквизиты не выбраны."
          : missingCompanyFields.length === 0
          ? "Все ключевые поля юрлица и подписанта заполнены."
          : `Не заполнены: ${missingCompanyFields.join(", ")}`,
    });

    const hasPrintableSealOrSig =
      Boolean(activeRequisite?.seal_url || activeRequisite?.signature_url) ||
      contentHtml.includes("<img") ||
      canvasObjects.some((o) => o.layerType === "print" && o.type === "stamp");

    checks.push({
      ok: hasPrintableSealOrSig,
      title: "Печать и подпись руководителя",
      detail: hasPrintableSealOrSig
        ? "В договоре или профиле присутствуют графические подпись/печать."
        : "Рекомендуется добавить подпись или печать PNG через меню «Печати и подписи».",
    });

    const unclosedBraces = (contentHtml.match(/\{\{[^}]*$/gm) || []).length > 0;
    checks.push({
      ok: unknownMacros.length === 0 && !unclosedBraces,
      title: "Корректность синтаксиса макросов",
      detail:
        unknownMacros.length === 0 && !unclosedBraces
          ? `Проверено макросов: ${usedMacros.length}. Неизвестных ключей не обнаружено.`
          : `Обнаружены пользовательские или незакрытые теги: ${unknownMacros.join(", ") || "незакрытая {{ скобка"}`,
    });

    const candidateFields = usedMacros.filter((k) => k.startsWith("candidate."));
    const estPages = Math.max(1, Math.ceil(charCount / 2200));

    return { checks, usedMacros, candidateFields, estPages };
  }, [contentHtml, headerHtml, footerHtml, activeRequisite, canvasObjects, charCount]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/20">
          <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#E7C768]" />
            <span>Проверка готовности и статистика договора</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-2xl border border-white/20 text-center">
            <div className="text-[14px] text-white/75">Слов</div>
            <div className="text-lg font-bold text-[#F4EE8E]">{wordCount}</div>
          </div>
          <div className="p-3 rounded-2xl border border-white/20 text-center">
            <div className="text-[14px] text-white/75">Символов</div>
            <div className="text-lg font-bold text-[#F4EE8E]">{charCount}</div>
          </div>
          <div className="p-3 rounded-2xl border border-white/20 text-center">
            <div className="text-[14px] text-white/75">Страниц А4 (≈)</div>
            <div className="text-lg font-bold text-[#F4EE8E]">{report.estPages}</div>
          </div>
          <div className="p-3 rounded-2xl border border-white/20 text-center">
            <div className="text-[14px] text-white/75">Полей кандидата</div>
            <div className="text-lg font-bold text-[#F4EE8E]">{report.candidateFields.length}</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-gold-scrollbar space-y-2.5 pr-1">
          {report.checks.map((chk, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-2xl border space-y-1 ${
                chk.ok ? "border-white/25" : "border-[#E7C768]"
              }`}
            >
              <div className="flex items-center gap-2 text-[14px] font-bold">
                {chk.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-[#E7C768] shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#F4EE8E] shrink-0" />
                )}
                <span className={chk.ok ? "text-white" : "text-[#F4EE8E]"}>{chk.title}</span>
              </div>
              <div className="text-[14px] text-white/85 pl-6">{chk.detail}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-white/15">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRequisitesModal();
            }}
            className="px-4 py-2 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold cursor-pointer"
          >
            Открыть реквизиты
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold cursor-pointer"
          >
            Готово
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
