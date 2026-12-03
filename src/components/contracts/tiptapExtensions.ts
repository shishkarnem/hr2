import { Extension, Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color, FontFamily } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import CharacterCount from "@tiptap/extension-character-count";
import Placeholder from "@tiptap/extension-placeholder";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import Image from "@tiptap/extension-image";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { MacroTokenNodeView, ResizableImageNodeView } from "./ruler/ResizableMediaNodeViews";
import { CONTRACT_MM_TO_PX, getMediaMacroDefaultPx } from "@/lib/contracts/contractMacros";
import { A4_HEIGHT_PX, A4_PAGE_STEP_PX } from "@/lib/contracts/contractPdfExport";

export interface PaginationSpacerMeta {
  pos: number;
  nodeSize: number;
  marginTopPx: number;
}

export const paginationPluginKey = new PluginKey<DecorationSet>("contractPagination");

export const PaginationExtension = Extension.create({
  name: "contractPagination",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: paginationPluginKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, prev, _oldState, newState) {
            const spacers = tr.getMeta(paginationPluginKey) as PaginationSpacerMeta[] | undefined;
            if (Array.isArray(spacers)) {
              const decos: Decoration[] = [];
              for (const s of spacers) {
                if (s.pos >= 0 && s.pos + s.nodeSize <= newState.doc.content.size && s.marginTopPx > 0) {
                  decos.push(
                    Decoration.node(s.pos, s.pos + s.nodeSize, {
                      style: `margin-top: ${Math.round(s.marginTopPx)}px !important;`,
                      "data-page-start": "true",
                    })
                  );
                }
              }
              return DecorationSet.create(newState.doc, decos);
            }
            if (tr.docChanged) {
              return prev.map(tr.mapping, tr.doc);
            }
            return prev;
          },
        },
        props: {
          decorations(state) {
            return paginationPluginKey.getState(state) || DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

export function computeEditorPaginationSpacers(
  editor: any,
  a4Bounds: { bodyTopPx: number; bodyBottomPx: number }
): { spacers: PaginationSpacerMeta[]; totalPages: number } {
  const pmDom = editor?.view?.dom as HTMLElement | undefined;
  if (!pmDom || !editor?.state?.doc) return { spacers: [], totalPages: 1 };

  const children = Array.from(pmDom.children) as HTMLElement[];
  const doc = editor.state.doc;
  const spacers: PaginationSpacerMeta[] = [];
  let pageIdx = 0;
  let cursorY = a4Bounds.bodyTopPx;
  let forceBreakBefore = false;

  let childIdx = 0;
  doc.forEach((node: any, offset: number) => {
    const el = children[childIdx];
    childIdx += 1;
    if (!el) return;

    if (node.type.name === "pageBreak") {
      const pbH = el.offsetHeight || 22;
      cursorY += pbH + 6;
      forceBreakBefore = true;
      return;
    }

    const blockH = el.offsetHeight || 18;
    const naturalMb = parseFloat(getComputedStyle(el).marginBottom || "0") || 0;
    const naturalMtAttr = node.attrs?.marginTop ? parseFloat(String(node.attrs.marginTop)) || 0 : 0;
    const pageStartY = pageIdx * A4_PAGE_STEP_PX + a4Bounds.bodyTopPx;
    const pageLimitY = pageIdx * A4_PAGE_STEP_PX + A4_HEIGHT_PX - a4Bounds.bodyBottomPx;

    if (forceBreakBefore || (cursorY > pageStartY + 6 && cursorY + naturalMtAttr + blockH > pageLimitY)) {
      pageIdx += 1;
      const targetY = pageIdx * A4_PAGE_STEP_PX + a4Bounds.bodyTopPx;
      const extraMt = Math.max(2, Math.round(targetY - cursorY));
      spacers.push({ pos: offset, nodeSize: node.nodeSize, marginTopPx: extraMt });
      cursorY = targetY + blockH + naturalMb;
      forceBreakBefore = false;
    } else {
      cursorY += naturalMtAttr + blockH + naturalMb;
    }

    while (cursorY > pageIdx * A4_PAGE_STEP_PX + A4_HEIGHT_PX - a4Bounds.bodyBottomPx + 8) {
      pageIdx += 1;
    }
  });

  return { spacers, totalPages: Math.max(1, pageIdx + 1) };
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    fontSize: {
      setFontSize: (size: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
    paragraphSpacing: {
      setLineHeight: (lineHeight: string) => ReturnType;
      setTextIndent: (indent: string) => ReturnType;
      setIndentLeftCm: (cm: number) => ReturnType;
      setIndentRightCm: (cm: number) => ReturnType;
      setParagraphSpacing: (marginTop: string | null, marginBottom: string | null) => ReturnType;
      increaseIndent: () => ReturnType;
      decreaseIndent: () => ReturnType;
    };
    listStyleExtras: {
      setListMarkerStyle: (styleType: string) => ReturnType;
    };
    columnsBlock: {
      insertColumnsBlock: (cols: 2 | 3) => ReturnType;
    };
    tableCellExtras: {
      setCellBackground: (color: string | null) => ReturnType;
      setCellVerticalAlign: (valign: "top" | "middle" | "bottom") => ReturnType;
      setTableBorderless: (borderless: boolean) => ReturnType;
      setTableBorderStyle: (borderWidth: string, borderColor: string) => ReturnType;
    };
    pageBreak: {
      setPageBreak: () => ReturnType;
    };
    macroToken: {
      insertMacroToken: (macroKey: string, opts?: { widthMm?: number; heightMm?: number; widthPx?: number; heightPx?: number }) => ReturnType;
    };
  }
}

export const FontSizeExtension = Extension.create({
  name: "fontSize",
  addOptions() {
    return { types: ["textStyle"] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.style.fontSize || null,
            renderHTML: (attributes) => {
              if (!attributes.fontSize) return {};
              return { style: `font-size: ${attributes.fontSize}` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontSize:
        (fontSize: string) =>
        ({ chain }) =>
          chain().setMark("textStyle", { fontSize }).run(),
      unsetFontSize:
        () =>
        ({ chain }) =>
          chain().setMark("textStyle", { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

export const ParagraphSpacingExtension = Extension.create({
  name: "paragraphSpacing",
  addOptions() {
    return { types: ["paragraph", "heading", "blockquote"] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
          textIndent: {
            default: null,
            parseHTML: (el) => el.style.textIndent || null,
            renderHTML: (attrs) => (attrs.textIndent ? { style: `text-indent: ${attrs.textIndent}` } : {}),
          },
          marginTop: {
            default: null,
            parseHTML: (el) => el.style.marginTop || null,
            renderHTML: (attrs) => (attrs.marginTop ? { style: `margin-top: ${attrs.marginTop}` } : {}),
          },
          marginBottom: {
            default: null,
            parseHTML: (el) => el.style.marginBottom || null,
            renderHTML: (attrs) => (attrs.marginBottom ? { style: `margin-bottom: ${attrs.marginBottom}` } : {}),
          },
          indentLeftCm: {
            default: 0,
            parseHTML: (el) => {
              const attr = el.getAttribute("data-indent-left-cm");
              if (attr) return parseFloat(attr) || 0;
              const raw = el.style.paddingLeft || el.style.marginLeft || "";
              if (!raw) return 0;
              if (raw.endsWith("cm")) return parseFloat(raw) || 0;
              if (raw.endsWith("pt")) return Math.round(((parseFloat(raw) * 1.3333) / 37.795) * 10) / 10;
              if (raw.endsWith("in")) return Math.round((parseFloat(raw) * 2.54) * 10) / 10;
              const px = parseFloat(raw || "0");
              return px > 0 ? Math.round((px / 37.795) * 10) / 10 : 0;
            },
            renderHTML: (attrs) => {
              const cm = Number(attrs.indentLeftCm || 0);
              return cm > 0
                ? {
                    "data-indent-left-cm": String(cm),
                    style: `padding-left: ${cm}cm`,
                  }
                : {};
            },
          },
          indentRightCm: {
            default: 0,
            parseHTML: (el) => {
              const attr = el.getAttribute("data-indent-right-cm");
              if (attr) return parseFloat(attr) || 0;
              const pr = el.style.paddingRight || "";
              if (pr.endsWith("cm")) return parseFloat(pr) || 0;
              return 0;
            },
            renderHTML: (attrs) => {
              const cm = Number(attrs.indentRightCm || 0);
              return cm > 0
                ? {
                    "data-indent-right-cm": String(cm),
                    style: `padding-right: ${cm}cm`,
                  }
                : {};
            },
          },
        },
      },
    ];
  },
  addCommands() {
    const updateBlocksAttrs =
      (patch: Record<string, any>) =>
      ({ state, tr, dispatch }: any) => {
        const targetTypes = new Set(["paragraph", "heading", "blockquote"]);
        const { from, to, $from } = state.selection;
        let updated = 0;

        state.doc.nodesBetween(from, to, (node: any, pos: number) => {
          if (targetTypes.has(node.type.name)) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch });
            updated += 1;
            return false;
          }
          return true;
        });

        if (updated === 0) {
          for (let d = $from.depth; d >= 0; d--) {
            const anc = $from.node(d);
            if (targetTypes.has(anc.type.name)) {
              const pos = $from.before(d);
              tr.setNodeMarkup(pos, undefined, { ...anc.attrs, ...patch });
              updated += 1;
              break;
            }
          }
        }

        if (updated === 0) {
          state.doc.descendants((node: any, pos: number) => {
            if (updated > 0) return false;
            if (targetTypes.has(node.type.name)) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch });
              updated += 1;
              return false;
            }
            return true;
          });
        }

        if (updated > 0 && dispatch) dispatch(tr);
        return updated > 0;
      };

    return {
      setLineHeight: (lineHeight: string) => updateBlocksAttrs({ lineHeight }),
      setTextIndent: (textIndent: string) => updateBlocksAttrs({ textIndent }),
      setIndentLeftCm: (cm: number) => {
        const val = Math.max(0, Math.min(8, Math.round(cm * 100) / 100));
        return updateBlocksAttrs({ indentLeftCm: val });
      },
      setIndentRightCm: (cm: number) => {
        const val = Math.max(0, Math.min(8, Math.round(cm * 100) / 100));
        return updateBlocksAttrs({ indentRightCm: val });
      },
      setParagraphSpacing: (marginTop: string | null, marginBottom: string | null) =>
        updateBlocksAttrs({ marginTop, marginBottom }),
      increaseIndent:
        () =>
        ({ editor, ...rest }: any) => {
          const cur = Number(
            editor.getAttributes("paragraph").indentLeftCm ??
              editor.getAttributes("heading").indentLeftCm ??
              editor.getAttributes("blockquote").indentLeftCm ??
              0
          );
          const next = Math.min(8, Math.round((cur + 0.75) * 100) / 100);
          return updateBlocksAttrs({ indentLeftCm: next })({ editor, ...rest });
        },
      decreaseIndent:
        () =>
        ({ editor, ...rest }: any) => {
          const cur = Number(
            editor.getAttributes("paragraph").indentLeftCm ??
              editor.getAttributes("heading").indentLeftCm ??
              editor.getAttributes("blockquote").indentLeftCm ??
              0
          );
          const next = Math.max(0, Math.round((cur - 0.75) * 100) / 100);
          return updateBlocksAttrs({ indentLeftCm: next })({ editor, ...rest });
        },
    };
  },
});

export const ListStyleExtension = Extension.create({
  name: "listStyleExtras",
  addGlobalAttributes() {
    return [
      {
        types: ["bulletList", "orderedList"],
        attributes: {
          listStyleType: {
            default: null,
            parseHTML: (el) => el.style.listStyleType || null,
            renderHTML: (attrs) =>
              attrs.listStyleType ? { style: `list-style-type: ${attrs.listStyleType}` } : {},
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setListMarkerStyle:
        (listStyleType: string) =>
        ({ editor, commands }) => {
          if (editor.isActive("orderedList")) {
            return commands.updateAttributes("orderedList", { listStyleType });
          }
          if (editor.isActive("bulletList")) {
            return commands.updateAttributes("bulletList", { listStyleType });
          }
          return false;
        },
    };
  },
});

export const TableCellExtrasExtension = Extension.create({
  name: "tableCellExtras",
  addGlobalAttributes() {
    return [
      {
        types: ["tableCell", "tableHeader"],
        attributes: {
          backgroundColor: {
            default: null,
            parseHTML: (el) => el.style.backgroundColor || null,
            renderHTML: (attrs) =>
              attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {},
          },
          verticalAlign: {
            default: null,
            parseHTML: (el) => el.style.verticalAlign || null,
            renderHTML: (attrs) =>
              attrs.verticalAlign ? { style: `vertical-align: ${attrs.verticalAlign}` } : {},
          },
          cellBorderColor: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-border-color") || null,
            renderHTML: (attrs) =>
              attrs.cellBorderColor
                ? {
                    "data-border-color": attrs.cellBorderColor,
                    style: `border-color: ${attrs.cellBorderColor}`,
                  }
                : {},
          },
          cellBorderWidth: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-border-width") || null,
            renderHTML: (attrs) =>
              attrs.cellBorderWidth
                ? {
                    "data-border-width": attrs.cellBorderWidth,
                    style: `border-width: ${attrs.cellBorderWidth}`,
                  }
                : {},
          },
        },
      },
      {
        types: ["table"],
        attributes: {
          borderless: {
            default: false,
            parseHTML: (el) => el.style.border === "none" || el.getAttribute("data-borderless") === "true",
            renderHTML: (attrs) =>
              attrs.borderless
                ? { style: "width: 100%; border: none;", "data-borderless": "true" }
                : {},
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setCellBackground:
        (color: string | null) =>
        ({ commands }) =>
          commands.updateAttributes("tableCell", { backgroundColor: color }) ||
          commands.updateAttributes("tableHeader", { backgroundColor: color }),
      setCellVerticalAlign:
        (verticalAlign: "top" | "middle" | "bottom") =>
        ({ commands }) =>
          commands.updateAttributes("tableCell", { verticalAlign }) ||
          commands.updateAttributes("tableHeader", { verticalAlign }),
      setTableBorderless:
        (borderless: boolean) =>
        ({ commands }) =>
          commands.updateAttributes("table", { borderless }),
      setTableBorderStyle:
        (borderWidth: string, borderColor: string) =>
        ({ commands }) =>
          commands.updateAttributes("tableCell", {
            cellBorderWidth: borderWidth,
            cellBorderColor: borderColor,
          }) ||
          commands.updateAttributes("tableHeader", {
            cellBorderWidth: borderWidth,
            cellBorderColor: borderColor,
          }),
    };
  },
});

export const ColumnsBlockNode = Node.create({
  name: "columnsBlock",
  group: "block",
  content: "block+",
  addAttributes() {
    return {
      cols: {
        default: 2,
        parseHTML: (el) => Number(el.getAttribute("data-columns") || 2),
        renderHTML: (attrs) => ({
          "data-columns": String(attrs.cols || 2),
          style: `display: grid; grid-template-columns: repeat(${Number(attrs.cols || 2)}, minmax(0, 1fr)); gap: 16px; margin: 8pt 0;`,
        }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-columns]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },
  addCommands() {
    return {
      insertColumnsBlock:
        (cols: 2 | 3) =>
        ({ chain }) => {
          const children = Array.from({ length: cols }).map((_, idx) => ({
            type: "paragraph",
            content: [{ type: "text", text: `Колонка ${idx + 1}: введите текст...` }],
          }));
          return chain()
            .insertContent({
              type: this.name,
              attrs: { cols },
              content: children,
            })
            .run();
        },
    };
  },
});

export const PageBreakNode = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break="true"]' }];
  },
  renderHTML() {
    return [
      "div",
      {
        "data-page-break": "true",
        class: "contract-page-break",
        contenteditable: "false",
      },
      ["span", {}, "Разрыв страницы (новая страница A4)"],
    ];
  },
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ chain }) =>
          chain().insertContent({ type: this.name }).run(),
    };
  },
});

export const MacroTokenNode = Node.create({
  name: "macroToken",
  group: "inline",
  inline: true,
  atom: true,
  addStorage() {
    return {
      mediaUrls: {} as Record<string, string>,
    };
  },
  addAttributes() {
    return {
      macro: {
        default: "",
        parseHTML: (el) =>
          el.getAttribute("data-macro") ||
          el.textContent?.replace(/^\{\{|\}\}$/g, "").trim() ||
          "",
        renderHTML: (attrs) => ({ "data-macro": attrs.macro }),
      },
      widthPx: {
        default: null,
        parseHTML: (el) => {
          const v = el.getAttribute("data-width-px");
          return v ? Number(v) : null;
        },
        renderHTML: (attrs) => (attrs.widthPx ? { "data-width-px": String(attrs.widthPx) } : {}),
      },
      heightPx: {
        default: null,
        parseHTML: (el) => {
          const v = el.getAttribute("data-height-px");
          return v ? Number(v) : null;
        },
        renderHTML: (attrs) => (attrs.heightPx ? { "data-height-px": String(attrs.heightPx) } : {}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-macro]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const key = String(HTMLAttributes["data-macro"] || "");
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class: "contract-macro-chip",
        contenteditable: "false",
      }),
      `{{${key}}}`,
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MacroTokenNodeView);
  },
  addCommands() {
    return {
      insertMacroToken:
        (macroKey: string, opts?: { widthMm?: number; heightMm?: number; widthPx?: number; heightPx?: number }) =>
        ({ chain }) => {
          const def = getMediaMacroDefaultPx(macroKey);
          const isMedia =
            macroKey === "company.seal_img" ||
            macroKey === "company.signature_img" ||
            macroKey === "company.logo_img" ||
            macroKey === "candidate.signature_img";

          const widthPx =
            opts?.widthPx ||
            (opts?.widthMm ? Math.round(opts.widthMm * CONTRACT_MM_TO_PX) : isMedia ? def.widthPx : null);
          const heightPx =
            opts?.heightPx ||
            (opts?.heightMm ? Math.round(opts.heightMm * CONTRACT_MM_TO_PX) : isMedia ? def.heightPx : null);

          return chain()
            .insertContent({
              type: this.name,
              attrs: {
                macro: macroKey,
                widthPx,
                heightPx,
              },
            })
            .insertContent(" ")
            .run();
        },
    };
  },
});

