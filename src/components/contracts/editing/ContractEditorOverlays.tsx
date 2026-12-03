import React, { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { CompanyRequisite } from "@/lib/contracts/contractMacros";
import TextSelectionFloatingBar from "./TextSelectionFloatingBar";
import MacroTokenEditModal, { MacroTokenEditPayload } from "./MacroTokenEditModal";
import ImageEditModal, { ImageEditPayload } from "./ImageEditModal";

interface ContractEditorOverlaysProps {
  editor: Editor | null;
  activeRequisite: CompanyRequisite | null;
  company: { id: string; name?: string; logo_url?: string };
  disabled?: boolean;
  onOpenComments: () => void;
  onOpenMacros: () => void;
  onShowToast: (msg: string) => void;
}

export default function ContractEditorOverlays({
  editor,
  activeRequisite,
  company,
  disabled = false,
  onOpenComments,
  onOpenMacros,
  onShowToast,
}: ContractEditorOverlaysProps) {
  const [macroPayload, setMacroPayload] = useState<MacroTokenEditPayload | null>(null);
  const [imagePayload, setImagePayload] = useState<ImageEditPayload | null>(null);

  useEffect(() => {
    if (!editor) return;
    const storage = (editor.storage as any).contractUi;
    if (!storage) return;

    storage.onEditMacro = (payload: MacroTokenEditPayload) => {
      setMacroPayload(payload);
    };
    storage.onEditImage = (payload: ImageEditPayload) => {
      setImagePayload(payload);
    };
    storage.onOpenCommentsWithQuote = onOpenComments;
    storage.onOpenMacrosModal = onOpenMacros;

    return () => {
      storage.onEditMacro = null;
      storage.onEditImage = null;
      storage.onOpenCommentsWithQuote = null;
      storage.onOpenMacrosModal = null;
    };
  }, [editor, onOpenComments, onOpenMacros]);

  const handleSaveMacro = (next: {
    pos: number;
    macro: string;
    widthPx: number | null;
    heightPx: number | null;
  }) => {
    if (!editor) return;
    const { state, view } = editor;
    const node = state.doc.nodeAt(next.pos);
    if (!node || node.type.name !== "macroToken") return;
    const tr = state.tr.setNodeMarkup(next.pos, undefined, {
      ...node.attrs,
      macro: next.macro,
      widthPx: next.widthPx,
      heightPx: next.heightPx,
    });
    view.dispatch(tr);
    onShowToast(`Макрос {{${next.macro}}} обновлён`);
  };

  const handleDeleteNodeAt = (pos: number, label: string) => {
    if (!editor) return;
    const { state, view } = editor;
    const node = state.doc.nodeAt(pos);
    if (!node) return;
    const tr = state.tr.delete(pos, pos + node.nodeSize);
    view.dispatch(tr);
    onShowToast(`${label} удалён из документа`);
  };

  const handleSaveImage = (pos: number, nextAttrs: Record<string, any>) => {
    if (!editor) return;
    const { state, view } = editor;
    const node = state.doc.nodeAt(pos);
    if (!node || node.type.name !== "image") return;
    const tr = state.tr.setNodeMarkup(pos, undefined, {
      ...node.attrs,
      ...nextAttrs,
    });
    view.dispatch(tr);
    onShowToast("Настройки изображения применены");
  };

  return (
    <>
      <TextSelectionFloatingBar
        editor={editor}
        disabled={disabled || Boolean(macroPayload) || Boolean(imagePayload)}
        onOpenComments={onOpenComments}
        onOpenMacros={onOpenMacros}
      />

      <MacroTokenEditModal
        payload={macroPayload}
        activeRequisite={activeRequisite}
        company={company}
        onClose={() => setMacroPayload(null)}
        onSave={handleSaveMacro}
        onDelete={(pos) => handleDeleteNodeAt(pos, "Макрос")}
      />

      <ImageEditModal
        payload={imagePayload}
        onClose={() => setImagePayload(null)}
        onSave={handleSaveImage}
        onDelete={(pos) => handleDeleteNodeAt(pos, "Изображение")}
      />
    </>
  );
}
