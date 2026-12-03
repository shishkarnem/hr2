import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Clock, History, Loader2, RotateCcw, Save, X } from "lucide-react";
import { ContractVersionSnapshot } from "@/lib/contracts/contractMacros";
import { getAuthHeaders } from "@/lib/dbClient";

interface VersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  templateId?: string;
  currentHtml: string;
  currentHeaderHtml: string;
  currentFooterHtml: string;
  currentCanvasJson: string;
  onRestored: (restoredHtml: string, restoredHeader: string, restoredFooter: string, restoredCanvasJson: string, updatedTpl: any) => void;
}

export default function VersionHistoryModal({
  isOpen,
  onClose,
  companyId,
  templateId,
  currentHtml,
  currentHeaderHtml,
  currentFooterHtml,
  currentCanvasJson,
  onRestored,
}: VersionHistoryModalProps) {
  const [versions, setVersions] = useState<ContractVersionSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingSnap, setSavingSnap] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const loadVersions = async () => {
    if (!templateId) return;
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/templates/${encodeURIComponent(templateId)}/versions`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось загрузить историю");
      setVersions(data.versions || []);
    } catch (e: any) {
      setErr(e?.message || "Ошибка загрузки версий");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && templateId) {
      loadVersions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, templateId]);

  if (!isOpen || typeof document === "undefined") return null;

  const handleCreateSnapshot = async () => {
    if (!templateId) return;
    setSavingSnap(true);
    setErr(null);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/templates/${encodeURIComponent(templateId)}/versions`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            note: note.trim() || "Контрольная точка",
            content_html: currentHtml,
            header_html: currentHeaderHtml,
            footer_html: currentFooterHtml,
            canvas_json: currentCanvasJson,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Ошибка сохранения снимка");
      setNote("");
      await loadVersions();
    } catch (e: any) {
      setErr(e?.message || "Не удалось создать снимок");
    } finally {
      setSavingSnap(false);
    }
  };

  const handleRestore = async (ver: ContractVersionSnapshot) => {
    if (!templateId) return;
    setRestoringId(ver.id);
    setErr(null);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/templates/${encodeURIComponent(templateId)}/versions/${encodeURIComponent(ver.id)}/restore`,
        { method: "POST", headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось восстановить версию");
      onRestored(
        ver.content_html,
        ver.header_html || "",
        ver.footer_html || "",
        ver.canvas_json || "[]",
        data.template
      );
      onClose();
    } catch (e: any) {
      setErr(e?.message || "Ошибка отката версии");
    } finally {
      setRestoringId(null);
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
            <History className="w-5 h-5 text-[#E7C768]" />
            <span>История версий и снимки документа</span>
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
            Сначала сохраните новый договор в базу данных, чтобы появилась история версий и возможность отката.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Название контрольной точки (например: Перед правкой юриста)..."
                className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
              />
              <button
                type="button"
                disabled={savingSnap}
                onClick={handleCreateSnapshot}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {savingSnap ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Создать снимок</span>
              </button>
            </div>

            {err && (
              <div className="p-3 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px]">
                {err}
              </div>
            )}

            <div className="flex-1 overflow-y-auto custom-gold-scrollbar space-y-2.5 pr-1">
              {loading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-[14px]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#E7C768]" />
                  <span>Загрузка версий...</span>
                </div>
              ) : versions.length === 0 ? (
                <div className="p-6 rounded-2xl border border-white/20 text-center text-[14px] text-white/80">
                  История снимков пока пуста. Каждое сохранение в базу данных автоматически создаёт версию.
                </div>
              ) : (
                versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-3.5 rounded-2xl border border-white/20 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[14px]">
                        <span className="px-2 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] font-mono font-bold">
                          v{ver.version}
                        </span>
                        <span className="font-bold text-white">{ver.note || "Сохранение"}</span>
                      </div>
                      <div className="text-[14px] text-white/80 flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-[#E7C768]" />
                        <span>{new Date(ver.created_at).toLocaleString("ru-RU")}</span>
                        <span>•</span>
                        <span>{ver.author_name || "Команда"}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={restoringId === ver.id}
                      onClick={() => handleRestore(ver)}
                      className="px-3.5 py-2 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold flex items-center gap-1.5 hover:bg-white/5 cursor-pointer"
                    >
                      {restoringId === ver.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RotateCcw className="w-4 h-4" />
                      )}
                      <span>Восстановить</span>
                    </button>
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