export type ImageDisplayMode =
  | "inline"
  | "wrap-left"
  | "wrap-right"
  | "break-text"
  | "behind-text"
  | "in-front";

export function buildContractImageInlineStyle(attrs: {
  width?: string;
  height?: string;
  align?: string;
  displayMode?: string;
  posX?: number;
  posY?: number;
  opacity?: number;
  rotation?: number;
  marginMm?: number;
}): string {
  const w = attrs.width || "151px";
  const h = attrs.height && attrs.height !== "auto" ? attrs.height : "auto";
  const mode = (attrs.displayMode || "inline") as ImageDisplayMode;
  const align = attrs.align || "inline";
  const marginMm = Number.isFinite(Number(attrs.marginMm)) ? Math.max(0, Number(attrs.marginMm)) : 4;
  const marginPx = Math.round(marginMm * CONTRACT_MM_TO_PX);
  const posX = Math.round(Number(attrs.posX || 0));
  const posY = Math.round(Number(attrs.posY || 0));
  const opacity =
    typeof attrs.opacity === "number" && Number.isFinite(attrs.opacity)
      ? Math.max(0.1, Math.min(1, attrs.opacity))
      : 1;
  const rotation = Number.isFinite(Number(attrs.rotation)) ? Number(attrs.rotation) : 0;

  const parts: string[] = [
    `width: ${w}`,
    `height: ${h}`,
    "object-fit: contain",
    "background: transparent",
  ];

  if (opacity < 1) {
    parts.push(`opacity: ${opacity}`);
  }
  if (rotation !== 0) {
    parts.push(`transform: rotate(${rotation}deg)`);
    parts.push("transform-origin: center center");
  }

  if (mode === "wrap-left") {
    parts.push("float: left");
    parts.push(`margin: 2px ${marginPx}px ${Math.max(4, marginPx)}px 0`);
  } else if (mode === "wrap-right") {
    parts.push("float: right");
    parts.push(`margin: 2px 0 ${Math.max(4, marginPx)}px ${marginPx}px`);
  } else if (mode === "break-text") {
    parts.push("display: block");
    parts.push("clear: both");
    if (align === "center") {
      parts.push(`margin: ${marginPx}px auto`);
    } else if (align === "right") {
      parts.push(`margin: ${marginPx}px 0 ${marginPx}px auto`);
    } else {
      parts.push(`margin: ${marginPx}px auto ${marginPx}px 0`);
    }
  } else if (mode === "behind-text") {
    parts.push("position: absolute");
    parts.push(`left: ${posX}px`);
    parts.push(`top: ${posY}px`);
    parts.push("z-index: -1");
  } else if (mode === "in-front") {
    parts.push("position: absolute");
    parts.push(`left: ${posX}px`);
    parts.push(`top: ${posY}px`);
    parts.push("z-index: 25");
  } else {
    parts.push("display: inline-block");
    parts.push("vertical-align: middle");
    parts.push("margin: 0 4px");
  }

  return `${parts.join("; ")};`;
}

