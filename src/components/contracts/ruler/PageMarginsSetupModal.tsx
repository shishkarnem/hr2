import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { Check, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import {
  ContractPageSettings,
  DEFAULT_CONTRACT_PAGE_SETTINGS,
} from "@/lib/contracts/contractMacros";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

interface PageMarginsSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  editor: Editor | null;
  pageSettings: ContractPageSettings;
  onApplyPageSettings: (next: ContractPageSettings) => void;
}

const MARGIN_PRESETS = [
  { label: "ГОСТ стандарт (В 20 • П 15 • Л 25 • Н 20)", top: 20, right: 15, bottom: 20, left: 25, hdr: 8, ftr: 8 },
  { label: "Узкие поля (все 10 мм)", top: 10, right: 10, bottom: 10, left: 10, hdr: 5, ftr: 5 },
  { label: "Широкие для сшива (Л 30 мм)", top: 22, right: 20, bottom: 22, left: 30, hdr: 10, ftr: 10 },
];

export default function PageMarginsSetupModal({
  isOpen,
  onClose,
  editor,
  pageSettings,
  onApplyPageSettings,
}: PageMarginsSetupModalProps) {
  const [draft, setDraft] = useState<ContractPageSettings>(pageSettings);

  // Параметры выделенного абзаца (в см и pt)
  const [pLeftCm, setPLeftCm] = useState<number>(0);
  const [pRightCm, setPRightCm] = useState<number>(0);
  const [pFirstCm, setPFirstCm] = useState<number>(0);
  const [pBeforePt, setPBeforePt] = useState<number>(0);
  const [pAfterPt, setPAfterPt] = useState<number>(6);
  const [applyParagraphToo, setApplyParagraphToo] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraft({ ...DEFAULT_CONTRACT_PAGE_SETTINGS, ...pageSettings });
    if (editor) {
      const attrs = editor.isActive("heading")
        ? editor.getAttributes("heading")
        : editor.getAttributes("paragraph") || {};
      setPLeftCm(Number(attrs.indentLeftCm || 0));
      setPRightCm(Number(attrs.indentRightCm || 0));
      const ti = String(attrs.textIndent || "0");
      setPFirstCm(ti.endsWith("cm") ? parseFloat(ti) || 0 : 0);
      setPBeforePt(parseFloat(String(attrs.marginTop || "0")) || 0);
      setPAfterPt(parseFloat(String(attrs.marginBottom || "6")) || 6);
    }
    setApplyParagraphToo(false);
  }, [isOpen, pageSettings, editor]);

  if (!isOpen || typeof document === "undefined") return null;

  const numInputCls =
    "w-full px-3 py-2 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]";

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyPageSettings({
      ...draft,
      orientation: "portrait",
    });

    if (applyParagraphToo && editor) {
      editor
        .chain()
        .focus()
        .setIndentLeftCm(pLeftCm)
        .setIndentRightCm(pRightCm)
        .setTextIndent(pFirstCm === 0 ? "0" : `${pFirstCm}cm`)
        .setParagraphSpacing(`${pBeforePt}pt`, `${pAfterPt}pt`)
        .run();
    }
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto custom-gold-scrollbar bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-5 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/20">
          <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#E7C768]" />
            <span>Поля страницы A4, колонтитулы и отступы текста</span>
            <ContractHelpTrigger topicKey="margins.pageSection" variant="section" />
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Быстрые пресеты полей */}
        <div className="flex flex-wrap gap-2">
          {MARGIN_PRESETS.map((pr) => (
            <button
              key={pr.label}
              type="button"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  marginTopMm: pr.top,
                  marginRightMm: pr.right,
                  marginBottomMm: pr.bottom,
                  marginLeftMm: pr.left,
                  headerTopMm: pr.hdr,
                  footerBottomMm: pr.ftr,
                }))
              }
              className="px-3 py-1.5 rounded-xl bg-[#0F273D]/60 border border-white/25 hover:border-[#E7C768] text-[14px] text-white cursor-pointer"
            >
              {pr.label}
            </button>
          ))}
        </div>

        {/* Сетка полей листа A4 (мм) */}
        <div className="p-4 rounded-2xl bg-[#0F273D]/55 border border-white/20 space-y-3">
          <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-2">
            <span>Поля листа A4 (в миллиметрах — размер листа A4 210×297 мм постоянный)</span>
            <ContractHelpTrigger topicKey="margins.pageSection" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1.5">
                <span>Верхнее (мм)</span>
                <ContractHelpTrigger topicKey="margins.pageSection" />
              </label>
              <input
                type="number"
                min={5}
                max={70}
                value={draft.marginTopMm}
                onChange={(e) => setDraft((p) => ({ ...p, marginTopMm: Number(e.target.value) || 10 }))}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1.5">
                <span>Нижнее (мм)</span>
                <ContractHelpTrigger topicKey="margins.pageSection" />
              </label>
              <input
                type="number"
                min={5}
                max={70}
                value={draft.marginBottomMm}
                onChange={(e) => setDraft((p) => ({ ...p, marginBottomMm: Number(e.target.value) || 10 }))}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1.5">
                <span>Левое (мм)</span>
                <ContractHelpTrigger topicKey="margins.pageSection" />
              </label>
              <input
                type="number"
                min={5}
                max={70}
                value={draft.marginLeftMm}
                onChange={(e) => setDraft((p) => ({ ...p, marginLeftMm: Number(e.target.value) || 10 }))}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1.5">
                <span>Правое (мм)</span>
                <ContractHelpTrigger topicKey="margins.pageSection" />
              </label>
              <input
                type="number"
                min={5}
                max={70}
                value={draft.marginRightMm}
                onChange={(e) => setDraft((p) => ({ ...p, marginRightMm: Number(e.target.value) || 10 }))}
                className={numInputCls}
              />
            </div>
          </div>
        </div>

        {/* Колонтитулы и их отступы от края */}
        <div className="p-4 rounded-2xl bg-[#0F273D]/55 border border-white/20 space-y-3">
          <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-2">
            <span>Отступы и режим колонтитулов</span>
            <ContractHelpTrigger topicKey="margins.headerFooterSection" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1.5">
                <span>Верхний колонтитул от края листа (мм)</span>
                <ContractHelpTrigger topicKey="margins.headerFooterSection" />
              </label>
              <input
                type="number"
                min={2}
                max={40}
                value={draft.headerTopMm ?? 8}
                onChange={(e) => setDraft((p) => ({ ...p, headerTopMm: Number(e.target.value) || 8 }))}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1.5">
                <span>Нижний колонтитул от края листа (мм)</span>
                <ContractHelpTrigger topicKey="margins.headerFooterSection" />
              </label>
              <input
                type="number"
                min={2}
                max={40}
                value={draft.footerBottomMm ?? 8}
                onChange={(e) => setDraft((p) => ({ ...p, footerBottomMm: Number(e.target.value) || 8 }))}
                className={numInputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[14px]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showHeader}
                onChange={(e) => setDraft((p) => ({ ...p, showHeader: e.target.checked }))}
                className="w-4 h-4 accent-[#E7C768]"
              />
              <span>Показывать верхний колонтитул</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showFooter}
                onChange={(e) => setDraft((p) => ({ ...p, showFooter: e.target.checked }))}
                className="w-4 h-4 accent-[#E7C768]"
              />
              <span>Показывать нижний колонтитул</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showPageNumbers}
                onChange={(e) => setDraft((p) => ({ ...p, showPageNumbers: e.target.checked }))}
                className="w-4 h-4 accent-[#E7C768]"
              />
              <span>Нумерация страниц (Стр. 1 из N)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.firstPageDifferentHeader)}
                onChange={(e) => setDraft((p) => ({ ...p, firstPageDifferentHeader: e.target.checked }))}
                className="w-4 h-4 accent-[#E7C768]"
              />
              <span>Скрыть верхний колонтитул на 1-й странице</span>
            </label>
          </div>
        </div>

        {/* Отступы и интервалы выделенного абзаца */}
        <div className="p-4 rounded-2xl bg-[#0F273D]/55 border border-white/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-2">
              <span>Отступы текущего / выделенного абзаца</span>
              <ContractHelpTrigger topicKey="margins.paragraphSection" />
            </div>
            <label className="flex items-center gap-2 text-[14px] cursor-pointer">
              <input
                type="checkbox"
                checked={applyParagraphToo}
                onChange={(e) => setApplyParagraphToo(e.target.checked)}
                className="w-4 h-4 accent-[#E7C768]"
              />
              <span>Применить к выделенному абзацу</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1">
                <span>Слева (см)</span>
                <ContractHelpTrigger topicKey="margins.paragraphSection" />
              </label>
              <input
                type="number"
                step="0.25"
                min={0}
                max={8}
                value={pLeftCm}
                onChange={(e) => {
                  setPLeftCm(Number(e.target.value) || 0);
                  setApplyParagraphToo(true);
                }}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1">
                <span>Справа (см)</span>
                <ContractHelpTrigger topicKey="margins.paragraphSection" />
              </label>
              <input
                type="number"
                step="0.25"
                min={0}
                max={8}
                value={pRightCm}
                onChange={(e) => {
                  setPRightCm(Number(e.target.value) || 0);
                  setApplyParagraphToo(true);
                }}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1">
                <span>1-я стр. (см)</span>
                <ContractHelpTrigger topicKey="margins.paragraphSection" />
              </label>
              <input
                type="number"
                step="0.25"
                min={-2.5}
                max={5}
                value={pFirstCm}
                onChange={(e) => {
                  setPFirstCm(Number(e.target.value) || 0);
                  setApplyParagraphToo(true);
                }}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1">
                <span>До (pt)</span>
                <ContractHelpTrigger topicKey="margins.paragraphSection" />
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={pBeforePt}
                onChange={(e) => {
                  setPBeforePt(Number(e.target.value) || 0);
                  setApplyParagraphToo(true);
                }}
                className={numInputCls}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[14px] flex items-center gap-1">
                <span>После (pt)</span>
                <ContractHelpTrigger topicKey="margins.paragraphSection" />
              </label>
              <input
                type="number"
                min={0}
                max={40}
                value={pAfterPt}
                onChange={(e) => {
                  setPAfterPt(Number(e.target.value) || 0);
                  setApplyParagraphToo(true);
                }}
                className={numInputCls}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_CONTRACT_PAGE_SETTINGS })}
            className="px-3.5 py-2 rounded-xl border border-white/25 text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#E7C768]" />
            <span>Сбросить по умолчанию</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/25 text-[14px] font-semibold cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Применить</span>
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
}
