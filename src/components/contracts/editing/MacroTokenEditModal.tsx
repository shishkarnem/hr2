import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Braces, Check, Search, Trash2, X } from "lucide-react";
import {
  CONTRACT_MACROS,
  CONTRACT_MM_TO_PX,
  CompanyRequisite,
  MACRO_CATEGORY_LABELS,
  getMediaMacroDefaultPx,
  resolveContractMacroMap,
} from "@/lib/contracts/contractMacros";

export interface MacroTokenEditPayload {
  pos: number;
  macro: string;
  widthPx: number | null;
  heightPx: number | null;
}

interface MacroTokenEditModalProps {
  payload: MacroTokenEditPayload | null;
  activeRequisite: CompanyRequisite | null;
  company: { id: string; name?: string; logo_url?: string };
  onClose: () => void;
  onSave: (next: { pos: number; macro: string; widthPx: number | null; heightPx: number | null }) => void;
  onDelete: (pos: number) => void;
}

const MEDIA_KEYS = new Set([
  "company.logo_img",
  "company.seal_img",
  "company.signature_img",
  "candidate.signature_img",
]);

function pxToMm(px: number): number {
  return Math.max(1, Math.round(px / CONTRACT_MM_TO_PX));
}

function mmToPx(mm: number): number {
  return Math.max(16, Math.round(mm * CONTRACT_MM_TO_PX));
}