export const ContractImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: "151px",
        parseHTML: (el) => el.style.width || el.getAttribute("width") || "151px",
        renderHTML: () => ({}),
      },
      height: {
        default: "auto",
        parseHTML: (el) => el.style.height || el.getAttribute("height") || "auto",
        renderHTML: () => ({}),
      },
      align: {
        default: "inline",
        parseHTML: (el) => {
          const explicit = el.getAttribute("data-align");
          if (explicit) return explicit;
          const ml = el.style.marginLeft;
          const mr = el.style.marginRight;
          if (ml === "auto" && mr === "auto") return "center";
          if (ml === "auto") return "right";
          if (mr === "auto") return "left";
          return "inline";
        },
        renderHTML: (attrs) => ({ "data-align": attrs.align || "inline" }),
      },
      lockAspect: {
        default: true,
        parseHTML: (el) => el.getAttribute("data-lock-aspect") !== "false",
        renderHTML: (attrs) => ({ "data-lock-aspect": attrs.lockAspect === false ? "false" : "true" }),
      },
      displayMode: {
        default: "inline",
        parseHTML: (el) => {
          const explicit = el.getAttribute("data-display-mode");
          if (explicit) return explicit;
          if (el.style.float === "left") return "wrap-left";
          if (el.style.float === "right") return "wrap-right";
          if (el.style.position === "absolute") {
            const z = Number(el.style.zIndex || 0);
            return z < 0 ? "behind-text" : "in-front";
          }
          if (el.style.display === "block") return "break-text";
          return "inline";
        },
        renderHTML: (attrs) => ({ "data-display-mode": attrs.displayMode || "inline" }),
      },
      posX: {
        default: 0,
        parseHTML: (el) => {
          const explicit = el.getAttribute("data-pos-x");
          if (explicit !== null) return Number(explicit || 0);
          return parseFloat(el.style.left || "0") || 0;
        },
        renderHTML: (attrs) => ({ "data-pos-x": String(attrs.posX || 0) }),
      },
      posY: {
        default: 0,
        parseHTML: (el) => {
          const explicit = el.getAttribute("data-pos-y");
          if (explicit !== null) return Number(explicit || 0);
          return parseFloat(el.style.top || "0") || 0;
        },
        renderHTML: (attrs) => ({ "data-pos-y": String(attrs.posY || 0) }),
      },
      opacity: {
        default: 1,
        parseHTML: (el) => {
          const d = el.getAttribute("data-opacity") || el.style.opacity;
          const v = d ? parseFloat(d) : 1;
          return Number.isFinite(v) ? Math.max(0.1, Math.min(1, v)) : 1;
        },
        renderHTML: (attrs) => ({ "data-opacity": String(attrs.opacity ?? 1) }),
      },
      rotation: {
        default: 0,
        parseHTML: (el) => {
          const d = el.getAttribute("data-rotation");
          if (d) {
            const v = parseFloat(d);
            return Number.isFinite(v) ? v : 0;
          }
          const tf = el.style.transform || "";
          const rm = tf.match(/rotate\(\s*(-?\d+(?:\.\d+)?)deg\s*\)/i);
          return rm ? parseFloat(rm[1]) || 0 : 0;
        },
        renderHTML: (attrs) => ({ "data-rotation": String(attrs.rotation ?? 0) }),
      },
      marginMm: {
        default: 4,
        parseHTML: (el) => {
          const d = el.getAttribute("data-margin-mm");
          const v = d ? parseFloat(d) : 4;
          return Number.isFinite(v) ? v : 4;
        },
        renderHTML: (attrs) => ({ "data-margin-mm": String(attrs.marginMm ?? 4) }),
      },
    };
  },
  renderHTML({ HTMLAttributes, node }) {
    const style = buildContractImageInlineStyle(node.attrs as any);
    return [
      "img",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        style,
      }),
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageNodeView);
  },
});

