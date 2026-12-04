import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Eye, FileText, Loader2, PenTool, ScrollText } from "lucide-react";
import {
  CONTRACT_TYPES,
  CandidateContractRecord,
  CompanyRequisite,
  ContractPageSettings,
  ContractTemplate,
  getCandidateInputFieldsForTemplate,
  resolveContractMacrosInHtml,
} from "@/lib/contracts/contractMacros";
import { sanitizeContractHtml } from "@/lib/contracts/contractSanitizer";
import { downloadPdfBlob, generateAndUploadContractPdf, generateContractPdfBlob } from "@/lib/contracts/contractPdfExport";
import { getCandidateSession } from "@/lib/candidateSession";
import SignaturePaintModal from "../SignaturePaintModal";

interface CandidateCertificateContractFlowProps {
  companyId?: string | null;
  companyData?: any;
  candidate: any;
  vacancy?: any;
}

function getCandHeaders(candidate: any): Record<string, string> {
  const sess = getCandidateSession();
  const candId = String(sess?.candidate_id || candidate?.id || candidate?.publicId || "");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (sess?.token) headers["x-candidate-token"] = sess.token;
  if (candId) headers["x-candidate-id"] = candId;
  return headers;
}

export default function CandidateCertificateContractFlow({
  companyId,
  companyData,
  candidate,
  vacancy,
}: CandidateCertificateContractFlowProps) {
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [requisites, setRequisites] = useState<CompanyRequisite[]>([]);
  const [signedContracts, setSignedContracts] = useState<CandidateContractRecord[]>([]);
  const [resolvedCompany, setResolvedCompany] = useState<any>(companyData || null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pdConsent, setPdConsent] = useState<boolean>(true);
  const [signatureUrl, setSignatureUrl] = useState<string>("");
  const [showPaint, setShowPaint] = useState<boolean>(false);
  const [showPreview, setShowPreview] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [previewSignedId, setPreviewSignedId] = useState<string | null>(null);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (companyId) params.set("companyId", String(companyId));
      const vid = vacancy?.id || candidate?.project_id || candidate?.projectId;
      if (vid) params.set("projectId", String(vid));
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/candidate/contracts/available${qs}`, {
        headers: getCandHeaders(candidate),
      });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setTemplates(data.templates || []);
      setRequisites(data.requisites || []);
      setSignedContracts(data.signedContracts || []);
      if (data.company) setResolvedCompany(data.company);
      if ((data.templates || []).length > 0 && !selectedTemplateId) {
        const preferred =
          data.templates.find((t: ContractTemplate) => t.require_on_certificate) || data.templates[0];
        setSelectedTemplateId(preferred.id);
      }
    } catch {
      // ignore quietly
    } finally {
      setLoading(false);
    }
  }, [companyId, candidate, selectedTemplateId]);

  useEffect(() => {
    loadContracts();
  }, [loadContracts]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0] || null,
    [templates, selectedTemplateId]
  );

  const activeRequisite = useMemo(() => {
    if (!activeTemplate) return requisites[0] || null;
    return (
      requisites.find((r) => r.id === activeTemplate.requisite_id) ||
      requisites.find((r) => r.is_default) ||
      requisites[0] ||
      null
    );
  }, [activeTemplate, requisites]);

  const dynamicFields = useMemo(() => {
    if (!activeTemplate) return [];
    return getCandidateInputFieldsForTemplate([
      activeTemplate.content_html,
      activeTemplate.header_html,
      activeTemplate.footer_html,
    ]);
  }, [activeTemplate]);

  useEffect(() => {
    setFields((prev) => ({
      fio: prev.fio || String(candidate?.fullName || candidate?.name || "").trim(),
      phone: prev.phone || String(candidate?.phone || "").trim(),
      email: prev.email || String(candidate?.email || "").trim(),
      city: prev.city || String(candidate?.city || "").trim(),
      ...prev,
    }));
  }, [candidate]);

  const macroCtx = useMemo(
    () => ({
      requisite: activeRequisite,
      company: resolvedCompany || companyData,
      candidate,
      candidateExtra: fields,
      vacancy,
      contractNumber: "Проект",
      candidateSignatureUrl: signatureUrl,
      useSampleFallback: false,
    }),
    [activeRequisite, resolvedCompany, companyData, candidate, fields, vacancy, signatureUrl]
  );

  const previewHtml = useMemo(() => {
    if (!activeTemplate) return "";
    return resolveContractMacrosInHtml(activeTemplate.content_html, macroCtx);
  }, [activeTemplate, macroCtx]);

  const resolvedHeaderHtml = useMemo(() => {
    if (!activeTemplate?.header_html) return "";
    return resolveContractMacrosInHtml(activeTemplate.header_html, macroCtx);
  }, [activeTemplate, macroCtx]);

  const resolvedFooterHtml = useMemo(() => {
    if (!activeTemplate?.footer_html) return "";
    return resolveContractMacrosInHtml(activeTemplate.footer_html, macroCtx);
  }, [activeTemplate, macroCtx]);

  const handleSignContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    setMsg(null);

    for (const df of dynamicFields) {
      if (df.required && !String(fields[df.key] || "").trim()) {
        setMsg(`Заполните обязательное поле: ${df.label}`);
        return;
      }
    }
    if (!pdConsent) {
      setMsg("Подтвердите согласие на обработку данных для формирования договора");
      return;
    }
    if (!signatureUrl) {
      setMsg("Поставьте графическую подпись через кнопку «Нарисовать подпись»");
      return;
    }

    setSubmitting(true);
    try {
      let pageSettings: Partial<ContractPageSettings> | undefined;
      try {
        pageSettings = JSON.parse(activeTemplate.page_settings_json || "{}");
      } catch {}

      const uploadedPdf = await generateAndUploadContractPdf({
        title: activeTemplate.title,
        bodyHtml: previewHtml,
        headerHtml: resolvedHeaderHtml,
        footerHtml: resolvedFooterHtml,
        pageSettings,
        filename: `${activeTemplate.title}_${fields.fio || "Договор"}`,
        ownerId: String(candidate?.id || candidate?.publicId || ""),
        description: `Подписанный договор: ${activeTemplate.title}`,
      });

      const res = await fetch("/api/candidate/contracts/sign", {
        method: "POST",
        headers: getCandHeaders(candidate),
        body: JSON.stringify({
          candidate_id: candidate?.id || candidate?.publicId,
          template_id: activeTemplate.id,
          filled_fields: fields,
          candidate_signature_url: signatureUrl,
          pdf_url: uploadedPdf.original_url,
          rendered_html: previewHtml,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Ошибка подписания договора");

      await loadContracts();
      setMsg(`Договор ${json.contract?.contract_number || ""} подписан и сохранён в PDF!`);
    } catch (err: any) {
      setMsg(err?.message || "Не удалось оформить договор");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSignedPdf = async (sc: CandidateContractRecord) => {
    if (sc.pdf_url) {
      window.open(sc.pdf_url, "_blank", "noopener,noreferrer");
      return;
    }
    setDownloadingId(sc.id);
    try {
      const { blob, filename } = await generateContractPdfBlob({
        title: sc.template_title || sc.contract_number,
        bodyHtml: sc.rendered_html,
        filename: `${sc.contract_number}_${sc.template_title || "Договор"}`,
      });
      downloadPdfBlob(blob, filename);
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading || (templates.length === 0 && signedContracts.length === 0)) {
    return null;
  }

  return (
    <div className="mt-6 space-y-5 text-left text-white">
      <div className="bg-transparent backdrop-blur-2xl border border-[#E7C768]/50 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
        <div className="space-y-1">
          <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
            <ScrollText className="w-5 h-5 text-[#E7C768]" />
            <span>Оформление и подписание договора с компанией</span>
          </h3>
          <p className="text-sm text-white/85">
            Выберите удобный формат сотрудничества, заполните реквизиты и поставьте графическую подпись для создания PDF.
          </p>
        </div>

        {/* Уже подписанные договоры кандидата */}
        {signedContracts.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-white/15">
            <div className="text-sm font-bold text-[#F4EE8E] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#E7C768]" />
              <span>Ваши подписанные договоры</span>
            </div>
            {signedContracts.map((sc) => (
              <div key={sc.id} className="p-4 rounded-2xl border border-white/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-white">
                      {sc.contract_number} — {sc.template_title}
                    </div>
                    <div className="text-sm text-white/75">
                      {sc.signed_at ? `Подписан ${new Date(sc.signed_at).toLocaleString("ru-RU")}` : ""}
                      {sc.employer_comment ? ` • Комментарий: ${sc.employer_comment}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewSignedId((cur) => (cur === sc.id ? null : sc.id))}
                      className="px-3 py-2 rounded-xl border border-white/25 text-sm font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-[#E7C768]" />
                      <span>{previewSignedId === sc.id ? "Скрыть" : "Текст"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSignedPdf(sc)}
                      disabled={downloadingId === sc.id}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {downloadingId === sc.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>Скачать PDF</span>
                    </button>
                  </div>
                </div>

                {previewSignedId === sc.id && (
                  <div className="p-4 bg-white text-[#111827] rounded-2xl overflow-x-auto">
                    <div
                      className="contract-a4-content"
                      dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(sc.rendered_html || "") }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Форма подписания нового договора */}
        {templates.length > 0 && (
          <form onSubmit={handleSignContract} className="space-y-4 pt-2 border-t border-white/15">
            <div className="space-y-2">
              <label className="text-sm font-semibold block">1. Выберите тип договора</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {templates.map((tpl) => {
                  const ct = CONTRACT_TYPES.find((c) => c.key === tpl.contract_type);
                  const isSel = tpl.id === activeTemplate?.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        isSel ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white hover:border-white/45"
                      }`}
                    >
                      <div className="text-sm font-bold flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#E7C768] shrink-0" />
                        <span>{tpl.title}</span>
                      </div>
                      <div className="text-sm text-white/75 mt-0.5">{ct?.shortLabel || tpl.contract_type}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {dynamicFields.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm font-semibold">2. Данные для подстановки в договор</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {dynamicFields.map((df) => (
                    <div key={df.key} className="space-y-1">
                      <label className="text-sm text-white/90 block">{df.label}</label>
                      <input
                        type="text"
                        value={fields[df.key] || ""}
                        onChange={(e) => setFields((prev) => ({ ...prev, [df.key]: e.target.value }))}
                        placeholder={df.placeholder}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-transparent border border-white/25 text-white text-sm outline-none focus:border-[#E7C768]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-sm font-semibold">3. Графическая подпись исполнителя (PNG)</div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowPaint(true)}
                  className="px-4 py-2.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <PenTool className="w-4 h-4" />
                  <span>{signatureUrl ? "Перерисовать подпись" : "Нарисовать подпись"}</span>
                </button>
                {signatureUrl && (
                  <img src={signatureUrl} alt="Ваша подпись" className="h-14 rounded-xl bg-white p-1.5 border border-[#E7C768]" />
                )}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="text-sm font-semibold text-[#E7C768] flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>{showPreview ? "Скрыть предпросмотр текста договора" : "Показать текст договора с вашими данными"}</span>
              </button>

              {showPreview && activeTemplate && (
                <div className="p-4 sm:p-6 rounded-2xl bg-white text-[#111827] max-h-[420px] overflow-y-auto border border-[#E7C768]/60">
                  <div
                    className="contract-a4-content"
                    dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(previewHtml) }}
                  />
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-sm text-white/90 cursor-pointer">
              <input
                type="checkbox"
                checked={pdConsent}
                onChange={(e) => setPdConsent(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#E7C768]"
              />
              <span>
                Подтверждаю корректность реквизитов и согласен на формирование и подписание договора в электронном виде (152-ФЗ).
              </span>
            </label>

            {msg && (
              <div className="p-3 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-sm font-semibold">
                {msg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-50 cursor-pointer shadow-lg"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{submitting ? "Формируем и сохраняем PDF..." : "Подписать договор и сформировать PDF"}</span>
            </button>
          </form>
        )}
      </div>

      <SignaturePaintModal
        isOpen={showPaint}
        onClose={() => setShowPaint(false)}
        title="Подпись кандидата (PNG с прозрачностью)"
        defaultAssetTitle={`Подпись ${fields.fio || candidate?.name || "кандидата"}`}
        kind="signature"
        ownerId={String(candidate?.id || candidate?.publicId || "")}
        onSaved={(res) => setSignatureUrl(res.original_url)}
      />
    </div>
  );
}
