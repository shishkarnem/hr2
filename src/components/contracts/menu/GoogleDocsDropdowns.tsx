import React from "react";
import type { Editor } from "@tiptap/react";
import {
  Braces,
  Building2,
  ClipboardCheck,
  Columns2,
  Download,
  Eraser,
  FileDown,
  FilePlus2,
  FileUp,
  History,
  Image as ImageIcon,
  ListTree,
  MessageSquare,
  Minus,
  PenTool,
  Printer,
  Redo2,
  Ruler,
  Search,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Table as TableIcon,
  Type,
  Undo2,
} from "lucide-react";
import {
  buildSidesRequisitesTableHtml,
  buildSignaturesBlockHtml,
} from "@/lib/contracts/contractMacros";
import { PortalDropdown } from "./PortalDropdown";
import { TableGridPicker } from "./TableGridPicker";

const TEXT_COLORS = ["#111827", "#1E3A8A", "#374151", "#6B7280", "#854D0E", "#7C3AED", "#0369A1", "#FFFFFF"];
const HIGHLIGHT_COLORS = ["transparent", "#FEF08A", "#FDE68A", "#DBEAFE", "#E0E7FF", "#E2E8F0"];
const CELL_BG_COLORS = ["transparent", "#F8FAFC", "#FEF3C7", "#E0F2FE", "#EDE9FE", "#F1F5F9"];
const TABLE_BORDER_COLORS = ["#111827", "#475569", "#1E3A8A", "#D99E41"];

interface GoogleDocsDropdownsProps {
  editor: Editor | null;
  openMenu: string | null;
  anchorEl: HTMLElement | null;
  closeMenu: () => void;
  run: (fn: (ed: Editor) => void) => void;
  isPreviewMode: boolean;
  showMacrosHighlight: boolean;
  showHeaderFooter: boolean;
  showRuler: boolean;
  showOutline: boolean;
  showCanvasAnnotations: boolean;
  canvasMode: boolean;
  openCommentsCount: number;
  customHex: string;
  onChangeCustomHex: (hex: string) => void;
  onCreateNewTemplate: () => void;
  onOpenImportModal: () => void;
  onOpenVersionsModal: () => void;
  onOpenPageSetupModal: () => void;
  onSaveDb: () => void;
  onSavePdfToDb: () => void;
  onExportPdfDownload: () => void;
  onFormatPainter: () => void;
  onToggleFindReplace: () => void;
  onTogglePreview: () => void;
  onToggleMacrosHighlight: () => void;
  onToggleHeaderFooter: () => void;
  onToggleRuler: () => void;
  onToggleOutline: () => void;
  onToggleCanvasAnnotations: () => void;
  onToggleCanvasMode: () => void;
  onOpenMacrosModal: () => void;
  onOpenSealsModal: () => void;
  onInsertDbImage: () => void;
  onOpenSignaturePaint: (kind: "signature" | "seal") => void;
  onOpenSymbolsModal: () => void;
  onOpenAuditModal: () => void;
  onOpenCommentsModal: () => void;
  onOpenRequisitesModal: () => void;
  onTransformCase: (mode: "lower" | "upper" | "title" | "sentence") => void;
}

