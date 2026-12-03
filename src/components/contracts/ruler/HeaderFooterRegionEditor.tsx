import React, { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Placeholder from "@tiptap/extension-placeholder";
import { AlignCenter, AlignLeft, AlignRight, Bold, Braces, Italic, Stamp } from "lucide-react";
import { ContractPageSettings } from "@/lib/contracts/contractMacros";
import { sanitizeContractHtml } from "@/lib/contracts/contractSanitizer";
import { A4_GAP_PX, A4_HEIGHT_PX, A4_PAGE_STEP_PX, A4_WIDTH_PX } from "@/lib/contracts/contractPdfExport";
import { ContractImageExtension, FontSizeExtension, MacroTokenNode } from "../tiptapExtensions";

interface HeaderFooterRegionEditorProps {
  region: "header" | "footer";
  html: string;
  onChangeHtml: (nextHtml: string) => void;
  offsetMm: number;
  onOpenSealsForRegion: () => void;
}

const QUICK_MACROS: Array<{ key: string; label: string }> = [
  { key: "company.logo_img", label: "Логотип" },
  { key: "company.short_name", label: "Компания" },
  { key: "company.inn", label: "ИНН" },
  { key: "contract.number", label: "№ договора" },
  { key: "contract.date", label: "Дата" },
  { key: "company.seal_img", label: "Печать" },
];

export default function HeaderFooterRegionEditor({
  region,
  html,
  onChangeHtml,
  offsetMm,
  onOpenSealsForRegion,
}: HeaderFooterRegionEditorProps) {
  const miniEditor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        codeBlock: false,
        bulletList: false,
        orderedList: false,
      }),
      TextStyle,
      FontSizeExtension,
      TextAlign.configure({ types: ["paragraph"] }),
      ContractImageExtension,
      MacroTokenNode,
      Placeholder.configure({
        placeholder:
          region === "header"
            ? "Верхний колонтитул: текст, макросы, логотип компании..."
            : "Нижний колонтитул: реквизиты, подпись страницы...",
      }),
    ],
    content: html || "",
    onUpdate: ({ editor: ed }) => {
      onChangeHtml(ed.getHTML());
    },
  });

  useEffect(() => {
    if (!miniEditor) return;
    if (!miniEditor.isFocused && miniEditor.getHTML() !== (html || "")) {
      miniEditor.commands.setContent(html || "", { emitUpdate: false });
    }
  }, [html, miniEditor]);

  if (!miniEditor) return null;

  const isHeader = region === "header";

  return (
    <div className="group/hf relative rounded border border-dashed border-slate-300/75 hover:border-amber-500 px-2 py-1 transition bg-slate-50/35">
      <div className="contract-no-print flex items-center justify-between gap-2 text-[11px] text-slate-500 pb-0.5">
        <span className="font-semibold text-slate-600">
          {isHeader ? "Верхний колонтитул" : "Нижний колонтитул"} • {offsetMm} мм от края
        </span>
      </div>

      {/* Всплывающая панель инструментов колонтитула (не меняет его высоту и положение в мм) */}
      <div
        className={`contract-no-print hidden group-hover/hf:flex group-focus-within/hf:flex flex-wrap items-center gap-1 p-1.5 rounded-xl bg-white border border-amber-400 shadow-lg text-[12px] text-slate-700 absolute left-0 right-0 z-30 ${
          isHeader ? "top-full mt-1" : "bottom-full mb-1"
        }`}
      >
        <button
          type="button"
          onClick={() => miniEditor.chain().focus().toggleBold().run()}
          className={`p-1 rounded border cursor-pointer ${
            miniEditor.isActive("bold") ? "border-amber-500 bg-amber-100 text-amber-900" : "border-slate-300"
          }`}
          title="Жирный"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => miniEditor.chain().focus().toggleItalic().run()}
          className={`p-1 rounded border cursor-pointer ${
            miniEditor.isActive("italic") ? "border-amber-500 bg-amber-100 text-amber-900" : "border-slate-300"
          }`}
          title="Курсив"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => miniEditor.chain().focus().setTextAlign("left").run()}
          className="p-1 rounded border border-slate-300 cursor-pointer"
          title="По левому краю"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => miniEditor.chain().focus().setTextAlign("center").run()}
          className="p-1 rounded border border-slate-300 cursor-pointer"
          title="По центру"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => miniEditor.chain().focus().setTextAlign("right").run()}
          className="p-1 rounded border border-slate-300 cursor-pointer"
          title="По правому краю"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>

        {QUICK_MACROS.map((qm) => (
          <button
            key={qm.key}
            type="button"
            onClick={() => miniEditor.chain().focus().insertMacroToken(qm.key).run()}
            className="px-1.5 py-0.5 rounded border border-amber-500/50 bg-amber-50 text-amber-900 hover:bg-amber-100 flex items-center gap-0.5 cursor-pointer"
            title={`Вставить {{${qm.key}}}`}
          >
            <Braces className="w-3 h-3" />
            <span>{qm.label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={onOpenSealsForRegion}
          className="px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:border-amber-500 text-slate-700 flex items-center gap-1 cursor-pointer"
          title="Вставить логотип, печать или подпись из библиотеки"
        >
          <Stamp className="w-3 h-3" />
          <span>Брендинг / PNG</span>
        </button>
      </div>

      <div className="contract-hf-editor text-[9.5pt] text-slate-700 [&_.ProseMirror]:min-h-[24px] [&_.ProseMirror]:outline-none">
        <EditorContent editor={miniEditor} />
      </div>
    </div>
  );
}

export function ContractA4PreviewPages({
  previewPages,
  displayPagesCount,
  pageSettings,
  a4Bounds,
  resolvedHeaderHtml,
  resolvedFooterHtml,
}: {
  previewPages: string[];
  displayPagesCount: number;
  pageSettings: ContractPageSettings;
  a4Bounds: { bodyTopPx: number; bodyBottomPx: number };
  resolvedHeaderHtml: string;
  resolvedFooterHtml: string;
}) {
  return (
    <div className="flex flex-col" style={{ gap: `${A4_GAP_PX}px` }}>
      {previewPages.map((pageHtml, idx) => (
        <div
          key={idx}
          style={{
            width: `${A4_WIDTH_PX}px`,
            height: `${A4_HEIGHT_PX}px`,
            paddingLeft: `${pageSettings.marginLeftMm}mm`,
            paddingRight: `${pageSettings.marginRightMm}mm`,
          }}
          className="contract-a4-paper relative rounded-sm overflow-hidden flex flex-col justify-between"
        >
          {idx > 0 && (
            <div className="contract-no-print absolute top-1.5 right-3 z-30 px-2 py-0.5 rounded bg-[#17344F]/90 text-[#F4EE8E] text-[11px] font-bold">
              Лист {idx + 1} из {displayPagesCount} • 210×297 мм
            </div>
          )}
          {pageSettings.showHeader && (!pageSettings.firstPageDifferentHeader || idx > 0) ? (
            <div
              style={{ paddingTop: `${pageSettings.headerTopMm ?? 8}mm` }}
              className="shrink-0 pb-1.5 border-b border-slate-200 text-[9.5pt] text-slate-600"
              dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(resolvedHeaderHtml) }}
            />
          ) : (
            <div style={{ height: `${a4Bounds.bodyTopPx}px` }} className="shrink-0" />
          )}

          <div className="flex-1 overflow-hidden py-1">
            <div className="contract-a4-content" dangerouslySetInnerHTML={{ __html: pageHtml }} />
          </div>

          {pageSettings.showFooter || pageSettings.showPageNumbers ? (
            <div
              style={{ paddingBottom: `${pageSettings.footerBottomMm ?? 8}mm` }}
              className="shrink-0 pt-1.5 border-t border-slate-200 text-[9pt] text-slate-500 flex items-center justify-between gap-3"
            >
              <div
                className="flex-1"
                dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(resolvedFooterHtml) }}
              />
              {pageSettings.showPageNumbers && (
                <span className="whitespace-nowrap font-semibold">
                  Стр. {idx + 1} из {displayPagesCount}
                </span>
              )}
            </div>
          ) : (
            <div style={{ height: `${a4Bounds.bodyBottomPx}px` }} className="shrink-0" />
          )}
        </div>
      ))}
    </div>
  );
}

