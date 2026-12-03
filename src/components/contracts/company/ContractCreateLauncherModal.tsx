import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FilePlus2, FileText, FileUp, Link2, Loader2, Sparkles, X } from "lucide-react";
import {
  CONTRACT_TYPES,
  ContractTemplate,
  ContractTypeKey,
  buildDefaultStarterContractHtml,
} from "@/lib/contracts/contractMacros";
import { getAuthHeaders } from "@/lib/dbClient";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

interface ContractCreateLauncherModalProps {
  isOpen: boolean;
  initialFocus?: "template" | "import";
  onClose: () => void;
  companyId: string;
  projectId?: string | null;
  defaultRequisiteId: string | null;
  onLaunchEditor: (draftTemplate: ContractTemplate) => void;
}

export default function ContractCreateLauncherModal({
  isOpen,
  initialFocus = "template",
  onClose,
  companyId,
  projectId,
  defaultRequisiteId,
  onLaunchEditor,
}: ContractCreateLauncherModalProps) {
  const [selectedType, setSelectedType] = useState<ContractTypeKey>("self_employed");
  const [blankMode, setBlankMode] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>("");
  const [gdocsUrl, setGdocsUrl] = useState<string>("");
  const [importing, setImporting] = useState<boolean>(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrMsg(null);
    setImporting(false);
    setGdocsUrl("");
    setCustomTitle("");
    setBlankMode(false);
  }, [isOpen]);

  if (!isOpen || typeof document === "undefined") return null;

  const makeDraft = (params: {
    title: string;
    contractType?: ContractTypeKey;
    html: string;
    headerHtml?: string;
    footerHtml?: string;
    pageSettings?: any;
  }): ContractTemplate => ({
    id: "",
    public_id: "Новый",
    company_id: companyId,
    project_id: projectId ?? null,
    requisite_id: defaultRequisiteId,
    contract_type: params.contractType || selectedType,
    title: params.title,
    description: "",
    content_json: "",
    content_html: params.html,
    header_html: params.headerHtml || "",
    footer_html: params.footerHtml || "",
    page_settings_json: params.pageSettings ? JSON.stringify(params.pageSettings) : "",
    available_for_candidates: true,
    require_on_certificate: false,
    status: "active",
    version: 1,
  });

  const handleStartFromTemplate = () => {
    const typeMeta = CONTRACT_TYPES.find((c) => c.key === selectedType);
    const title = customTitle.trim() || (blankMode ? "Новый договор (чистый лист)" : typeMeta?.label || "Договор");
    const html = blankMode ? "<p></p>" : buildDefaultStarterContractHtml(selectedType);
    onLaunchEditor(makeDraft({ title, contractType: selectedType, html }));
    onClose();
  };

  const handleFileImport = async (file: File | null) => {
    if (!file) return;
    setErrMsg(null);
    setImporting(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Не удалось прочитать выбранный файл"));
        reader.readAsDataURL(file);
      });
      const res = await fetch(`/api/companies/${encodeURIComponent(companyId)}/contracts/import-file`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ base64, filename: file.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Ошибка импорта документа");

      const baseTitle = file.name.replace(/\.[^.]+$/, "").trim() || "Импортированный договор";
      onLaunchEditor(
        makeDraft({
          title: customTitle.trim() || baseTitle,
          html: data.html || "<p></p>",
          headerHtml: data.headerHtml,
          footerHtml: data.footerHtml,
          pageSettings: data.pageSettings,
        })
      );
      onClose();
    } catch (e: any) {
      setErrMsg(e?.message || "Не удалось импортировать файл");
    } finally {
      setImporting(false);
    }
  };

  const handleGoogleDocsImport = async () => {
    if (!gdocsUrl.trim()) return;
    setErrMsg(null);
    setImporting(true);
    try {
      const res = await fetch(`/api/companies/${encodeURIComponent(companyId)}/contracts/import-gdocs`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ url: gdocsUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось загрузить документ по ссылке");

      onLaunchEditor(
        makeDraft({
          title: customTitle.trim() || data.title || "Договор из Google Документов",
          html: data.html || "<p></p>",
          headerHtml: data.headerHtml,
          footerHtml: data.footerHtml,
          pageSettings: data.pageSettings,
        })
      );
      onClose();
    } catch (e: any) {
      setErrMsg(e?.message || "Ошибка импорта Google Документа");
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2600] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto custom-gold-scrollbar bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/70 rounded-3xl p-5 sm:p-6 space-y-5 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/15">
          <div>
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 flex-wrap">
              <FilePlus2 className="w-5 h-5 text-[#E7C768]" />
              <span>Создание или импорт нового договора</span>
              <ContractHelpTrigger topicKey="launcher.main" variant="section" />
            </h3>
            <p className="text-[14px] text-white/85">
              Загрузите готовый договор с компьютера, вставьте ссылку на Google Документ или выберите готовый юридический шаблон.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-[14px] font-semibold flex items-center gap-1.5">
            <span>Название нового договора (необязательно)</span>
            <ContractHelpTrigger topicKey="launcher.title" />
          </label>
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Например: Договор ГПХ с менеджером по продажам"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Блок 1: Импорт с устройства или по ссылке Google Docs */}
          <div
            className={`p-4 rounded-2xl bg-[#0F273D]/60 border space-y-4 ${
              initialFocus === "import" ? "border-[#E7C768]" : "border-white/20"
            }`}
          >
            <div className="text-[15px] font-bold text-[#F4EE8E] flex items-center gap-2">
              <FileUp className="w-4 h-4 text-[#E7C768]" />
              <span>Импортировать готовый документ</span>
            </div>

            <div className="p-3.5 rounded-2xl border border-dashed border-[#E7C768]/65 space-y-2">
              <div className="text-[14px] font-semibold flex items-center gap-1.5">
                <span>1. Загрузить файл с компьютера</span>
                <ContractHelpTrigger topicKey="launcher.file" />
              </div>
              <div className="text-[14px] text-white/80">
                Поддерживаются форматы .doc, .docx, .rtf, .txt и .html — текст и структура сразу откроются в редакторе.
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".doc,.docx,.rtf,.txt,.html,.htm,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/rtf,text/rtf,text/plain,text/html"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = "";
                  handleFileImport(f);
                }}
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
                <span>Выбрать файл DOC / DOCX / RTF / TXT / HTML</span>
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-white/15">
              <label className="text-[14px] font-semibold flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-[#E7C768]" />
                <span>2. Импорт по ссылке из Google Документов</span>
                <ContractHelpTrigger topicKey="launcher.gdocs" />
              </label>
              <input
                type="url"
                value={gdocsUrl}
                onChange={(e) => setGdocsUrl(e.target.value)}
                placeholder="https://docs.google.com/document/d/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
              />
              <button
                type="button"
                disabled={importing || !gdocsUrl.trim()}
                onClick={handleGoogleDocsImport}
                className="w-full py-2.5 px-4 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-bold flex items-center justify-center gap-2 hover:bg-white/5 disabled:opacity-50 cursor-pointer"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                <span>Загрузить Google Документ в редактор</span>
              </button>
            </div>
          </div>

          {/* Блок 2: Создать по шаблону или чистый лист */}
          <div className="p-4 rounded-2xl bg-[#0F273D]/60 border border-white/20 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="text-[15px] font-bold text-[#F4EE8E] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E7C768]" />
                <span>Создать из готового шаблона или с нуля</span>
                <ContractHelpTrigger topicKey="doc.type" />
              </div>

              <div className="grid grid-cols-1 gap-2 max-h-[260px] overflow-y-auto custom-gold-scrollbar pr-1">
                {CONTRACT_TYPES.map((ct) => {
                  const active = !blankMode && selectedType === ct.key;
                  return (
                    <button
                      key={ct.key}
                      type="button"
                      onClick={() => {
                        setBlankMode(false);
                        setSelectedType(ct.key);
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        active ? "border-[#E7C768] bg-[#E7C768]/15" : "border-white/20 hover:border-white/45"
                      }`}
                    >
                      <div className="text-[14px] font-bold text-white flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[#E7C768] shrink-0" />
                        <span>{ct.label}</span>
                      </div>
                      <div className="text-[14px] text-white/75 mt-0.5">{ct.description}</div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setBlankMode(true)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    blankMode ? "border-[#E7C768] bg-[#E7C768]/15" : "border-white/20 hover:border-white/45"
                  }`}
                >
                  <div className="text-[14px] font-bold text-white">Пустой лист формата А4</div>
                  <div className="text-[14px] text-white/75 mt-0.5">
                    Чистый документ без предзаполненного текста для составления с нуля.
                  </div>
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={importing}
              onClick={handleStartFromTemplate}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{blankMode ? "Открыть чистый лист А4" : "Создать по выбранному шаблону"}</span>
            </button>
          </div>
        </div>

        {errMsg && (
          <div className="p-3 rounded-2xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold">
            {errMsg}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
