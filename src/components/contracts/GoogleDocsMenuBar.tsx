import React, { useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Braces,
  Building2,
  CheckSquare,
  Code,
  Columns2,
  Download,
  Eraser,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Layers,
  Link2,
  List,
  ListOrdered,
  ListTree,
  MessageSquare,
  PaintBucket,
  Paintbrush,
  Printer,
  Quote,
  Redo2,
  Replace,
  Ruler,
  Save,
  SlidersHorizontal,
  Stamp,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { LiquidGlassSelect } from "./menu/PortalDropdown";
import { GoogleDocsDropdowns } from "./menu/GoogleDocsDropdowns";

interface GoogleDocsMenuBarProps {
  editor: Editor | null;
  zoomPercent: number;
  isFitWidth: boolean;
  onChangeZoom: (z: number, fitWidth?: boolean) => void;
  showMacrosHighlight: boolean;
  onToggleMacrosHighlight: () => void;
  showHeaderFooter: boolean;
  onToggleHeaderFooter: () => void;
  showRuler: boolean;
  onToggleRuler: () => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  canvasMode: boolean;
  onToggleCanvasMode: () => void;
  showCanvasAnnotations: boolean;
  onToggleCanvasAnnotations: () => void;
  onSaveDb: () => void;
  onExportPdfDownload: () => void;
  onSavePdfToDb: () => void;
  onOpenImportModal: () => void;
  onOpenPageSetupModal: () => void;
  onOpenMacrosModal: () => void;
  onOpenSealsModal: () => void;
  onOpenRequisitesModal: () => void;
  onOpenVersionsModal: () => void;
  onOpenAuditModal: () => void;
  onOpenSymbolsModal: () => void;
  onOpenCommentsModal: () => void;
  openCommentsCount: number;
  onOpenSignaturePaint: (kind: "signature" | "seal") => void;
  onInsertDbImage: () => void;
  onCreateNewTemplate: () => void;
  onTogglePreview: () => void;
  isPreviewMode: boolean;
  isSaving: boolean;
}

const FONT_FAMILIES = [
  { label: "Times New Roman", value: "'Times New Roman', 'Liberation Serif', Georgia, serif" },
  { label: "Liberation Serif", value: "'Liberation Serif', 'Times New Roman', serif" },
  { label: "Arial", value: "Arial, 'Noto Sans', sans-serif" },
  { label: "Inter", value: "'Inter', system-ui, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "PT Serif", value: "'PT Serif', Georgia, serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
];

const FONT_SIZES = ["8pt", "9pt", "10pt", "11pt", "12pt", "14pt", "16pt", "18pt", "20pt", "24pt", "28pt", "36pt"];
const LINE_HEIGHTS = ["1.0", "1.15", "1.3", "1.45", "1.5", "1.75", "2.0"];

export default function GoogleDocsMenuBar(props: GoogleDocsMenuBarProps) {
  const {
    editor,
    zoomPercent,
    isFitWidth,
    onChangeZoom,
    showMacrosHighlight,
    onToggleMacrosHighlight,
    showHeaderFooter,
    onToggleHeaderFooter,
    showRuler,
    onToggleRuler,
    showOutline,
    onToggleOutline,
    canvasMode,
    onToggleCanvasMode,
    showCanvasAnnotations,
    onToggleCanvasAnnotations,
    onSaveDb,
    onExportPdfDownload,
    onSavePdfToDb,
    onOpenImportModal,
    onOpenPageSetupModal,
    onOpenMacrosModal,
    onOpenSealsModal,
    onOpenRequisitesModal,
    onOpenVersionsModal,
    onOpenAuditModal,
    onOpenSymbolsModal,
    onOpenCommentsModal,
    openCommentsCount,
    onOpenSignaturePaint,
    onInsertDbImage,
    onCreateNewTemplate,
    onTogglePreview,
    isPreviewMode,
    isSaving,
  } = props;

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replaceQuery, setReplaceQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [copiedFormat, setCopiedFormat] = useState<Record<string, any> | null>(null);
  const [customHex, setCustomHex] = useState("#1E3A8A");

  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const toggleMenu = (name: string) => {
    if (openMenu === name) {
      setOpenMenu(null);
      setAnchorEl(null);
    } else {
      setOpenMenu(name);
      setAnchorEl(btnRefs.current[name] || null);
    }
  };

  const closeMenu = () => {
    setOpenMenu(null);
    setAnchorEl(null);
  };

  const run = (fn: (ed: Editor) => void) => {
    if (!editor) return;
    fn(editor);
    closeMenu();
  };

  const findMatchCount = (() => {
    if (!editor || !findQuery) return 0;
    const text = editor.getText();
    const esc = findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = text.match(new RegExp(esc, caseSensitive ? "g" : "gi"));
    return m ? m.length : 0;
  })();

  const handleFindReplaceAll = () => {
    if (!editor || !findQuery) return;
    const html = editor.getHTML();
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const flags = caseSensitive ? "g" : "gi";
    const nextHtml = html.replace(new RegExp(escaped, flags), replaceQuery);
    editor.commands.setContent(nextHtml);
  };

  const transformSelectedCase = (mode: "lower" | "upper" | "title" | "sentence") => {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    if (empty) return;
    const raw = editor.state.doc.textBetween(from, to, "\n");
    let next = raw;
    if (mode === "lower") next = raw.toLowerCase();
    if (mode === "upper") next = raw.toUpperCase();
    if (mode === "title") {
      next = raw.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    }
    if (mode === "sentence") {
      next = raw.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (s) => s.toUpperCase());
    }
    editor.chain().focus().insertContentAt({ from, to }, next).run();
    closeMenu();
  };

  const handleFormatPainter = () => {
    if (!editor) return;
    if (!copiedFormat) {
      const ts = editor.getAttributes("textStyle") || {};
      setCopiedFormat({
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        underline: editor.isActive("underline"),
        strike: editor.isActive("strike"),
        color: ts.color || null,
        fontFamily: ts.fontFamily || null,
        fontSize: ts.fontSize || null,
      });
    } else {
      let chain = editor.chain().focus();
      chain = copiedFormat.bold ? chain.setBold() : chain.unsetBold();
      chain = copiedFormat.italic ? chain.setItalic() : chain.unsetItalic();
      chain = copiedFormat.underline ? chain.setUnderline() : chain.unsetUnderline();
      chain = copiedFormat.strike ? chain.setStrike() : chain.unsetStrike();
      if (copiedFormat.color) chain = chain.setColor(copiedFormat.color);
      if (copiedFormat.fontFamily) chain = chain.setFontFamily(copiedFormat.fontFamily);
      if (copiedFormat.fontSize) chain = chain.setFontSize(copiedFormat.fontSize);
      chain.run();
      setCopiedFormat(null);
    }
  };

  const currentFontSizePt = (() => {
    const raw = String(editor?.getAttributes("textStyle")?.fontSize || "11pt");
    return parseInt(raw, 10) || 11;
  })();

  const stepFontSize = (delta: number) => {
    if (!editor) return;
    const next = Math.max(8, Math.min(36, currentFontSizePt + delta));
    editor.chain().focus().setFontSize(`${next}pt`).run();
  };

  const menuBtnCls = (name: string) =>
    `px-3 py-1.5 rounded-xl text-[14px] font-semibold border transition cursor-pointer ${
      openMenu === name
        ? "border-[#E7C768] text-[#F4EE8E]"
        : "border-transparent text-white/95 hover:border-white/30 hover:text-white"
    }`;

  const toolBtnCls = (active = false) =>
    `p-2 rounded-xl border text-[14px] font-semibold transition cursor-pointer flex items-center justify-center ${
      active
        ? "border-[#E7C768] text-[#F4EE8E]"
        : "border-white/20 text-white hover:border-[#E7C768]/70"
    }`;

  return (
    <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-2xl p-2.5 sm:p-3 space-y-2.5 shadow-xl">
      {/* Верхняя панель меню Google Документов + модальные инструменты */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/15">
        <div className="flex flex-wrap items-center gap-1">
          <button ref={(el) => { btnRefs.current.file = el; }} type="button" onClick={() => toggleMenu("file")} className={menuBtnCls("file")}>
            Файл
          </button>
          <button ref={(el) => { btnRefs.current.edit = el; }} type="button" onClick={() => toggleMenu("edit")} className={menuBtnCls("edit")}>
            Правка
          </button>
          <button ref={(el) => { btnRefs.current.view = el; }} type="button" onClick={() => toggleMenu("view")} className={menuBtnCls("view")}>
            Вид
          </button>
          <button ref={(el) => { btnRefs.current.insert = el; }} type="button" onClick={() => toggleMenu("insert")} className={menuBtnCls("insert")}>
            Вставка
          </button>
          <button ref={(el) => { btnRefs.current.format = el; }} type="button" onClick={() => toggleMenu("format")} className={menuBtnCls("format")}>
            Формат
          </button>
          <button ref={(el) => { btnRefs.current.table = el; }} type="button" onClick={() => toggleMenu("table")} className={menuBtnCls("table")}>
            Таблица
          </button>
          <button ref={(el) => { btnRefs.current.tools = el; }} type="button" onClick={() => toggleMenu("tools")} className={menuBtnCls("tools")}>
            Инструменты
          </button>

          {/* Прямые кнопки верхнего меню для модалок, полей и онлайн-канвы */}
          <button
            type="button"
            onClick={() => { closeMenu(); onOpenMacrosModal(); }}
            className="px-3 py-1.5 rounded-xl border border-[#E7C768]/55 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
          >
            <Braces className="w-4 h-4" />
            <span>Макросы</span>
          </button>

          <button
            type="button"
            onClick={() => { closeMenu(); onOpenSealsModal(); }}
            className="px-3 py-1.5 rounded-xl border border-[#E7C768]/55 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
          >
            <Stamp className="w-4 h-4" />
            <span>Печати и подписи</span>
          </button>

          <button
            type="button"
            onClick={() => { closeMenu(); onOpenRequisitesModal(); }}
            className="px-3 py-1.5 rounded-xl border border-[#E7C768]/55 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
          >
            <Building2 className="w-4 h-4" />
            <span>Реквизиты</span>
          </button>

          <button
            type="button"
            onClick={() => { closeMenu(); onOpenPageSetupModal(); }}
            className="px-3 py-1.5 rounded-xl border border-[#E7C768]/55 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Поля A4</span>
          </button>

          <button
            type="button"
            onClick={() => { closeMenu(); onToggleCanvasMode(); }}
            className={`px-3 py-1.5 rounded-xl border text-[14px] font-bold flex items-center gap-1.5 cursor-pointer transition ${
              canvasMode
                ? "bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] border-[#E7C768]"
                : "border-white/30 text-white hover:border-[#E7C768]"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{canvasMode ? "Канва активна" : "Канва"}</span>
          </button>
        </div>

        {/* Быстрые действия справа */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCommentsModal}
            className="px-3 py-1.5 rounded-xl border border-white/25 text-[14px] font-semibold text-white hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-[#E7C768]" />
            <span>Заметки ({openCommentsCount})</span>
          </button>

          <button
            type="button"
            onClick={onTogglePreview}
            className={`px-3 py-1.5 rounded-xl border text-[14px] font-bold transition cursor-pointer ${
              isPreviewMode ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/25 text-white hover:border-[#E7C768]"
            }`}
          >
            {isPreviewMode ? "Редактор" : "Предпросмотр"}
          </button>

          <button
            type="button"
            onClick={onExportPdfDownload}
            className="px-3 py-1.5 rounded-xl border border-white/25 text-[14px] font-semibold text-white hover:border-[#E7C768] transition cursor-pointer flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-[#E7C768]" />
            <span>Скачать PDF</span>
          </button>

          <button
            type="button"
            onClick={onSaveDb}
            disabled={isSaving}
            className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] border border-[#E7C768] text-[14px] font-bold flex items-center gap-1.5 hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "Сохранение..." : "Сохранить в БД"}</span>
          </button>
        </div>
      </div>

      {/* Быстрая панель инструментов Google Docs */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => run((ed) => ed.chain().focus().undo().run())} className={toolBtnCls()} title="Отменить">
          <Undo2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().redo().run())} className={toolBtnCls()} title="Повторить">
          <Redo2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => window.print()} className={toolBtnCls()} title="Печать А4">
          <Printer className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleFormatPainter}
          className={toolBtnCls(Boolean(copiedFormat))}
          title={copiedFormat ? "Нажмите, чтобы применить формат к выделению" : "Копировать форматирование"}
        >
          <Paintbrush className="w-4 h-4" />
        </button>

        <LiquidGlassSelect
          ariaLabel="Масштаб листа"
          value={isFitWidth ? "fit" : String(zoomPercent)}
          options={[
            { value: "75", label: "75%" },
            { value: "90", label: "90%" },
            { value: "100", label: "100%" },
            { value: "115", label: "115%" },
            { value: "125", label: "125%" },
            { value: "fit", label: "По ширине" },
          ]}
          onChange={(v) => {
            if (v === "fit") onChangeZoom(100, true);
            else onChangeZoom(Number(v), false);
          }}
          minDropdownWidth={150}
        />

        <LiquidGlassSelect
          ariaLabel="Стиль абзаца"
          value={
            editor?.isActive("heading", { level: 1 })
              ? "h1"
              : editor?.isActive("heading", { level: 2 })
              ? "h2"
              : editor?.isActive("heading", { level: 3 })
              ? "h3"
              : editor?.isActive("blockquote")
              ? "quote"
              : "p"
          }
          options={[
            { value: "p", label: "Обычный текст" },
            { value: "h1", label: "Заголовок 1" },
            { value: "h2", label: "Заголовок 2" },
            { value: "h3", label: "Заголовок 3" },
            { value: "quote", label: "Цитата / Выдержка" },
          ]}
          onChange={(v) => {
            if (!editor) return;
            if (v === "p") editor.chain().focus().setParagraph().run();
            if (v === "h1") editor.chain().focus().toggleHeading({ level: 1 }).run();
            if (v === "h2") editor.chain().focus().toggleHeading({ level: 2 }).run();
            if (v === "h3") editor.chain().focus().toggleHeading({ level: 3 }).run();
            if (v === "quote") editor.chain().focus().toggleBlockquote().run();
          }}
          minDropdownWidth={190}
        />

        <LiquidGlassSelect
          ariaLabel="Шрифт"
          value={editor?.getAttributes("textStyle")?.fontFamily || ""}
          placeholder="Шрифт"
          options={FONT_FAMILIES}
          onChange={(v) => editor?.chain().focus().setFontFamily(v).run()}
          minDropdownWidth={210}
          className="max-w-[165px]"
        />

        <div className="flex items-center gap-1">
          <button type="button" onClick={() => stepFontSize(-1)} className={toolBtnCls()} title="Уменьшить шрифт">
            <span className="text-[14px] leading-none">−</span>
          </button>
          <LiquidGlassSelect
            ariaLabel="Размер шрифта"
            value={editor?.getAttributes("textStyle")?.fontSize || "11pt"}
            options={FONT_SIZES.map((s) => ({ value: s, label: s }))}
            onChange={(v) => editor?.chain().focus().setFontSize(v).run()}
            minDropdownWidth={110}
          />
          <button type="button" onClick={() => stepFontSize(1)} className={toolBtnCls()} title="Увеличить шрифт">
            <span className="text-[14px] leading-none">+</span>
          </button>
        </div>

        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleBold().run())} className={toolBtnCls(editor?.isActive("bold"))} title="Жирный">
          <Bold className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleItalic().run())} className={toolBtnCls(editor?.isActive("italic"))} title="Курсив">
          <Italic className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleUnderline().run())} className={toolBtnCls(editor?.isActive("underline"))} title="Подчёркнутый">
          <Underline className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleStrike().run())} className={toolBtnCls(editor?.isActive("strike"))} title="Зачёркнутый">
          <Strikethrough className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleSuperscript().run())} className={toolBtnCls(editor?.isActive("superscript"))} title="Надстрочный">
          <Superscript className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleSubscript().run())} className={toolBtnCls(editor?.isActive("subscript"))} title="Подстрочный">
          <Subscript className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleCode().run())} className={toolBtnCls(editor?.isActive("code"))} title="Моноширинный фрагмент">
          <Code className="w-4 h-4" />
        </button>

        <button ref={(el) => { btnRefs.current.color = el; }} type="button" onClick={() => toggleMenu("color")} className={toolBtnCls(openMenu === "color")} title="Цвет текста">
          <PaintBucket className="w-4 h-4 text-[#E7C768]" />
        </button>
        <button ref={(el) => { btnRefs.current.highlight = el; }} type="button" onClick={() => toggleMenu("highlight")} className={toolBtnCls(openMenu === "highlight")} title="Выделение цветом">
          <Highlighter className="w-4 h-4 text-[#E7C768]" />
        </button>

        <button
          type="button"
          onClick={() => {
            const existingHref = editor?.getAttributes("link")?.href || "";
            setLinkUrlInput(existingHref);
            setLinkPromptOpen((v) => !v);
          }}
          className={toolBtnCls(editor?.isActive("link"))}
          title="Вставить / изменить ссылку"
        >
          <Link2 className="w-4 h-4" />
        </button>
        {editor?.isActive("link") && (
          <button type="button" onClick={() => run((ed) => ed.chain().focus().unsetLink().run())} className={toolBtnCls()} title="Удалить ссылку">
            <Unlink className="w-4 h-4" />
          </button>
        )}

        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextAlign("left").run())} className={toolBtnCls(editor?.isActive({ textAlign: "left" }))} title="По левому краю">
          <AlignLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextAlign("center").run())} className={toolBtnCls(editor?.isActive({ textAlign: "center" }))} title="По центру">
          <AlignCenter className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextAlign("right").run())} className={toolBtnCls(editor?.isActive({ textAlign: "right" }))} title="По правому краю">
          <AlignRight className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().setTextAlign("justify").run())} className={toolBtnCls(editor?.isActive({ textAlign: "justify" }))} title="По ширине">
          <AlignJustify className="w-4 h-4" />
        </button>

        <LiquidGlassSelect
          ariaLabel="Межстрочный интервал"
          value={editor?.getAttributes("paragraph")?.lineHeight || "1.45"}
          placeholder="Интервал"
          options={LINE_HEIGHTS.map((lh) => ({ value: lh, label: `Интервал ${lh}` }))}
          onChange={(v) => editor?.chain().focus().setLineHeight(v).run()}
          minDropdownWidth={155}
        />
        <button type="button" onClick={() => run((ed) => ed.chain().focus().decreaseIndent().run())} className={toolBtnCls()} title="Уменьшить отступ абзаца">
          <IndentDecrease className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().increaseIndent().run())} className={toolBtnCls()} title="Увеличить отступ абзаца">
          <IndentIncrease className="w-4 h-4" />
        </button>

        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleBulletList().run())} className={toolBtnCls(editor?.isActive("bulletList"))} title="Маркированный список">
          <List className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleOrderedList().run())} className={toolBtnCls(editor?.isActive("orderedList"))} title="Нумерованный список">
          <ListOrdered className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleTaskList().run())} className={toolBtnCls(editor?.isActive("taskList"))} title="Чек-лист">
          <CheckSquare className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().toggleBlockquote().run())} className={toolBtnCls(editor?.isActive("blockquote"))} title="Цитата">
          <Quote className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().insertColumnsBlock(2).run())} className={toolBtnCls()} title="Вставить блок из 2 колонок">
          <Columns2 className="w-4 h-4" />
        </button>
        <button type="button" onClick={onToggleRuler} className={toolBtnCls(showRuler)} title="Показать / скрыть линейку А4">
          <Ruler className="w-4 h-4" />
        </button>
        <button type="button" onClick={onToggleOutline} className={toolBtnCls(showOutline)} title="Структура документа (оглавление)">
          <ListTree className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => run((ed) => ed.chain().focus().unsetAllMarks().clearNodes().run())} className={toolBtnCls()} title="Очистить форматирование">
          <Eraser className="w-4 h-4" />
        </button>
      </div>

      {linkPromptOpen && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
          <input
            type="url"
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            placeholder="https://..."
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
          />
          <button
            type="button"
            onClick={() => {
              if (editor && linkUrlInput.trim()) {
                editor.chain().focus().setLink({ href: linkUrlInput.trim() }).run();
              }
              setLinkPromptOpen(false);
              setLinkUrlInput("");
            }}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold cursor-pointer"
          >
            Применить ссылку
          </button>
        </div>
      )}

      {showFindReplace && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Найти текст..."
            className="px-3 py-1.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
          />
          <input
            type="text"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            placeholder="Заменить на..."
            className="px-3 py-1.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
          />
          <label className="flex items-center gap-1.5 text-[14px] text-white cursor-pointer">
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(e) => setCaseSensitive(e.target.checked)}
              className="w-4 h-4 accent-[#E7C768]"
            />
            <span>Учитывать регистр</span>
          </label>
          {findQuery && <span className="text-[14px] text-[#F4EE8E]">Совпадений: {findMatchCount}</span>}
          <button
            type="button"
            onClick={handleFindReplaceAll}
            className="px-3.5 py-1.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Replace className="w-4 h-4" />
            <span>Заменить всё</span>
          </button>
        </div>
      )}

      <GoogleDocsDropdowns
        editor={editor}
        openMenu={openMenu}
        anchorEl={anchorEl}
        closeMenu={closeMenu}
        run={run}
        isPreviewMode={isPreviewMode}
        showMacrosHighlight={showMacrosHighlight}
        showHeaderFooter={showHeaderFooter}
        showRuler={showRuler}
        showOutline={showOutline}
        showCanvasAnnotations={showCanvasAnnotations}
        canvasMode={canvasMode}
        openCommentsCount={openCommentsCount}
        customHex={customHex}
        onChangeCustomHex={setCustomHex}
        onCreateNewTemplate={onCreateNewTemplate}
        onOpenImportModal={onOpenImportModal}
        onOpenVersionsModal={onOpenVersionsModal}
        onOpenPageSetupModal={onOpenPageSetupModal}
        onSaveDb={onSaveDb}
        onSavePdfToDb={onSavePdfToDb}
        onExportPdfDownload={onExportPdfDownload}
        onFormatPainter={handleFormatPainter}
        onToggleFindReplace={() => setShowFindReplace((v) => !v)}
        onTogglePreview={onTogglePreview}
        onToggleMacrosHighlight={onToggleMacrosHighlight}
        onToggleHeaderFooter={onToggleHeaderFooter}
        onToggleRuler={onToggleRuler}
        onToggleOutline={onToggleOutline}
        onToggleCanvasAnnotations={onToggleCanvasAnnotations}
        onToggleCanvasMode={onToggleCanvasMode}
        onOpenMacrosModal={onOpenMacrosModal}
        onOpenSealsModal={onOpenSealsModal}
        onInsertDbImage={onInsertDbImage}
        onOpenSignaturePaint={onOpenSignaturePaint}
        onOpenSymbolsModal={onOpenSymbolsModal}
        onOpenAuditModal={onOpenAuditModal}
        onOpenCommentsModal={onOpenCommentsModal}
        onOpenRequisitesModal={onOpenRequisitesModal}
        onTransformCase={transformSelectedCase}
      />
    </div>
  );
}