export const ContractUiStorageExtension = Extension.create({
  name: "contractUi",
  addStorage() {
    return {
      onEditMacro: null as null | ((payload: { pos: number; macro: string; widthPx: number | null; heightPx: number | null }) => void),
      onEditImage: null as null | ((payload: { pos: number; attrs: Record<string, any> }) => void),
      onOpenCommentsWithQuote: null as null | (() => void),
      onOpenMacrosModal: null as null | (() => void),
    };
  },
});

export function createContractEditorExtensions(params: {
  ydoc: any;
  collabProvider: any;
  userName: string;
  userColor: string;
}) {
  return [
    StarterKit.configure({
      undoRedo: false,
      link: { openOnClick: false },
      underline: {},
    }),
    Collaboration.configure({ document: params.ydoc, field: "default" }),
    CollaborationCaret.configure({
      provider: params.collabProvider,
      user: { name: params.userName, color: params.userColor },
      render: (user) => {
        const cursor = document.createElement("span");
        cursor.className = "collaboration-carets__caret";
        cursor.style.borderColor = user.color || "#E7C768";
        if (user.name) cursor.setAttribute("data-caret-user", String(user.name));
        const label = document.createElement("div");
        label.className = "collaboration-carets__label";
        label.style.backgroundColor = user.color || "#E7C768";
        label.textContent = String(user.name || "Коллега");
        cursor.appendChild(label);
        return cursor;
      },
      selectionRender: (user) => ({
        nodeName: "span",
        class: "collaboration-carets__selection",
        style: `background-color: ${(user.color || "#E7C768")}2b;`,
        "data-user": String(user.name || ""),
      }),
    }),
    TextStyle,
    Color,
    FontFamily,
    FontSizeExtension,
    ParagraphSpacingExtension,
    ListStyleExtension,
    ColumnsBlockNode,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ["heading", "paragraph", "blockquote"] }),
    Subscript,
    Superscript,
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    TableCellExtrasExtension,
    TaskList,
    TaskItem.configure({ nested: true }),
    ContractImageExtension,
    PageBreakNode,
    PaginationExtension,
    MacroTokenNode,
    ContractUiStorageExtension,
    CharacterCount,
    Placeholder.configure({
      placeholder: "Начните вводить текст договора или импортируйте DOC/DOCX/Google Документ...",
    }),
  ];
}
