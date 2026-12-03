import React, { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { SlidersHorizontal } from "lucide-react";
import { ContractPageSettings } from "@/lib/contracts/contractMacros";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

interface ContractHorizontalRulerProps {
  editor: Editor | null;
  scale: number;
  pageSettings: ContractPageSettings;
  onChangePageSettings: (updater: (prev: ContractPageSettings) => ContractPageSettings) => void;
  onOpenPageSetup: () => void;
}

export function ContractHorizontalRuler({
  editor,
  scale,
  pageSettings,
  onChangePageSettings,
  onOpenPageSetup,
}: ContractHorizontalRulerProps) {
  const [dragLabel, setDragLabel] = useState<string | null>(null);
  const [, setTick] = useState(0);

  // Живая синхронизация положения бегунков отступов абзаца с редактором
  useEffect(() => {
    if (!editor) return;
    const bump = () => setTick((t) => (t + 1) % 100000);
    editor.on("transaction", bump);
    editor.on("selectionUpdate", bump);
    return () => {
      editor.off("transaction", bump);
      editor.off("selectionUpdate", bump);
    };
  }, [editor]);

  const widthPx = Math.round(794 * scale);

  const pAttrs = editor?.isActive("heading")
    ? editor.getAttributes("heading")
    : editor?.isActive("blockquote")
    ? editor.getAttributes("blockquote")
    : editor?.getAttributes("paragraph") || {};

  const indentLeftCm = Number(pAttrs?.indentLeftCm || 0);
  const indentRightCm = Number(pAttrs?.indentRightCm || 0);
  const rawTextIndent = String(pAttrs?.textIndent || "0");
  const firstLineCm = rawTextIndent.endsWith("cm")
    ? parseFloat(rawTextIndent) || 0
    : rawTextIndent.endsWith("px")
    ? Math.round((parseFloat(rawTextIndent) / 37.795) * 10) / 10
    : 0;

  const leftMarginPct = (pageSettings.marginLeftMm / A4_WIDTH_MM) * 100;
  const rightMarginPct = (pageSettings.marginRightMm / A4_WIDTH_MM) * 100;
  const leftIndentMm = pageSettings.marginLeftMm + indentLeftCm * 10;
  const firstLineMm = leftIndentMm + firstLineCm * 10;
  const rightIndentMm = A4_WIDTH_MM - pageSettings.marginRightMm - indentRightCm * 10;

  const startDrag = (
    kind: "marginLeft" | "marginRight" | "indentLeft" | "firstLine" | "indentRight",
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rulerEl = (e.currentTarget as HTMLElement).parentElement;
    if (!rulerEl) return;

    const baseLeftIndentMm = leftIndentMm;

    const updateFromClientX = (clientX: number) => {
      const rect = rulerEl.getBoundingClientRect();
      const mmRaw = ((clientX - rect.left) / Math.max(1, rect.width)) * A4_WIDTH_MM;

      if (kind === "marginLeft") {
        const maxLeft = Math.max(10, A4_WIDTH_MM - pageSettings.marginRightMm - 50);
        const next = Math.max(5, Math.min(maxLeft, Math.round(mmRaw)));
        setDragLabel(`Левое поле листа: ${next} мм`);
        onChangePageSettings((p) => ({ ...p, marginLeftMm: next }));
      } else if (kind === "marginRight") {
        const maxRight = Math.max(10, A4_WIDTH_MM - pageSettings.marginLeftMm - 50);
        const next = Math.max(5, Math.min(maxRight, Math.round(A4_WIDTH_MM - mmRaw)));
        setDragLabel(`Правое поле листа: ${next} мм`);
        onChangePageSettings((p) => ({ ...p, marginRightMm: next }));
      } else if (kind === "indentLeft" && editor) {
        const cm = Math.max(0, Math.min(8, Math.round(((mmRaw - pageSettings.marginLeftMm) / 10) * 4) / 4));
        setDragLabel(`Отступ абзаца слева: ${cm} см`);
        editor.chain().setIndentLeftCm(cm).run();
      } else if (kind === "firstLine" && editor) {
        const relCm = Math.max(-2.5, Math.min(5, Math.round(((mmRaw - baseLeftIndentMm) / 10) * 4) / 4));
        setDragLabel(`Красная строка: ${relCm} см`);
        editor.chain().setTextIndent(relCm === 0 ? "0" : `${relCm}cm`).run();
      } else if (kind === "indentRight" && editor) {
        const rightEdgeMm = A4_WIDTH_MM - pageSettings.marginRightMm;
        const cm = Math.max(0, Math.min(8, Math.round(((rightEdgeMm - mmRaw) / 10) * 4) / 4));
        setDragLabel(`Отступ абзаца справа: ${cm} см`);
        editor.chain().setIndentRightCm(cm).run();
      }
    };

    const onMove = (ev: MouseEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      setDragLabel(null);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div className="contract-no-print flex flex-col items-center gap-1 mb-1.5 select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]" style={{ width: `${widthPx}px` }}>
        <div className="flex flex-wrap items-center gap-2 text-white/95">
          <span>
            Поля: Л {pageSettings.marginLeftMm} мм • П {pageSettings.marginRightMm} мм • В {pageSettings.marginTopMm} мм • Н {pageSettings.marginBottomMm} мм
          </span>
          <ContractHelpTrigger topicKey="ruler.horizontal" />
          {dragLabel && (
            <span className="px-2.5 py-0.5 rounded-lg bg-[#E7C768] text-[#17344F] font-bold shadow">
              {dragLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onOpenPageSetup}
          className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Настроить поля</span>
        </button>
      </div>

      {/* Горизонтальная линейка 0..21 см: неактивные поля прозрачные, рабочая ширина белая */}
      <div
        onDoubleClick={onOpenPageSetup}
        style={{ width: `${widthPx}px`, height: "28px" }}
        className="relative rounded-md border border-[#E7C768]/60 overflow-visible bg-transparent shadow-sm"
      >
        {/* Активная рабочая ширина листа между полями */}
        <div
          style={{
            left: `${leftMarginPct}%`,
            right: `${rightMarginPct}%`,
          }}
          className="absolute top-0 bottom-0 bg-white/95 pointer-events-none"
        />

        {/* Деления в сантиметрах */}
        {Array.from({ length: 22 }).map((_, cm) => {
          const leftPct = (cm * 10 * 100) / A4_WIDTH_MM;
          const insideWhite = cm * 10 >= pageSettings.marginLeftMm && cm * 10 <= A4_WIDTH_MM - pageSettings.marginRightMm;
          return (
            <div
              key={cm}
              style={{ left: `${leftPct}%` }}
              className="absolute top-0 bottom-0 pointer-events-none"
            >
              <div className={`w-px h-2 ${insideWhite ? "bg-slate-600" : "bg-white/75"}`} />
              {cm > 0 && cm < 21 && (
                <span
                  className={`absolute top-1.5 -translate-x-1/2 text-[10px] font-semibold ${
                    insideWhite ? "text-slate-700" : "text-white/90"
                  }`}
                >
                  {cm}
                </span>
              )}
            </div>
          );
        })}

        {/* Видимая ручка левого поля страницы */}
        <div
          onMouseDown={(e) => startDrag("marginLeft", e)}
          style={{ left: `${leftMarginPct}%` }}
          title={`Левое поле листа (${pageSettings.marginLeftMm} мм) — перетащите для ширины текста`}
          className="absolute top-0 bottom-0 w-2 -translate-x-1/2 cursor-ew-resize z-10 bg-[#E7C768]/65 hover:bg-[#F4EE8E] border-x border-[#17344F]/50"
        />

        {/* Видимая ручка правого поля страницы */}
        <div
          onMouseDown={(e) => startDrag("marginRight", e)}
          style={{ left: `${100 - rightMarginPct}%` }}
          title={`Правое поле листа (${pageSettings.marginRightMm} мм) — перетащите для ширины текста`}
          className="absolute top-0 bottom-0 w-2 -translate-x-1/2 cursor-ew-resize z-10 bg-[#E7C768]/65 hover:bg-[#F4EE8E] border-x border-[#17344F]/50"
        />

        {/* Бегунок первой строки (красная строка / выступ) */}
        <button
          type="button"
          onMouseDown={(e) => startDrag("firstLine", e)}
          style={{ left: `${(Math.max(4, Math.min(206, firstLineMm)) / A4_WIDTH_MM) * 100}%` }}
          title={`Отступ первой строки / красная строка (${firstLineCm} см)`}
          className="absolute top-0.5 -translate-x-1/2 w-3.5 h-2.5 bg-[#1C4367] border border-[#E7C768] rounded-t-sm cursor-ew-resize z-20 shadow"
        />

        {/* Бегунок левого отступа выделенных абзацев */}
        <button
          type="button"
          onMouseDown={(e) => startDrag("indentLeft", e)}
          style={{ left: `${(Math.max(4, Math.min(206, leftIndentMm)) / A4_WIDTH_MM) * 100}%` }}
          title={`Левый отступ абзаца (${indentLeftCm} см)`}
          className="absolute bottom-0.5 -translate-x-1/2 w-3.5 h-2.5 bg-[#D99E41] border border-[#17344F] rounded-b-sm cursor-ew-resize z-20 shadow"
        />

        {/* Бегунок правого отступа выделенных абзацев */}
        <button
          type="button"
          onMouseDown={(e) => startDrag("indentRight", e)}
          style={{ left: `${(Math.max(4, Math.min(206, rightIndentMm)) / A4_WIDTH_MM) * 100}%` }}
          title={`Правый отступ абзаца (${indentRightCm} см)`}
          className="absolute bottom-0.5 -translate-x-1/2 w-3.5 h-2.5 bg-[#D99E41] border border-[#17344F] rounded-b-sm cursor-ew-resize z-20 shadow"
        />
      </div>
    </div>
  );
}

interface ContractVerticalRulerProps {
  scale: number;
  totalPages: number;
  pageSettings: ContractPageSettings;
  onChangePageSettings: (updater: (prev: ContractPageSettings) => ContractPageSettings) => void;
  onOpenPageSetup: () => void;
}

export function ContractVerticalRuler({
  scale,
  totalPages,
  pageSettings,
  onChangePageSettings,
  onOpenPageSetup,
}: ContractVerticalRulerProps) {
  const [vDragLabel, setVDragLabel] = useState<string | null>(null);
  const pageCount = Math.max(1, totalPages || 1);
  const pagePx = Math.round(1123 * scale);
  const gapPx = Math.round(24 * scale);

  const startVDrag = (
    kind: "marginTop" | "marginBottom" | "headerTop" | "footerBottom",
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const el = (e.currentTarget as HTMLElement).parentElement;
    if (!el) return;

    const onMove = (ev: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const yFromTopMm = ((ev.clientY - rect.top) / Math.max(1, pagePx)) * A4_HEIGHT_MM;
      const yFromBottomMm = ((rect.bottom - ev.clientY) / Math.max(1, pagePx)) * A4_HEIGHT_MM;

      if (kind === "marginTop") {
        const next = Math.max(8, Math.min(60, Math.round(yFromTopMm)));
        setVDragLabel(`Верхнее поле: ${next} мм`);
        onChangePageSettings((p) => ({ ...p, marginTopMm: next }));
      } else if (kind === "headerTop") {
        const next = Math.max(2, Math.min(35, Math.round(yFromTopMm)));
        setVDragLabel(`Верхний колонтитул: ${next} мм`);
        onChangePageSettings((p) => ({ ...p, headerTopMm: next }));
      } else if (kind === "marginBottom") {
        const next = Math.max(8, Math.min(60, Math.round(yFromBottomMm)));
        setVDragLabel(`Нижнее поле: ${next} мм`);
        onChangePageSettings((p) => ({ ...p, marginBottomMm: next }));
      } else if (kind === "footerBottom") {
        const next = Math.max(2, Math.min(35, Math.round(yFromBottomMm)));
        setVDragLabel(`Нижний колонтитул: ${next} мм`);
        onChangePageSettings((p) => ({ ...p, footerBottomMm: next }));
      }
    };

    const onUp = () => {
      setVDragLabel(null);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const topMarginPx = Math.round((pageSettings.marginTopMm / A4_HEIGHT_MM) * pagePx);
  const headerTopPx = Math.round(((pageSettings.headerTopMm ?? 8) / A4_HEIGHT_MM) * pagePx);
  const bottomMarginPx = Math.round((pageSettings.marginBottomMm / A4_HEIGHT_MM) * pagePx);
  const footerBottomPx = Math.round(((pageSettings.footerBottomMm ?? 8) / A4_HEIGHT_MM) * pagePx);

  return (
    <div
      style={{ gap: `${gapPx}px`, width: "26px" }}
      className="contract-no-print relative shrink-0 flex flex-col select-none hidden md:flex"
      title="Вертикальная линейка полей и отступов колонтитулов (двойной клик — настройки)"
    >
      {vDragLabel && (
        <div className="fixed top-20 left-6 z-[2800] px-3 py-1.5 rounded-xl bg-[#E7C768] text-[#17344F] text-[14px] font-bold shadow-xl pointer-events-none">
          {vDragLabel}
        </div>
      )}

      <div className="absolute -top-7 left-1/2 -translate-x-1/2 z-30">
        <ContractHelpTrigger topicKey="ruler.vertical" />
      </div>

      {Array.from({ length: pageCount }).map((_, pIdx) => (
        <div
          key={pIdx}
          onDoubleClick={onOpenPageSetup}
          style={{ height: `${pagePx}px`, width: "26px" }}
          className="relative rounded-md border border-[#E7C768]/50 bg-transparent overflow-visible"
        >
          <div
            style={{
              top: `${topMarginPx}px`,
              bottom: `${bottomMarginPx}px`,
            }}
            className="absolute left-0 right-0 bg-white/95 pointer-events-none"
          />

          {Array.from({ length: 30 }).map((__, cm) => {
            const yPx = Math.round(((cm * 10) / A4_HEIGHT_MM) * pagePx);
            const insideWhite = yPx >= topMarginPx && yPx <= pagePx - bottomMarginPx;
            return (
              <div key={cm} style={{ top: `${yPx}px` }} className="absolute left-0 right-0 pointer-events-none">
                <div className={`h-px w-2 ${insideWhite ? "bg-slate-600" : "bg-white/75"}`} />
                {cm > 0 && cm < 29 && cm % 2 === 0 && (
                  <span
                    className={`absolute left-2 -translate-y-1/2 text-[9px] font-semibold ${
                      insideWhite ? "text-slate-700" : "text-white/85"
                    }`}
                  >
                    {cm}
                  </span>
                )}
              </div>
            );
          })}

          {pIdx === 0 && pageSettings.showHeader && (
            <button
              type="button"
              onMouseDown={(e) => startVDrag("headerTop", e)}
              style={{ top: `${headerTopPx}px` }}
              title={`Отступ верхнего колонтитула: ${pageSettings.headerTopMm ?? 8} мм`}
              className="absolute left-0.5 right-0.5 h-2.5 -translate-y-1/2 rounded-sm bg-[#1C4367] border border-[#E7C768] cursor-ns-resize z-20 shadow"
            />
          )}

          {pIdx === 0 && (
            <>
              <button
                type="button"
                onMouseDown={(e) => startVDrag("marginTop", e)}
                style={{ top: `${topMarginPx}px` }}
                title={`Верхнее поле страницы: ${pageSettings.marginTopMm} мм`}
                className="absolute left-0 right-0 h-2.5 -translate-y-1/2 bg-[#D99E41] border border-[#17344F] cursor-ns-resize z-20 shadow"
              />
              <button
                type="button"
                onMouseDown={(e) => startVDrag("marginBottom", e)}
                style={{ bottom: `${bottomMarginPx}px` }}
                title={`Нижнее поле страницы: ${pageSettings.marginBottomMm} мм`}
                className="absolute left-0 right-0 h-2.5 translate-y-1/2 bg-[#D99E41] border border-[#17344F] cursor-ns-resize z-20 shadow"
              />
            </>
          )}

          {pIdx === 0 && (pageSettings.showFooter || pageSettings.showPageNumbers) && (
            <button
              type="button"
              onMouseDown={(e) => startVDrag("footerBottom", e)}
              style={{ bottom: `${footerBottomPx}px` }}
              title={`Отступ нижнего колонтитула: ${pageSettings.footerBottomMm ?? 8} мм`}
              className="absolute left-0.5 right-0.5 h-2.5 translate-y-1/2 rounded-sm bg-[#1C4367] border border-[#E7C768] cursor-ns-resize z-20 shadow"
            />
          )}
        </div>
      ))}
    </div>
  );
}