export function ContractA4SheetsBackdrop({
  displayPagesCount,
  pageSettings,
  hasHeaderHtml,
  resolvedHeaderHtml,
  resolvedFooterHtml,
}: {
  displayPagesCount: number;
  pageSettings: ContractPageSettings;
  hasHeaderHtml: boolean;
  resolvedHeaderHtml: string;
  resolvedFooterHtml: string;
}) {
  return (
    <>
      {Array.from({ length: displayPagesCount }).map((_, idx) => (
        <div
          key={idx}
          style={{
            top: `${idx * A4_PAGE_STEP_PX}px`,
            width: `${A4_WIDTH_PX}px`,
            height: `${A4_HEIGHT_PX}px`,
            paddingLeft: `${pageSettings.marginLeftMm}mm`,
            paddingRight: `${pageSettings.marginRightMm}mm`,
          }}
          className="contract-a4-paper absolute left-0 rounded-sm overflow-visible"
        >
          {idx > 0 && (
            <div className="contract-no-print pointer-events-none absolute -top-5 left-0 right-0 flex justify-end pr-2">
              <span className="px-2.5 py-0.5 rounded-md bg-[#17344F] border border-[#E7C768] text-[11px] font-bold text-[#F4EE8E] shadow">
                Лист {idx + 1} из {displayPagesCount} • 210×297 мм
              </span>
            </div>
          )}

          {idx > 0 && pageSettings.showHeader && hasHeaderHtml && (
            <div
              style={{
                top: `${pageSettings.headerTopMm ?? 8}mm`,
                left: `${pageSettings.marginLeftMm}mm`,
                right: `${pageSettings.marginRightMm}mm`,
              }}
              className="pointer-events-none absolute pb-1 border-b border-slate-200/80 text-[9.5pt] text-slate-500 overflow-hidden max-h-[34px]"
              dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(resolvedHeaderHtml) }}
            />
          )}

          {(pageSettings.showFooter || pageSettings.showPageNumbers) && idx > 0 && (
            <div
              style={{
                bottom: `${pageSettings.footerBottomMm ?? 8}mm`,
                left: `${pageSettings.marginLeftMm}mm`,
                right: `${pageSettings.marginRightMm}mm`,
              }}
              className="pointer-events-none absolute pt-1 border-t border-slate-200/80 text-[9pt] text-slate-500 flex items-center justify-between gap-2"
            >
              <div
                className="flex-1 truncate"
                dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(resolvedFooterHtml) }}
              />
              {pageSettings.showPageNumbers && (
                <span className="whitespace-nowrap font-semibold">
                  Стр. {idx + 1} из {displayPagesCount}
                </span>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
