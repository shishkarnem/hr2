import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  FileText,
  FileUp,
  Loader2,
  ScrollText,
  Trash2,
} from "lucide-react";
import {
  CONTRACT_TYPES,
  CompanyRequisite,
  ContractSignatureAsset,
  ContractTemplate,
  buildDefaultStarterContractHtml,
} from "@/lib/contracts/contractMacros";
import { sanitizeContractHtml } from "@/lib/contracts/contractSanitizer";
import { getAuthHeaders } from "@/lib/dbClient";
import ContractDocsEditor from "../ContractDocsEditor";
import CompanyRequisitesPanel from "../CompanyRequisitesPanel";
import ContractCreateLauncherModal from "./ContractCreateLauncherModal";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";

interface CompanyContractsWorkspaceProps {
  companyId: string;
  projectId?: string;
  vacancyTitle?: string;
  employerId: string;
  employerName?: string;
  embeddedInOnboarding?: boolean;
  onBack?: () => void;
  onOpenRequisitesSettings?: () => void;
  onEditorOpenChange?: (isOpen: boolean) => void;
}

const STATUS_LABELS: Record<string, string> = {
  active: "Активен",
  draft: "Черновик",
  archived: "Архив",
  signed_by_candidate: "Подписан кандидатом",
  verified: "Проверен",
  needs_revision: "Требует уточнения",
  pending: "Ожидает подписания",
};

