import React, { useRef } from "react";
import { createPortal } from "react-dom";
import { FileUp, Link2, Loader2, X } from "lucide-react";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

interface ContractImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  importMode: "replace" | "append";
  onChangeImportMode: (mode: "replace" | "append") => void;
  importUrl: string;
  onChangeImportUrl: (url: string) => void;
  importing: boolean;
  onImportFile: (file: File | null) => void;
  onImportGoogleDocs: () => void;
}

export default function ContractImportModal({
  isOpen,
  onClose,
  importMode,
  onChangeImportMode,
  importUrl,
  onChangeImportUrl,
  importing,
  onImportFile,
  onImportGoogleDocs,
}: ContractImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-4 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/15">
          <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 flex-wrap">
            <FileUp className="w-5 h-5 text-[#E7C768]" />
            <span>Импорт документа в редактор</span>
            <ContractHelpTrigger topicKey="launcher.main" variant="section" />
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/20 text-white hover:border-[#E7C768] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Режим вставки</span>
            <ContractHelpTrigger topicKey="import.mode" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeImportMode("replace")}
              className={`px-3 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
                importMode === "replace"
                  ? "border-[#E7C768] bg-[#E7C768]/15 text-[#F4EE8E]"
                  : "border-white/20 bg-[#0F273D]/55 text-white"
              }`}
            >
              Заменить документ
            </button>
            <button
              type="button"
              onClick={() => onChangeImportMode("append")}
              className={`px-3 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
                importMode === "append"
                  ? "border-[#E7C768] bg-[#E7C768]/15 text-[#F4EE8E]"
                  : "border-white/20 bg-[#0F273D]/55 text-white"
              }`}
            >
              Вставить в позицию курсора
            </button>
          </div>
        </div>

        <div className="space-y-2 p-4 rounded-2xl bg-[#0F273D]/55 border border-dashed border-[#E7C768]/60">
          <div className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Загрузить файл .doc, .docx, .rtf, .txt или .html</span>
            <ContractHelpTrigger topicKey="launcher.file" />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".doc,.docx,.rtf,.txt,.html,.htm,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/rtf,text/rtf,text/plain,text/html"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              e.target.value = "";
              onImportFile(f);
            }}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
            <span>Выбрать файл DOC / DOCX / RTF / TXT / HTML</span>
          </button>
        </div>

        <div className="space-y-2 pt-2 border-t border-white/15">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-[#E7C768]" />
            <span>Или ссылка на Google Документ (с открытым доступом)</span>
            <ContractHelpTrigger topicKey="launcher.gdocs" />
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={importUrl}
              onChange={(e) => onChangeImportUrl(e.target.value)}
              placeholder="https://docs.google.com/document/d/..."
              className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-sm outline-none focus:border-[#E7C768]"
            />
            <button
              type="button"
              disabled={importing || !importUrl.trim()}
              onClick={onImportGoogleDocs}
              className="px-4 py-2.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              Импортировать
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
