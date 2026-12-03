import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Braces,
  ChevronDown,
  Eraser,
  Highlighter,
  Italic,
  Link2,
  MessageSquare,
  Minus,
  Palette,
  Plus,
  Strikethrough,
  Underline,
  Unlink,
} from "lucide-react";

interface TextSelectionFloatingBarProps {
  editor: Editor | null;
  disabled?: boolean;
  onOpenComments: () => void;
  onOpenMacros: () => void;
}

const FONT_FAMILIES = [
  { label: "Times New Roman", value: "'Times New Roman', 'Liberation Serif', Georgia, serif" },
  { label: "Arial", value: "Arial, 'Noto Sans', sans-serif" },
  { label: "Inter", value: "'Inter', system-ui, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "PT Serif", value: "'PT Serif', Georgia, serif" },
  { label: "Courier New", value: "'Courier New', monospace" },
];

const TEXT_COLORS = [
  { label: "Чёрный", color: "#111827" },
  { label: "Тёмно-синий", color: "#1E3A8A" },
  { label: "Графитовый", color: "#475569" },
  { label: "Коричневый", color: "#78350F" },
  { label: "Золотистый", color: "#B45309" },
];

const HIGHLIGHT_COLORS = [
  { label: "Жёлтый", color: "#FEF08A" },
  { label: "Голубой", color: "#BAE6FD" },
  { label: "Песочный", color: "#FDE68A" },
  { label: "Серый", color: "#E2E8F0" },
];

export default function TextSelectionFloatingBar({
  editor,
  disabled = false,
  onOpenComments,
  onOpenMacros,
}: TextSelectionFloatingBarProps) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [anchorRect, setAnchorRect] = useState<{ left: number; top: number; bottom: number; width: number } | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [subPanel, setSubPanel] = useState<"none" | "font" | "color" | "highlight" | "link">("none");
  const [linkInput, setLinkInput] = useState("");
  const [, setTick] = useState(0);

  const recomputePosition = useCallback(() => {
    if (!editor || editor.isDestroyed || disabled) {
      setVisible(false);
      return;
    }

    const sel = editor.state.selection;
    if (sel.empty || sel instanceof NodeSelection || editor.isActive("image") || editor.isActive("macroToken")) {
      setVisible(false);
      setSubPanel("none");
      return;
    }

    const selectedText = editor.state.doc.textBetween(sel.from, sel.to, " ").trim();
    if (!selectedText) {
      setVisible(false);
      return;
    }

    let rect: { left: number; top: number; bottom: number; width: number } | null = null;
    try {
      const domSel = window.getSelection();
      if (domSel && domSel.rangeCount > 0 && !domSel.isCollapsed) {
        const range = domSel.getRangeAt(0);
        const r = range.getBoundingClientRect();
        if (r && (r.width > 0 || r.height > 0)) {
          const editorDom = editor.view.dom;
          if (editorDom.contains(range.commonAncestorContainer)) {
            rect = { left: r.left, top: r.top, bottom: r.bottom, width: r.width };
          }
        }
      }
      if (!rect) {
        const a = editor.view.coordsAtPos(sel.from);
        const b = editor.view.coordsAtPos(sel.to);
        rect = {
          left: Math.min(a.left, b.left),
          top: Math.min(a.top, b.top),
          bottom: Math.max(a.bottom, b.bottom),
          width: Math.max(24, Math.abs(b.right - a.left)),
        };
      }
    } catch {
      rect = null;
    }

    if (!rect) {
      setVisible(false);
      return;
    }

    setAnchorRect(rect);
    setVisible(true);
    setTick((t) => t + 1);
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => recomputePosition();
    editor.on("selectionUpdate", onUpdate);
    editor.on("transaction", onUpdate);
    window.addEventListener("scroll", onUpdate, true);
    window.addEventListener("resize", onUpdate);
    return () => {
      editor.off("selectionUpdate", onUpdate);
      editor.off("transaction", onUpdate);
      window.removeEventListener("scroll", onUpdate, true);
      window.removeEventListener("resize", onUpdate);
    };
  }, [editor, recomputePosition]);

  useEffect(() => {
    if (disabled) {
      setVisible(false);
      setSubPanel("none");
    }
  }, [disabled]);

  useLayoutEffect(() => {
    if (!visible || !anchorRect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const barW = barRef.current?.offsetWidth || Math.min(620, vw - 24);
    const barH = barRef.current?.offsetHeight || 52;

    const centerX = anchorRect.left + anchorRect.width / 2;
    const left = Math.max(12, Math.min(vw - barW - 12, Math.round(centerX - barW / 2)));

    let top = Math.round(anchorRect.top - barH - 12);
    if (top < 12) {
      top = Math.min(vh - barH - 12, Math.round(anchorRect.bottom + 12));
    }

    setCoords({ left, top });
  }, [visible, anchorRect, subPanel]);

  if (!visible || !editor || typeof document === "undefined") return null;

  const ts = editor.getAttributes("textStyle") || {};
  const curSizePt = parseInt(String(ts.fontSize || "11pt"), 10) || 11;
  const curFontLabel =
    FONT_FAMILIES.find((f) => String(ts.fontFamily || "").includes(f.label))?.label || "Шрифт";

  const keepSelection = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const btnCls = (active = false) =>
    `px-2 py-1.5 rounded-xl border text-[14px] font-medium flex items-center justify-center gap-1 transition cursor-pointer ${
      active
        ? "border-[#E7C768] text-[#F4EE8E] bg-[#132E47]/60"
        : "border-white/20 text-white hover:border-[#E7C768]/80"
    }`;

  return createPortal(
    <div
      ref={barRef}
      style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== "INPUT") {
          e.preventDefault();
        }
        e.stopPropagation();
      }}
      className="contract-no-print fixed z-[2350] max-w-[calc(100vw-24px)] bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/85 rounded-2xl p-2 text-white text-[14px] shadow-2xl space-y-2"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={btnCls(editor.isActive("bold"))}
          title="Жирный"
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={btnCls(editor.isActive("italic"))}
          title="Курсив"
        >
          <Italic className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={btnCls(editor.isActive("underline"))}
          title="Подчёркнутый"
        >
          <Underline className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          className={btnCls(editor.isActive("strike"))}
          title="Зачёркнутый"
        >
          <Strikethrough className="w-4 h-4" />
        </button>

        <span className="h-5 w-px bg-white/20 mx-0.5" />

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().setFontSize(`${Math.max(8, curSizePt - 1)}pt`).run()}
          className={btnCls(false)}
          title="Уменьшить шрифт"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 text-[14px] font-semibold text-[#F4EE8E] min-w-[42px] text-center">
          {curSizePt}pt
        </span>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().setFontSize(`${Math.min(48, curSizePt + 1)}pt`).run()}
          className={btnCls(false)}
          title="Увеличить шрифт"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => setSubPanel((p) => (p === "font" ? "none" : "font"))}
          className={btnCls(subPanel === "font")}
          title="Выбрать шрифт"
        >
          <span className="max-w-[110px] truncate">{curFontLabel}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#E7C768]" />
        </button>

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => setSubPanel((p) => (p === "color" ? "none" : "color"))}
          className={btnCls(subPanel === "color")}
          title="Цвет текста"
        >
          <Palette className="w-4 h-4 text-[#E7C768]" />
        </button>

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => setSubPanel((p) => (p === "highlight" ? "none" : "highlight"))}
          className={btnCls(subPanel === "highlight" || editor.isActive("highlight"))}
          title="Выделение цветом"
        >
          <Highlighter className="w-4 h-4 text-[#F4EE8E]" />
        </button>

        <span className="h-5 w-px bg-white/20 mx-0.5" />

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          className={btnCls(editor.isActive({ textAlign: "left" }))}
          title="По левому краю"
        >
          <AlignLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          className={btnCls(editor.isActive({ textAlign: "center" }))}
          title="По центру"
        >
          <AlignCenter className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          className={btnCls(editor.isActive({ textAlign: "right" }))}
          title="По правому краю"
        >
          <AlignRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().setTextAlign("justify").run()}
          className={btnCls(editor.isActive({ textAlign: "justify" }))}
          title="По ширине"
        >
          <AlignJustify className="w-4 h-4" />
        </button>

        <span className="h-5 w-px bg-white/20 mx-0.5" />

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => {
            setLinkInput(String(editor.getAttributes("link")?.href || ""));
            setSubPanel((p) => (p === "link" ? "none" : "link"));
          }}
          className={btnCls(subPanel === "link" || editor.isActive("link"))}
          title="Ссылка"
        >
          <Link2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().unsetAllMarks().run()}
          className={btnCls(false)}
          title="Очистить форматирование"
        >
          <Eraser className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => {
            setSubPanel("none");
            onOpenMacros();
          }}
          className={btnCls(false)}
          title="Заменить или вставить макрос"
        >
          <Braces className="w-4 h-4 text-[#E7C768]" />
          <span>Макрос</span>
        </button>

        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => {
            setSubPanel("none");
            onOpenComments();
          }}
          className={btnCls(false)}
          title="Добавить комментарий к выделенному тексту"
        >
          <MessageSquare className="w-4 h-4 text-[#E7C768]" />
          <span>Комментарий</span>
        </button>
      </div>

      {subPanel === "font" && (
        <div className="pt-2 border-t border-white/20 flex flex-wrap gap-1.5">
          {FONT_FAMILIES.map((f) => (
            <button
              key={f.label}
              type="button"
              onMouseDown={keepSelection}
              onClick={() => {
                editor.chain().focus().setFontFamily(f.value).run();
                setSubPanel("none");
              }}
              className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] text-white cursor-pointer"
              style={{ fontFamily: f.value }}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {subPanel === "color" && (
        <div className="pt-2 border-t border-white/20 flex flex-wrap items-center gap-2">
          <span className="text-[14px] text-white/85">Цвет текста:</span>
          {TEXT_COLORS.map((c) => (
            <button
              key={c.color}
              type="button"
              onMouseDown={keepSelection}
              onClick={() => {
                editor.chain().focus().setColor(c.color).run();
                setSubPanel("none");
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
            >
              <span className="w-3.5 h-3.5 rounded-full border border-white/60" style={{ backgroundColor: c.color }} />
              <span>{c.label}</span>
            </button>
          ))}
          <button
            type="button"
            onMouseDown={keepSelection}
            onClick={() => {
              editor.chain().focus().unsetColor().run();
              setSubPanel("none");
            }}
            className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
          >
            По умолчанию
          </button>
        </div>
      )}

      {subPanel === "highlight" && (
        <div className="pt-2 border-t border-white/20 flex flex-wrap items-center gap-2">
          <span className="text-[14px] text-white/85">Заливка фона:</span>
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.color}
              type="button"
              onMouseDown={keepSelection}
              onClick={() => {
                editor.chain().focus().setHighlight({ color: c.color }).run();
                setSubPanel("none");
              }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
            >
              <span className="w-3.5 h-3.5 rounded border border-white/60" style={{ backgroundColor: c.color }} />
              <span>{c.label}</span>
            </button>
          ))}
          <button
            type="button"
            onMouseDown={keepSelection}
            onClick={() => {
              editor.chain().focus().unsetHighlight().run();
              setSubPanel("none");
            }}
            className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] cursor-pointer"
          >
            Без заливки
          </button>
        </div>
      )}

      {subPanel === "link" && (
        <div className="pt-2 border-t border-white/20 flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="https://example.com"
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-[#0F263D] border border-white/30 text-[14px] text-white focus:outline-none focus:border-[#E7C768]"
          />
          <button
            type="button"
            onClick={() => {
              const trimmed = linkInput.trim();
              if (trimmed) {
                editor.chain().focus().setLink({ href: trimmed }).run();
              } else {
                editor.chain().focus().unsetLink().run();
              }
              setSubPanel("none");
            }}
            className="px-3 py-1.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold cursor-pointer"
          >
            Применить
          </button>
          {editor.isActive("link") && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setSubPanel("none");
              }}
              className="px-2.5 py-1.5 rounded-xl border border-white/25 text-white text-[14px] flex items-center gap-1 cursor-pointer"
            >
              <Unlink className="w-4 h-4" />
              <span>Убрать</span>
            </button>
          )}
        </div>
      )}
    </div>,
    document.body
  );
}
