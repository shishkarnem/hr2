import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Braces,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  PenTool,
  Plus,
  Search,
  Stamp,
  X,
} from "lucide-react";
import {
  CONTRACT_MACROS,
  CompanyRequisite,
  MACRO_CATEGORY_LABELS,
  buildPreambleBlockHtml,
  buildSidesRequisitesTableHtml,
  buildSignaturesBlockHtml,
  resolveContractMacroMap,
} from "@/lib/contracts/contractMacros";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

interface MacrosModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRequisite: CompanyRequisite | null;
  company: { id: string; name?: string; logo_url?: string };
  onInsertMacro: (macroKey: string, opts?: { widthMm?: number; heightMm?: number }) => void;
  onInsertHtmlBlock: (html: string, label: string) => void;
}

const SIGNATURE_SEAL_MACROS = [
  {
    key: "company.signature_img",
    title: "Подпись руководителя",
    desc: "PNG подписи из реквизитов (55×24 мм)",
    widthMm: 55,
    heightMm: 24,
  },
  {
    key: "company.seal_img",
    title: "Печать компании",
    desc: "Круглая печать из профиля (40×40 мм)",
    widthMm: 40,
    heightMm: 40,
  },
  {
    key: "candidate.signature_img",
    title: "Подпись кандидата",
    desc: "С экрана подписания кандидата (55×24 мм)",
    widthMm: 55,
    heightMm: 24,
  },
  {
    key: "company.logo_img",
    title: "Логотип компании",
    desc: "Логотип из профиля компании (36×16 мм)",
    widthMm: 36,
    heightMm: 16,
  },
];

