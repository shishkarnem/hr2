import React from "react";
import type { Editor } from "@tiptap/react";
import { ListTree, X } from "lucide-react";

export interface OutlineHeadingItem {
  level: number;
  text: string;
  pos: number;
}

interface ContractOutlinePanelProps {
  isOpen: boolean;
  onClose: () => void;
  editor: Editor | null;
}

export function extractOutlineHeadings(editor: Editor | null): OutlineHeadingItem[] {
  if (!editor) return [];
  const items: OutlineHeadingItem[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") {
      const txt = node.textContent.trim();
      if (txt) {
        items.push({
          level: Number(node.attrs.level || 1),
          text: txt,
          pos,
        });
      }
    }
  });
  return items;
}

export default function ContractOutlinePanel({
  isOpen,
  onClose,
  editor,
}: ContractOutlinePanelProps) {
  if (!isOpen) return null;

  const items = extractOutlineHeadings(editor);

  return (
    <div className="contract-no-print w-full lg:w-64 shrink-0 rounded-2xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/60 p-3.5 text-white shadow-xl space-y-2.5 self-start">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
        <div className="text-[14px] font-bold text-[#F4EE8E] flex items-center gap-1.5">
          <ListTree className="w-4 h-4 text-[#E7C768]" />
          <span>Структура документа</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg border border-white/20 hover:border-[#E7C768] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {items.length === 0 ? (
        <div className="text-[14px] text-white/80 py-3">
          Добавьте «Заголовок 1 / 2 / 3» в тексте, чтобы здесь появилось оглавление договора.
        </div>
      ) : (
        <div className="space-y-1 max-h-[60vh] overflow-y-auto custom-gold-scrollbar pr-1">
          {items.map((item, idx) => (
            <button
              key={`${item.pos}-${idx}`}
              type="button"
              onClick={() => {
                if (!editor) return;
                editor.chain().focus().setTextSelection(item.pos + 1).scrollIntoView().run();
              }}
              style={{ paddingLeft: `${(item.level - 1) * 12 + 10}px` }}
              className="w-full text-left py-1.5 pr-2 rounded-xl border border-transparent hover:border-[#E7C768]/60 hover:bg-white/10 text-[14px] text-white transition cursor-pointer truncate"
              title={item.text}
            >
              {item.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
