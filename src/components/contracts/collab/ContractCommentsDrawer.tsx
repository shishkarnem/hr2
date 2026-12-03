import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, MessageSquare, RotateCcw, Send, Trash2, X } from "lucide-react";
import { ContractCommentItem } from "@/lib/contracts/contractMacros";
import { getAuthHeaders } from "@/lib/dbClient";

interface ContractCommentsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  templateId?: string;
  selectedQuote: string;
  refreshSignal: number;
  onCommentsMutated: () => void;
  onOpenCountChanged?: (count: number) => void;
}

export default function ContractCommentsDrawer({
  isOpen,
  onClose,
  companyId,
  templateId,
  selectedQuote,
  refreshSignal,
  onCommentsMutated,
  onOpenCountChanged,
}: ContractCommentsDrawerProps) {
  const [comments, setComments] = useState<ContractCommentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadComments = async () => {
    if (!templateId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/templates/${encodeURIComponent(templateId)}/comments`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.comments)) {
        setComments(data.comments);
        onOpenCountChanged?.(data.comments.filter((c: ContractCommentItem) => c.status !== "resolved").length);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (templateId) loadComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, refreshSignal, isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateId || !text.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/templates/${encodeURIComponent(templateId)}/comments`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            quote: selectedQuote,
            text: text.trim(),
          }),
        }
      );
      if (res.ok) {
        setText("");
        await loadComments();
        onCommentsMutated();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (c: ContractCommentItem) => {
    const nextStatus = c.status === "resolved" ? "open" : "resolved";
    const res = await fetch(
      `/api/companies/${encodeURIComponent(companyId)}/contracts/comments/${encodeURIComponent(c.id)}`,
      {
        method: "PATCH",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      }
    );
    if (res.ok) {
      await loadComments();
      onCommentsMutated();
    }
  };

  const handleDelete = async (commentId: string) => {
    const res = await fetch(
      `/api/companies/${encodeURIComponent(companyId)}/contracts/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (res.ok) {
      await loadComments();
      onCommentsMutated();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/20">
          <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#E7C768]" />
            <span>Комментарии команды к договору</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!templateId ? (
          <div className="p-6 rounded-2xl border border-white/20 text-center text-[14px]">
            Сначала сохраните новый договор в базу данных, чтобы оставлять командные комментарии и обсуждения.
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-2.5 p-3.5 rounded-2xl border border-white/20">
              {selectedQuote && (
                <div className="px-3 py-1.5 rounded-xl border-l-2 border-[#E7C768] text-[14px] text-[#F4EE8E] italic">
                  Выделенный фрагмент: «{selectedQuote}»
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Написать комментарий или замечание коллегам (@имя)..."
                  className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
                />
                <button
                  type="submit"
                  disabled={submitting || !text.trim()}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Отправить</span>
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto custom-gold-scrollbar space-y-2.5 pr-1">
              {loading ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-[#E7C768]" />
                </div>
              ) : comments.length === 0 ? (
                <div className="p-6 rounded-2xl border border-white/20 text-center text-[14px] text-white/80">
                  Комментариев пока нет. Выделите текст в договоре и оставьте первую заметку для команды.
                </div>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className={`p-3.5 rounded-2xl border space-y-1.5 ${
                      c.status === "resolved" ? "border-white/15 opacity-70" : "border-[#E7C768]/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                      <div className="font-bold text-[#F4EE8E]">{c.author_name}</div>
                      <div className="text-white/75">{new Date(c.created_at).toLocaleString("ru-RU")}</div>
                    </div>
                    {c.quote && (
                      <div className="px-2.5 py-1 rounded-lg border border-white/15 text-[14px] text-white/85 italic">
                        «{c.quote}»
                      </div>
                    )}
                    <div className="text-[14px] text-white">{c.text}</div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        className="px-2.5 py-1 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] flex items-center gap-1 cursor-pointer"
                      >
                        {c.status === "resolved" ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5 text-[#E7C768]" />
                            <span>Открыть снова</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#E7C768]" />
                            <span>Решено</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className="p-1.5 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                        title="Удалить комментарий"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