export default function CompanyContractsWorkspace({
  companyId,
  projectId,
  vacancyTitle,
  employerId,
  employerName,
  embeddedInOnboarding = false,
  onBack,
  onOpenRequisitesSettings,
  onEditorOpenChange,
}: CompanyContractsWorkspaceProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [company, setCompany] = useState<any>({ id: companyId });
  const [requisites, setRequisites] = useState<CompanyRequisite[]>([]);
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [signatures, setSignatures] = useState<ContractSignatureAsset[]>([]);
  const [signedContracts, setSignedContracts] = useState<any[]>([]);

  const [section, setSection] = useState<"templates" | "requisites" | "signed">("templates");
  const [editingTemplate, setEditingTemplate] = useState<ContractTemplate | null>(null);
  const [launcherOpen, setLauncherOpen] = useState<boolean>(false);
  const [launcherFocus, setLauncherFocus] = useState<"template" | "import">("template");
  const [previewSignedId, setPreviewSignedId] = useState<string | null>(null);
  const [statusCommentMap, setStatusCommentMap] = useState<Record<string, string>>({});

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/workspace${qs}`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось загрузить договоры компании");
      setCompany(data.company || { id: companyId });
      setRequisites(data.requisites || []);
      setTemplates(data.templates || []);
      setSignatures(data.signatures || []);
      setSignedContracts(data.signedContracts || []);
    } catch (err: any) {
      setError(err?.message || "Ошибка загрузки договоров");
    } finally {
      setLoading(false);
    }
  }, [companyId, projectId]);

  useEffect(() => {
    setEditingTemplate(null);
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    onEditorOpenChange?.(Boolean(editingTemplate));
  }, [editingTemplate, onEditorOpenChange]);

  const handleDuplicateTemplate = async (tpl: ContractTemplate) => {
    const res = await fetch(`/api/companies/${encodeURIComponent(company.id || companyId)}/contracts/templates`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        title: `${tpl.title} (копия)`,
        project_id: projectId ?? tpl.project_id ?? null,
        contract_type: tpl.contract_type,
        requisite_id: tpl.requisite_id,
        content_json: tpl.content_json,
        content_html: tpl.content_html,
        header_html: tpl.header_html,
        footer_html: tpl.footer_html,
        page_settings_json: tpl.page_settings_json,
        available_for_candidates: tpl.available_for_candidates,
        require_on_certificate: tpl.require_on_certificate,
        status: "draft",
      }),
    });
    if (res.ok) await loadWorkspace();
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const res = await fetch(
      `/api/companies/${encodeURIComponent(company.id || companyId)}/contracts/templates/${encodeURIComponent(tplId)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (res.ok) await loadWorkspace();
  };

  const handleDeleteSignature = async (sigId: string) => {
    const res = await fetch(
      `/api/companies/${encodeURIComponent(company.id || companyId)}/contracts/signatures/${encodeURIComponent(sigId)}`,
      { method: "DELETE", headers: getAuthHeaders() }
    );
    if (res.ok) {
      setSignatures((prev) => prev.filter((s) => s.id !== sigId));
    }
  };

  const handleUpdateSignedStatus = async (contractId: string, status: string) => {
    const comment = statusCommentMap[contractId] || "";
    const res = await fetch(
      `/api/companies/${encodeURIComponent(company.id || companyId)}/contracts/signed/${encodeURIComponent(contractId)}/status`,
      {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify({ status, employer_comment: comment }),
      }
    );
    if (res.ok) await loadWorkspace();
  };

  if (loading && !templates.length && !requisites.length) {
    return (
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-10 flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 className="w-7 h-7 animate-spin text-[#E7C768]" />
        <span className="text-sm">Загружаем пространство договоров компании...</span>
      </div>
    );
  }

  if (editingTemplate) {
    return (
      <ContractDocsEditor
        company={company}
        projectId={projectId ?? editingTemplate.project_id ?? null}
        employerId={employerId}
        employerName={employerName}
        template={editingTemplate.id || editingTemplate.content_html ? editingTemplate : null}
        requisites={requisites}
        signatures={signatures}
        onBack={() => {
          setEditingTemplate(null);
          loadWorkspace();
        }}
        onSavedTemplate={(saved) => {
          setTemplates((prev) => {
            const exists = prev.some((t) => t.id === saved.id);
            return exists ? prev.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...prev];
          });
        }}
        onRequisitesUpdated={(nextReqs) => setRequisites(nextReqs)}
        onSignatureCreated={(sig) =>
          setSignatures((prev) => (prev.some((s) => s.id === sig.id) ? prev : [sig, ...prev]))
        }
        onDeleteSignature={handleDeleteSignature}
      />
    );
  }

  return (
    <div className="space-y-5 text-white text-left">
      {/* Верхняя шапка подстраницы договоров */}
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!embeddedInOnboarding && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-sm font-semibold hover:border-[#E7C768] transition cursor-pointer flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4 text-[#E7C768]" />
                <span>К компаниям</span>
              </button>
            )}

            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 flex-wrap">
                <ScrollText className="w-5 h-5 text-[#E7C768] shrink-0" />
                <span className="break-words">
                  {vacancyTitle
                    ? `Договоры вакансии: ${vacancyTitle}`
                    : `Договоры компании: ${company.name || "Организация"}`}
                </span>
                <ContractHelpTrigger
                  topicKey={
                    section === "requisites"
                      ? "workspace.requisites"
                      : section === "signed"
                        ? "workspace.signed"
                        : "workspace.templates"
                  }
                  variant="section"
                />
              </h2>
              <p className="text-sm text-slate-200">
                Редактор документов формата Google Документы, подстановка реквизитов компании ({company.name || "Организация"}) и подписание кандидатами.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setLauncherFocus("import");
                setLauncherOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-sm font-bold flex items-center gap-2 cursor-pointer hover:bg-white/5"
            >
              <FileUp className="w-4 h-4" />
              <span>Импорт DOC / Google Docs</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLauncherFocus("template");
                setLauncherOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-2 cursor-pointer shadow-lg hover:brightness-105"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Создать договор</span>
            </button>
          </div>
        </div>

        {/* Адаптивная навигация без горизонтального скролла */}
        <div
          className={`grid grid-cols-1 ${
            embeddedInOnboarding ? "sm:grid-cols-2" : "sm:grid-cols-3"
          } gap-2 pt-2 border-t border-white/15`}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSection("templates")}
              className={`flex-1 px-4 py-2.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
                section === "templates" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white"
              }`}
            >
              <FileText className="w-4 h-4 text-[#E7C768]" />
              <span>Шаблоны договоров ({templates.length})</span>
            </button>
            <ContractHelpTrigger topicKey="workspace.templates" />
          </div>
          {!embeddedInOnboarding && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSection("requisites")}
                className={`flex-1 px-4 py-2.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
                  section === "requisites" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white"
                }`}
              >
                <Building2 className="w-4 h-4 text-[#E7C768]" />
                <span>Реквизиты и печати ({requisites.length})</span>
              </button>
              <ContractHelpTrigger topicKey="workspace.requisites" />
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSection("signed")}
              className={`flex-1 px-4 py-2.5 rounded-xl border text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
                section === "signed" ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-[#E7C768]" />
              <span>Подписанные кандидатами ({signedContracts.length})</span>
            </button>
            <ContractHelpTrigger topicKey="workspace.signed" />
          </div>
        </div>

        {embeddedInOnboarding && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-sm">
            <span className="text-slate-200">
              Реквизиты и печати подтягиваются из компании «{company.name || "Организация"}» (профилей: {requisites.length}, графики: {signatures.length}).
            </span>
            {onOpenRequisitesSettings && (
              <button
                type="button"
                onClick={onOpenRequisitesSettings}
                className="px-3.5 py-1.5 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-sm font-semibold hover:border-[#E7C768] cursor-pointer flex items-center gap-1.5"
              >
                <Building2 className="w-4 h-4 text-[#E7C768]" />
                <span>Реквизиты компании</span>
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-[#E7C768]/60 text-sm text-white">
          {error}
        </div>
      )}

      {/* Вкладка 1: Шаблоны договоров */}
      {section === "templates" && (
        <div className="space-y-4">
          {templates.length === 0 ? (
            <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-8 text-center space-y-4">
              <div className="text-base font-bold text-[#F4EE8E]">
                У компании пока нет ни одного шаблона договора
              </div>
              <p className="text-sm text-slate-200 max-w-xl mx-auto">
                Создайте договор для самозанятого, ГПХ, ИП, трудового договора или NDA — либо импортируйте готовый файл Word / Google Документ.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {CONTRACT_TYPES.slice(0, 4).map((ct) => (
                  <button
                    key={ct.key}
                    type="button"
                    onClick={() =>
                      setEditingTemplate({
                        id: "",
                        public_id: "Новый",
                        company_id: company.id || companyId,
                        project_id: projectId ?? null,
                        requisite_id: requisites[0]?.id || null,
                        contract_type: ct.key,
                        title: ct.label,
                        description: ct.description,
                        content_json: "",
                        content_html: buildDefaultStarterContractHtml(ct.key),
                        header_html: "",
                        footer_html: "",
                        page_settings_json: "",
                        available_for_candidates: true,
                        require_on_certificate: false,
                        status: "active",
                        version: 1,
                      })
                    }
                    className="px-4 py-2.5 rounded-xl border border-[#E7C768]/60 text-sm font-semibold hover:border-[#E7C768] cursor-pointer"
                  >
                    + {ct.shortLabel}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setLauncherFocus("import");
                    setLauncherOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Загрузить DOC / DOCX / Google Docs</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {templates.map((tpl) => {
                const typeMeta = CONTRACT_TYPES.find((c) => c.key === tpl.contract_type);
                return (
                  <div
                    key={tpl.id}
                    className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 space-y-3 shadow-xl flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-sm font-mono">
                          {tpl.public_id}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-lg border border-white/25 text-white text-sm">
                          {STATUS_LABELS[tpl.status] || tpl.status} • v{tpl.version}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-white break-words">{tpl.title}</h3>
                      <div className="text-sm text-[#E7C768]">
                        {typeMeta?.label || tpl.contract_type}
                      </div>
                      <div className="text-sm text-slate-300">
                        {tpl.available_for_candidates
                          ? "Доступен кандидатам на этапе «Сертификат готов»"
                          : "Скрыт от кандидатов"}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/15">
                      <button
                        type="button"
                        onClick={() => setEditingTemplate(tpl)}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>Открыть в редакторе</span>
                      </button>

                      {tpl.last_pdf_url && (
                        <a
                          href={tpl.last_pdf_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-xl border border-white/25 text-sm font-semibold hover:border-[#E7C768] flex items-center gap-1.5"
                        >
                          <Download className="w-4 h-4 text-[#E7C768]" />
                          <span>PDF</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDuplicateTemplate(tpl)}
                        className="p-2 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                        title="Создать копию"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        className="p-2 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                        title="Удалить шаблон"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Вкладка 2: Реквизиты и печати */}
      {section === "requisites" && (
        <CompanyRequisitesPanel
          companyId={company.id || companyId}
          employerId={employerId}
          requisites={requisites}
          signatures={signatures}
          onRefresh={loadWorkspace}
        />
      )}

      {/* Вкладка 3: Подписанные кандидатами договоры */}
      {section === "signed" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 className="text-[15px] font-bold text-[#F4EE8E] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#E7C768]" />
              <span>Реестр подписанных кандидатами договоров</span>
              <ContractHelpTrigger topicKey="workspace.signed" variant="section" />
            </h3>
          </div>
          {signedContracts.length === 0 ? (
            <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-8 text-center text-sm text-slate-200">
              Кандидаты ещё не подписывали договоры по этой компании.
            </div>
          ) : (
            signedContracts.map((sc) => (
              <div
                key={sc.id}
                className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 space-y-3 shadow-xl"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-sm font-mono">
                        {sc.contract_number}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg border border-white/25 text-white text-sm">
                        {STATUS_LABELS[sc.status] || sc.status}
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-white">
                      {sc.candidate_full_name || "Кандидат"} — {sc.template_title}
                    </h4>
                    <div className="text-sm text-slate-300">
                      {sc.signed_at ? `Подписан: ${new Date(sc.signed_at).toLocaleString("ru-RU")}` : ""}
                      {sc.candidate_phone ? ` • ${sc.candidate_phone}` : ""}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewSignedId((cur) => (cur === sc.id ? null : sc.id))}
                      className="px-3 py-2 rounded-xl border border-white/25 text-sm font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-[#E7C768]" />
                      <span>{previewSignedId === sc.id ? "Скрыть лист" : "Просмотр"}</span>
                    </button>

                    {sc.pdf_url && (
                      <a
                        href={sc.pdf_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-1.5"
                      >
                        <Download className="w-4 h-4" />
                        <span>Скачать PDF</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
                  <input
                    type="text"
                    value={statusCommentMap[sc.id] ?? sc.employer_comment ?? ""}
                    onChange={(e) => setStatusCommentMap((p) => ({ ...p, [sc.id]: e.target.value }))}
                    placeholder="Комментарий руководителя по договору..."
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-transparent border border-white/25 text-white text-sm outline-none focus:border-[#E7C768]"
                  />
                  <button
                    type="button"
                    onClick={() => handleUpdateSignedStatus(sc.id, "verified")}
                    className="px-3.5 py-2 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-sm font-bold cursor-pointer"
                  >
                    Подтвердить договор
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateSignedStatus(sc.id, "needs_revision")}
                    className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-sm font-semibold hover:border-[#E7C768] cursor-pointer"
                  >
                    На доработку
                  </button>
                </div>

                {previewSignedId === sc.id && (
                  <div className="p-4 sm:p-6 bg-white text-[#111827] rounded-2xl border border-[#E7C768]/50 overflow-x-auto">
                    <div
                      className="contract-a4-content"
                      dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(sc.rendered_html || "") }}
                    />
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      <ContractCreateLauncherModal
        isOpen={launcherOpen}
        initialFocus={launcherFocus}
        onClose={() => setLauncherOpen(false)}
        companyId={company.id || companyId}
        projectId={projectId}
        defaultRequisiteId={requisites.find((r) => r.is_default)?.id || requisites[0]?.id || null}
        onLaunchEditor={(draftTpl) => setEditingTemplate(draftTpl)}
      />
    </div>
  );
}