export function GoogleDocsDropdowns({
  editor,
  openMenu,
  anchorEl,
  closeMenu,
  run,
  isPreviewMode,
  showMacrosHighlight,
  showHeaderFooter,
  showRuler,
  showOutline,
  showCanvasAnnotations,
  canvasMode,
  openCommentsCount,
  customHex,
  onChangeCustomHex,
  onCreateNewTemplate,
  onOpenImportModal,
  onOpenVersionsModal,
  onOpenPageSetupModal,
  onSaveDb,
  onSavePdfToDb,
  onExportPdfDownload,
  onFormatPainter,
  onToggleFindReplace,
  onTogglePreview,
  onToggleMacrosHighlight,
  onToggleHeaderFooter,
  onToggleRuler,
  onToggleOutline,
  onToggleCanvasAnnotations,
  onToggleCanvasMode,
  onOpenMacrosModal,
  onOpenSealsModal,
  onInsertDbImage,
  onOpenSignaturePaint,
  onOpenSymbolsModal,
  onOpenAuditModal,
  onOpenCommentsModal,
  onOpenRequisitesModal,
  onTransformCase,
}: GoogleDocsDropdownsProps) {
  const itemCls =
    "w-full text-left px-3 py-2 rounded-xl text-[14px] text-white hover:bg-white/10 hover:border-[#E7C768]/70 border border-transparent flex items-center justify-between gap-2 transition cursor-pointer";

  const applyBulletStyle = (styleType: string) =>
    run((ed) => {
      if (!ed.isActive("bulletList")) ed.chain().focus().toggleBulletList().run();
      ed.chain().focus().setListMarkerStyle(styleType).run();
    });

  const applyOrderedStyle = (styleType: string) =>
    run((ed) => {
      if (!ed.isActive("orderedList")) ed.chain().focus().toggleOrderedList().run();
      ed.chain().focus().setListMarkerStyle(styleType).run();
    });

  return (
    <>
      <PortalDropdown open={openMenu === "file"} anchorEl={anchorEl} onClose={closeMenu} minWidth={305}>
        <button type="button" onClick={() => { closeMenu(); onCreateNewTemplate(); }} className={itemCls}>
          <span className="flex items-center gap-2"><FilePlus2 className="w-4 h-4 text-[#E7C768]" /> Новый чистый договор</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenImportModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><FileUp className="w-4 h-4 text-[#E7C768]" /> Импорт (DOC/DOCX/RTF/TXT/Google Docs)</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenPageSetupModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><SlidersHorizontal className="w-4 h-4 text-[#E7C768]" /> Настройка полей и колонтитулов A4...</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenVersionsModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><History className="w-4 h-4 text-[#E7C768]" /> История версий и откат</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => { closeMenu(); onSaveDb(); }} className={itemCls}>
          <span>Сохранить в базу данных (Ctrl+S)</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onSavePdfToDb(); }} className={itemCls}>
          <span className="flex items-center gap-2"><FileDown className="w-4 h-4 text-[#E7C768]" /> Сохранить PDF в БД</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onExportPdfDownload(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Download className="w-4 h-4 text-[#E7C768]" /> Скачать PDF на устройство</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); window.print(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Printer className="w-4 h-4 text-[#E7C768]" /> Печать на принтере (A4)</span>
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "edit"} anchorEl={anchorEl} onClose={closeMenu} minWidth={265}>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().undo().run())} className={itemCls}>
          <span className="flex items-center gap-2"><Undo2 className="w-4 h-4 text-[#E7C768]" /> Отменить</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().redo().run())} className={itemCls}>
          <span className="flex items-center gap-2"><Redo2 className="w-4 h-4 text-[#E7C768]" /> Повторить</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onFormatPainter(); }} className={itemCls}>
          <span>Копировать форматирование</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleFindReplace(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Search className="w-4 h-4 text-[#E7C768]" /> Найти и заменить</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().selectAll().run())} className={itemCls}>
          <span>Выделить весь текст</span>
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "view"} anchorEl={anchorEl} onClose={closeMenu} minWidth={295}>
        <button type="button" onClick={() => { closeMenu(); onTogglePreview(); }} className={itemCls}>
          <span>{isPreviewMode ? "✓ Режим редактирования" : "Предпросмотр с данными"}</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleRuler(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Ruler className="w-4 h-4 text-[#E7C768]" /> {showRuler ? "✓ Линейка и отступы (вкл)" : "Показать линейку А4"}</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleOutline(); }} className={itemCls}>
          <span className="flex items-center gap-2"><ListTree className="w-4 h-4 text-[#E7C768]" /> {showOutline ? "✓ Структура документа" : "Показать структуру (оглавление)"}</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleMacrosHighlight(); }} className={itemCls}>
          <span>{showMacrosHighlight ? "✓ Подсветка макросов" : "Подсветка макросов"}</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleHeaderFooter(); }} className={itemCls}>
          <span>{showHeaderFooter ? "✓ Колонтитулы и нумерация А4" : "Показать колонтитулы А4"}</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleCanvasAnnotations(); }} className={itemCls}>
          <span>{showCanvasAnnotations ? "✓ Пометки команды на канве" : "Показать пометки канвы"}</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleCanvasMode(); }} className={itemCls}>
          <span>{canvasMode ? "✓ Режим рисования на канве" : "Переключиться на канву"}</span>
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "insert"} anchorEl={anchorEl} onClose={closeMenu} minWidth={330}>
        <button type="button" onClick={() => { closeMenu(); onOpenMacrosModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Braces className="w-4 h-4 text-[#E7C768]" /> Макрос или блок сторон...</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenSealsModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Stamp className="w-4 h-4 text-[#E7C768]" /> Печати, подписи и брендинг...</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <div className="px-3 py-1 text-[14px] text-[#F4EE8E] font-semibold">Быстрая вставка макроса подписи / печати:</div>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertMacroToken("company.signature_img", { widthMm: 55, heightMm: 24 }).run())} className={itemCls}>
          <span>Подпись руководителя (55×24 мм)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertMacroToken("company.seal_img", { widthMm: 40, heightMm: 40 }).run())} className={itemCls}>
          <span>Печать организации (40×40 мм)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertMacroToken("candidate.signature_img", { widthMm: 55, heightMm: 24 }).run())} className={itemCls}>
          <span>Подпись кандидата (55×24 мм)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertMacroToken("company.logo_img", { widthMm: 42, heightMm: 18 }).run())} className={itemCls}>
          <span>Логотип компании (42×18 мм)</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => { closeMenu(); onInsertDbImage(); }} className={itemCls}>
          <span className="flex items-center gap-2"><ImageIcon className="w-4 h-4 text-[#E7C768]" /> Загрузить картинку в БД</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenSignaturePaint("signature"); }} className={itemCls}>
          <span className="flex items-center gap-2"><PenTool className="w-4 h-4 text-[#E7C768]" /> Нарисовать подпись (Paint PNG)</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenSymbolsModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#E7C768]" /> Специальные символы (§, №, ₽...)</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertColumnsBlock(2).run())} className={itemCls}>
          <span className="flex items-center gap-2"><Columns2 className="w-4 h-4 text-[#E7C768]" /> Блок из 2 колонок (реквизиты/текст)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertColumnsBlock(3).run())} className={itemCls}>
          <span className="flex items-center gap-2"><Columns2 className="w-4 h-4 text-[#E7C768]" /> Блок из 3 колонок</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertContent(buildSidesRequisitesTableHtml(true)).run())} className={itemCls}>
          <span className="flex items-center gap-2"><TableIcon className="w-4 h-4 text-[#E7C768]" /> Таблица реквизитов сторон (без рамок)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertContent(buildSignaturesBlockHtml()).run())} className={itemCls}>
          <span className="flex items-center gap-2"><TableIcon className="w-4 h-4 text-[#E7C768]" /> Таблица подписей и печатей</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setPageBreak().run())} className={itemCls}>
          <span>Разрыв страницы A4</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setHorizontalRule().run())} className={itemCls}>
          <span className="flex items-center gap-2"><Minus className="w-4 h-4 text-[#E7C768]" /> Горизонтальная линия</span>
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "format"} anchorEl={anchorEl} onClose={closeMenu} minWidth={320}>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleBold().run())} className={itemCls}>
          <span>Жирный</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleItalic().run())} className={itemCls}>
          <span>Курсив</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleUnderline().run())} className={itemCls}>
          <span>Подчёркнутый</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleStrike().run())} className={itemCls}>
          <span>Зачёркнутый</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => { closeMenu(); onOpenPageSetupModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><SlidersHorizontal className="w-4 h-4 text-[#E7C768]" /> Отступы абзаца и поля страницы...</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextIndent("1.25cm").run())} className={itemCls}>
          <span>Красная строка (1.25 см)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextIndent("-1.25cm").run())} className={itemCls}>
          <span>Выступ первой строки (−1.25 см)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextIndent("0").run())} className={itemCls}>
          <span>Убрать красную строку</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().increaseIndent().run())} className={itemCls}>
          <span>Увеличить левый отступ абзаца (+0.75 см)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().decreaseIndent().run())} className={itemCls}>
          <span>Уменьшить левый отступ абзаца (−0.75 см)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setParagraphSpacing("6pt", "10pt").run())} className={itemCls}>
          <span>Интервал после абзаца (10 pt)</span>
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setParagraphSpacing("0", "4pt").run())} className={itemCls}>
          <span>Обычный интервал абзаца</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <div className="px-3 py-1 text-[14px] text-[#F4EE8E] font-semibold">Стиль маркеров и нумерации:</div>
        <div className="px-2 pb-1 flex flex-wrap gap-1">
          {[
            ["disc", "• Точки", "bullet"],
            ["circle", "◦ Круги", "bullet"],
            ["square", "▪ Квадраты", "bullet"],
            ["decimal", "1. 2. 3.", "ordered"],
            ["lower-alpha", "a. b. c.", "ordered"],
            ["upper-roman", "I. II. III.", "ordered"],
          ].map(([styleKey, lbl, kind]) => (
            <button
              key={styleKey}
              type="button"
              onClick={() => (kind === "bullet" ? applyBulletStyle(styleKey) : applyOrderedStyle(styleKey))}
              className="px-2.5 py-1 rounded-lg border border-white/25 hover:border-[#E7C768] text-[14px] text-white cursor-pointer"
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="my-1 border-t border-white/15" />
        <div className="px-3 py-1 text-[14px] text-[#F4EE8E] font-semibold flex items-center gap-1.5">
          <Type className="w-4 h-4" /> Регистр выделенного текста:
        </div>
        <button type="button" onClick={() => onTransformCase("sentence")} className={itemCls}>
          <span>Как в предложениях</span>
        </button>
        <button type="button" onClick={() => onTransformCase("lower")} className={itemCls}>
          <span>все строчные</span>
        </button>
        <button type="button" onClick={() => onTransformCase("title")} className={itemCls}>
          <span>Каждое Слово С Заглавной</span>
        </button>
        <button type="button" onClick={() => onTransformCase("upper")} className={itemCls}>
          <span>Прописными буквами (для шапки)</span>
        </button>
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => run((ed) => ed.chain().focus().unsetAllMarks().clearNodes().run())} className={itemCls}>
          <span className="flex items-center gap-2"><Eraser className="w-4 h-4 text-[#E7C768]" /> Очистить форматирование</span>
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "table"} anchorEl={anchorEl} onClose={closeMenu} minWidth={300}>
        <TableGridPicker
          onSelectSize={(rows, cols) =>
            run((ed) => ed.chain().focus().insertTable({ rows, cols, withHeaderRow: false }).run())
          }
        />
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => run((ed) => ed.chain().focus().addRowBefore().run())} className={itemCls}>
          Добавить строку выше
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().addRowAfter().run())} className={itemCls}>
          Добавить строку ниже
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().addColumnBefore().run())} className={itemCls}>
          Добавить столбец слева
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().addColumnAfter().run())} className={itemCls}>
          Добавить столбец справа
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleHeaderRow().run())} className={itemCls}>
          Строка заголовка (вкл/выкл)
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().mergeCells().run())} className={itemCls}>
          Объединить ячейки
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().splitCell().run())} className={itemCls}>
          Разделить ячейку
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTableBorderless(true).run())} className={itemCls}>
          Убрать рамки таблицы (для подписей)
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTableBorderless(false).run())} className={itemCls}>
          Вернуть рамки таблицы
        </button>
        <div className="px-3 py-2 space-y-2 border-t border-white/15">
          <div className="text-[14px] text-white/90">Выравнивание текста в ячейке:</div>
          <div className="flex gap-1.5">
            {(
              [
                ["top", "Сверху"],
                ["middle", "По центру"],
                ["bottom", "Снизу"],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => run((ed) => ed.chain().focus().setCellVerticalAlign(val).run())}
                className="px-2.5 py-1 rounded-lg border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="text-[14px] text-white/90">Цвет и толщина рамки ячейки:</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {TABLE_BORDER_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => run((ed) => ed.chain().focus().setTableBorderStyle("1px", hex).run())}
                style={{ backgroundColor: hex }}
                className="w-6 h-6 rounded-full border border-white/60 cursor-pointer"
                title={`Рамка 1px (${hex})`}
              />
            ))}
            <button
              type="button"
              onClick={() => run((ed) => ed.chain().focus().setTableBorderStyle("2px", "#111827").run())}
              className="px-2 py-0.5 rounded-lg border border-white/25 text-[14px] cursor-pointer"
            >
              2px
            </button>
            <button
              type="button"
              onClick={() => run((ed) => ed.chain().focus().setTableBorderStyle("0px", "transparent").run())}
              className="px-2 py-0.5 rounded-lg border border-white/25 text-[14px] cursor-pointer"
            >
              0px
            </button>
          </div>
          <div className="text-[14px] text-white/90">Фон выделенной ячейки:</div>
          <div className="flex flex-wrap gap-1.5">
            {CELL_BG_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() =>
                  run((ed) => ed.chain().focus().setCellBackground(hex === "transparent" ? null : hex).run())
                }
                style={{ backgroundColor: hex === "transparent" ? "transparent" : hex }}
                className="w-6 h-6 rounded-full border border-white/50 cursor-pointer"
                title={hex === "transparent" ? "Сбросить фон" : hex}
              />
            ))}
          </div>
        </div>
        <div className="my-1 border-t border-white/15" />
        <button type="button" onClick={() => run((ed) => ed.chain().focus().deleteRow().run())} className={itemCls}>
          Удалить строку
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().deleteColumn().run())} className={itemCls}>
          Удалить столбец
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().deleteTable().run())} className={itemCls}>
          Удалить всю таблицу
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "tools"} anchorEl={anchorEl} onClose={closeMenu} minWidth={305}>
        <button type="button" onClick={() => { closeMenu(); onOpenAuditModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><ClipboardCheck className="w-4 h-4 text-[#E7C768]" /> Проверка готовности и статистика</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onToggleOutline(); }} className={itemCls}>
          <span className="flex items-center gap-2"><ListTree className="w-4 h-4 text-[#E7C768]" /> Структура документа (оглавление)</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenPageSetupModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><SlidersHorizontal className="w-4 h-4 text-[#E7C768]" /> Поля и отступы листа А4</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenCommentsModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><MessageSquare className="w-4 h-4 text-[#E7C768]" /> Комментарии команды ({openCommentsCount})</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenVersionsModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><History className="w-4 h-4 text-[#E7C768]" /> История версий договора</span>
        </button>
        <button type="button" onClick={() => { closeMenu(); onOpenRequisitesModal(); }} className={itemCls}>
          <span className="flex items-center gap-2"><Building2 className="w-4 h-4 text-[#E7C768]" /> Настроить реквизиты юрлица</span>
        </button>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "color"} anchorEl={anchorEl} onClose={closeMenu} minWidth={240}>
        <div className="p-2 space-y-2">
          <div className="text-[14px] font-semibold text-[#F4EE8E]">Цвет текста</div>
          <div className="flex flex-wrap gap-1.5">
            {TEXT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => run((ed) => ed.chain().focus().setColor(hex).run())}
                style={{ backgroundColor: hex }}
                className="w-7 h-7 rounded-full border border-white/60 cursor-pointer"
                title={hex}
              />
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={customHex}
              onChange={(e) => onChangeCustomHex(e.target.value)}
              className="w-24 px-2 py-1 rounded-lg bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none"
              placeholder="#1E3A8A"
            />
            <button
              type="button"
              onClick={() => run((ed) => ed.chain().focus().setColor(customHex).run())}
              className="px-2.5 py-1 rounded-lg border border-[#E7C768] text-[#F4EE8E] text-[14px] cursor-pointer"
            >
              Применить
            </button>
          </div>
        </div>
      </PortalDropdown>

      <PortalDropdown open={openMenu === "highlight"} anchorEl={anchorEl} onClose={closeMenu} minWidth={220}>
        <div className="p-2 space-y-2">
          <div className="text-[14px] font-semibold text-[#F4EE8E]">Маркер выделения</div>
          <div className="flex flex-wrap gap-1.5">
            {HIGHLIGHT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() =>
                  run((ed) =>
                    hex === "transparent"
                      ? ed.chain().focus().unsetHighlight().run()
                      : ed.chain().focus().setHighlight({ color: hex }).run()
                  )
                }
                style={{ backgroundColor: hex === "transparent" ? "transparent" : hex }}
                className="w-7 h-7 rounded-full border border-white/60 cursor-pointer"
                title={hex === "transparent" ? "Убрать выделение" : hex}
              />
            ))}
          </div>
        </div>
      </PortalDropdown>
    </>
  );
}