export default function MacrosModal({
  isOpen,
  onClose,
  activeRequisite,
  company,
  onInsertMacro,
  onInsertHtmlBlock,
}: MacrosModalProps) {
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState<string>("all");
  const [customMacroKey, setCustomMacroKey] = useState("");
  const [showBlocks, setShowBlocks] = useState(false);

  const liveMap = useMemo(
    () =>
      resolveContractMacroMap({
        requisite: activeRequisite,
        company,
        useSampleFallback: true,
      }),
    [activeRequisite, company]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CONTRACT_MACROS.filter((m) => {
      if (activeCat !== "all" && m.category !== activeCat) return false;
      if (!q) return true;
      return m.label.toLowerCase().includes(q) || m.key.toLowerCase().includes(q);
    });
  }, [search, activeCat]);

  const grouped = useMemo(() => {
    const map: Record<string, typeof CONTRACT_MACROS> = {};
    for (const m of filtered) {
      if (!map[m.category]) map[m.category] = [];
      map[m.category].push(m);
    }
    return map;
  }, [filtered]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2500] flex items-center justify-center p-2 sm:p-4 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[94vh] max-h-[94vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-4 sm:p-6 space-y-3 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Заголовок */}
        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/20 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <Braces className="w-5 h-5 text-[#E7C768] shrink-0" />
              <span>Макросы автоподстановки, реквизиты и готовые блоки</span>
              <ContractHelpTrigger topicKey="macros.listSection" variant="section" />
            </h3>
            <p className="text-[14px] text-white/85">
              Нажмите на нужный реквизит или переменную — система автоматически подставит данные и просклоняет ФИО.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Компактная сворачиваемая секция готовых юридических блоков и подписей */}
        <div className="p-3 rounded-2xl bg-[#0F273D]/55 border border-[#E7C768]/45 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#E7C768]" />
              <span>Готовые юридические блоки и макросы подписей / печатей</span>
              <ContractHelpTrigger topicKey="macros.blocksSection" />
            </div>
            <button
              type="button"
              onClick={() => setShowBlocks((v) => !v)}
              className="px-3 py-1 rounded-xl border border-[#E7C768]/50 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1 cursor-pointer"
            >
              <span>{showBlocks ? "Свернуть блоки" : "Развернуть готовые блоки и подписи"}</span>
              {showBlocks ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showBlocks && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onInsertHtmlBlock(buildPreambleBlockHtml(), "Преамбула договора");
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#132E47]/70 border border-white/25 hover:border-[#E7C768] text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#E7C768]" />
                  <span>Преамбула сторон</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onInsertHtmlBlock(buildSidesRequisitesTableHtml(true), "Таблица реквизитов (без рамок)");
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#132E47]/70 border border-white/25 hover:border-[#E7C768] text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#E7C768]" />
                  <span>Реквизиты сторон (без рамок)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onInsertHtmlBlock(buildSidesRequisitesTableHtml(false), "Таблица реквизитов (с рамкой)");
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#132E47]/70 border border-white/25 hover:border-[#E7C768] text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#E7C768]" />
                  <span>Реквизиты сторон (таблица)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onInsertHtmlBlock(buildSignaturesBlockHtml(), "Блок подписей и печатей");
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#132E47]/70 border border-[#E7C768]/70 hover:border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Stamp className="w-4 h-4" />
                  <span>Блок подписей и печатей сторон</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {SIGNATURE_SEAL_MACROS.map((sm) => (
                  <button
                    key={sm.key}
                    type="button"
                    onClick={() => {
                      onInsertMacro(sm.key, { widthMm: sm.widthMm, heightMm: sm.heightMm });
                      onClose();
                    }}
                    className="text-left p-2 rounded-xl bg-[#132E47]/75 border border-[#E7C768]/45 hover:border-[#E7C768] transition cursor-pointer space-y-0.5"
                  >
                    <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-1.5">
                      {sm.key.includes("seal") ? (
                        <Stamp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <PenTool className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{sm.title}</span>
                    </div>
                    <div className="text-[14px] text-white/80 leading-snug">{sm.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Поиск и фильтр разделов */}
        <div className="space-y-2 shrink-0">
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#0E2439]/75 border border-white/30 focus-within:border-[#E7C768]">
            <Search className="w-4 h-4 text-[#E7C768] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти макрос по названию или ключу (например: ФИО, ИНН, паспорт, подпись)..."
              className="w-full bg-transparent border-0 text-white text-[14px] outline-none placeholder:text-white/65"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCat("all")}
              className={`px-3 py-1 rounded-xl border text-[14px] font-semibold cursor-pointer transition ${
                activeCat === "all"
                  ? "bg-white/15 border-[#E7C768] text-[#F4EE8E]"
                  : "bg-[#0F273D]/55 border-white/25 text-white hover:border-white/50"
              }`}
            >
              Все разделы
            </button>
            {Object.entries(MACRO_CATEGORY_LABELS).map(([catKey, catLabel]) => (
              <button
                key={catKey}
                type="button"
                onClick={() => setActiveCat(catKey)}
                className={`px-3 py-1 rounded-xl border text-[14px] font-semibold cursor-pointer transition ${
                  activeCat === catKey
                    ? "bg-white/15 border-[#E7C768] text-[#F4EE8E]"
                    : "bg-[#0F273D]/55 border-white/25 text-white hover:border-white/50"
                }`}
              >
                {catLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Высокий удобный контейнер списка макросов и реквизитов компании */}
        <div className="flex-1 min-h-[340px] overflow-y-auto custom-gold-scrollbar space-y-4 pr-1 p-2 rounded-2xl bg-[#0E2439]/35 border border-white/15">
          {Object.entries(grouped).map(([cat, items]) => (
            <div key={cat} className="space-y-2">
              <div className="text-[15px] font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 sticky top-0 bg-[#132E47]/95 py-1 px-1 rounded-lg z-10">
                <span>{MACRO_CATEGORY_LABELS[cat as keyof typeof MACRO_CATEGORY_LABELS]}</span>
                <span className="text-[14px] font-normal text-white/70">({items.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {items.map((m) => {
                  const previewVal = m.isMedia
                    ? "Графический PNG (настраиваемый размер мм × мм)"
                    : liveMap[m.key] || m.sampleValue || "—";
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => {
                        onInsertMacro(m.key);
                        onClose();
                      }}
                      className="text-left p-3 rounded-2xl bg-[#0F273D]/70 border border-white/20 hover:border-[#E7C768] hover:bg-white/10 transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-bold text-white">{m.label}</span>
                        <span className="text-[14px] font-mono text-[#E7C768] shrink-0">{`{{${m.key}}}`}</span>
                      </div>
                      <div className="text-[14px] text-white/80 truncate">
                        Пример: <span className="text-white">{previewVal.replace(/<[^>]+>/g, "")}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Свой произвольный макрос */}
        <div className="pt-2 border-t border-white/20 flex flex-wrap items-center gap-2 shrink-0">
          <ContractHelpTrigger topicKey="macros.custom" />
          <input
            type="text"
            value={customMacroKey}
            onChange={(e) => setCustomMacroKey(e.target.value.replace(/[^a-zA-Z0-9_.]/g, ""))}
            placeholder="Свой ключ поля, например: candidate.telegram"
            className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/60"
          />
          <button
            type="button"
            disabled={!customMacroKey.trim()}
            onClick={() => {
              if (!customMacroKey.trim()) return;
              onInsertMacro(customMacroKey.trim());
              setCustomMacroKey("");
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold disabled:opacity-50 cursor-pointer"
          >
            Вставить свой макрос
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