export default function MacroTokenEditModal({
  payload,
  activeRequisite,
  company,
  onClose,
  onSave,
  onDelete,
}: MacroTokenEditModalProps) {
  const [selectedKey, setSelectedKey] = useState("");
  const [customKey, setCustomKey] = useState("");
  const [search, setSearch] = useState("");
  const [activeCat, setActiveCat] = useState<string>("all");
  const [widthMm, setWidthMm] = useState<number>(40);
  const [heightMm, setHeightMm] = useState<number>(24);

  useEffect(() => {
    if (!payload) return;
    setSelectedKey(payload.macro);
    const inCatalog = CONTRACT_MACROS.some((m) => m.key === payload.macro);
    setCustomKey(inCatalog ? "" : payload.macro);
    setSearch("");
    setActiveCat("all");
    const def = getMediaMacroDefaultPx(payload.macro);
    setWidthMm(pxToMm(payload.widthPx || def.widthPx));
    setHeightMm(pxToMm(payload.heightPx || def.heightPx));
  }, [payload]);

  const liveMap = useMemo(
    () =>
      resolveContractMacroMap({
        requisite: activeRequisite,
        company,
        useSampleFallback: true,
      }),
    [activeRequisite, company]
  );

  const effectiveKey = (customKey.trim() || selectedKey.trim()).replace(/^\{\{|\}\}$/g, "").trim();
  const isMedia = MEDIA_KEYS.has(effectiveKey);
  const currentDef = useMemo(() => CONTRACT_MACROS.find((m) => m.key === effectiveKey), [effectiveKey]);

  const mediaUrl = useMemo(() => {
    if (effectiveKey === "company.logo_img") return activeRequisite?.logo_url || company?.logo_url || "";
    if (effectiveKey === "company.seal_img") return activeRequisite?.seal_url || "";
    if (effectiveKey === "company.signature_img") return activeRequisite?.signature_url || "";
    return "";
  }, [effectiveKey, activeRequisite, company]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CONTRACT_MACROS.filter((m) => {
      if (activeCat !== "all" && m.category !== activeCat) return false;
      if (!q) return true;
      return m.label.toLowerCase().includes(q) || m.key.toLowerCase().includes(q);
    });
  }, [search, activeCat]);

  if (!payload || typeof document === "undefined") return null;

  const previewHtml = liveMap[effectiveKey] || currentDef?.sampleValue || "Значение заполняется при формировании договора";

  return createPortal(
    <div
      className="fixed inset-0 z-[2750] flex items-center justify-center p-2 sm:p-4 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/80 rounded-3xl p-4 sm:p-6 space-y-4 text-white text-[14px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/20 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
              <Braces className="w-5 h-5 text-[#E7C768] shrink-0" />
              <span>Редактирование макроса в документе</span>
            </h3>
            <p className="text-[14px] text-white/80 mt-0.5">
              Замените переменную, проверьте подставляемое значение или настройте размер печати и подписи.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 hover:border-[#E7C768] text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Текущий выбранный макрос и предпросмотр */}
        <div className="rounded-2xl border border-[#E7C768]/60 bg-[#0F263D]/80 p-3.5 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-[14px] text-white/75">Выбранный ключ макроса:</div>
              <div className="font-mono text-[15px] font-bold text-[#F4EE8E]">{`{{${effectiveKey || "не выбран"}}}`}</div>
            </div>
            <div className="text-[14px] text-white/90 font-semibold">
              {currentDef?.label || "Пользовательское поле"}
            </div>
          </div>

          {!isMedia ? (
            <div className="rounded-xl border border-white/15 bg-[#132E47] px-3 py-2 text-[14px] text-white">
              <span className="text-white/70 mr-2">Предпросмотр значения:</span>
              <span className="font-medium text-[#F4EE8E]">{String(previewHtml).replace(/<[^>]+>/g, "")}</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-white/20 bg-white p-3 flex items-center justify-center min-h-[96px]">
                {mediaUrl ? (
                  <img
                    src={mediaUrl}
                    alt={currentDef?.label || effectiveKey}
                    style={{
                      width: `${Math.min(200, mmToPx(widthMm))}px`,
                      height: `${Math.min(110, mmToPx(heightMm))}px`,
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  <span className="text-[14px] text-slate-700 font-medium text-center">
                    Изображение подставится из реквизитов / экрана подписания ({widthMm}×{heightMm} мм)
                  </span>
                )}
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[14px]">
                    <span className="text-white/80 block">Ширина (мм)</span>
                    <input
                      type="number"
                      min={8}
                      max={180}
                      value={widthMm}
                      onChange={(e) => setWidthMm(Math.max(8, Math.min(180, Number(e.target.value) || 10)))}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
                    />
                  </label>
                  <label className="space-y-1 text-[14px]">
                    <span className="text-white/80 block">Высота (мм)</span>
                    <input
                      type="number"
                      min={6}
                      max={180}
                      value={heightMm}
                      onChange={(e) => setHeightMm(Math.max(6, Math.min(180, Number(e.target.value) || 10)))}
                      className="w-full px-3 py-1.5 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setWidthMm(40);
                      setHeightMm(40);
                    }}
                    className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                  >
                    Печать 40×40 мм
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWidthMm(55);
                      setHeightMm(24);
                    }}
                    className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                  >
                    Подпись 55×24 мм
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWidthMm(36);
                      setHeightMm(16);
                    }}
                    className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
                  >
                    Логотип 36×16 мм
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Поиск и выбор замены */}
        <div className="flex flex-col sm:flex-row gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#E7C768] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Найти другой макрос (ИНН, ФИО, паспорт, печать...)"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
            />
          </div>
          <input
            type="text"
            value={customKey}
            onChange={(e) => setCustomKey(e.target.value)}
            placeholder="Или введите свой ключ: candidate.telegram"
            className="sm:w-72 px-3 py-2 rounded-xl bg-[#0F263D] border border-white/25 text-white text-[14px] focus:outline-none focus:border-[#E7C768]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveCat("all")}
            className={`px-3 py-1 rounded-xl border text-[14px] cursor-pointer ${
              activeCat === "all" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white/85"
            }`}
          >
            Все разделы
          </button>
          {(Object.keys(MACRO_CATEGORY_LABELS) as Array<keyof typeof MACRO_CATEGORY_LABELS>).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCat(cat)}
              className={`px-3 py-1 rounded-xl border text-[14px] cursor-pointer ${
                activeCat === cat ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white/85"
              }`}
            >
              {MACRO_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-[180px] overflow-y-auto custom-gold-scrollbar pr-1 grid grid-cols-1 md:grid-cols-2 gap-2">
          {filtered.map((m) => {
            const isSel = effectiveKey === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setCustomKey("");
                  setSelectedKey(m.key);
                  if (MEDIA_KEYS.has(m.key)) {
                    const def = getMediaMacroDefaultPx(m.key);
                    setWidthMm(pxToMm(def.widthPx));
                    setHeightMm(pxToMm(def.heightPx));
                  }
                }}
                className={`text-left rounded-2xl border p-3 transition cursor-pointer ${
                  isSel
                    ? "border-[#E7C768] bg-[#0F263D] ring-1 ring-[#E7C768]"
                    : "border-white/20 bg-[#0F263D]/45 hover:border-[#E7C768]/70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-white text-[14px]">{m.label}</span>
                  <span className="font-mono text-[14px] text-[#F4EE8E] shrink-0">{`{{${m.key}}}`}</span>
                </div>
                <div className="text-[14px] text-white/75 mt-1 truncate">
                  {m.isMedia ? "Графический блок (PNG)" : `Пример: ${m.sampleValue}`}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/20 shrink-0">
          <button
            type="button"
            onClick={() => {
              onDelete(payload.pos);
              onClose();
            }}
            className="px-4 py-2 rounded-xl border border-white/30 hover:border-[#E7C768] text-white text-[14px] font-semibold flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-[#E7C768]" />
            <span>Удалить макрос из текста</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/25 hover:border-white/50 text-white text-[14px] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={!effectiveKey}
              onClick={() => {
                if (!effectiveKey) return;
                onSave({
                  pos: payload.pos,
                  macro: effectiveKey,
                  widthPx: isMedia ? mmToPx(widthMm) : null,
                  heightPx: isMedia ? mmToPx(heightMm) : null,
                });
                onClose();
              }}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#E7C768] to-[#D99E41] text-[#132E47] font-bold text-[14px] flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>Сохранить макрос</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
