import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, Eye, Loader2, ScrollText } from "lucide-react";
import { CandidateContractRecord, CONTRACT_TYPES } from "@/lib/contracts/contractMacros";
import { sanitizeContractHtml } from "@/lib/contracts/contractSanitizer";
import { downloadPdfBlob, generateContractPdfBlob } from "@/lib/contracts/contractPdfExport";
import { getAuthHeaders } from "@/lib/dbClient";

interface CandidateCrmContractsTabProps {
  candidateId: string;
  companyId?: string | null;
}

const STATUS_RU: Record<string, string> = {
  signed_by_candidate: "Подписан кандидатом",
  verified: "Проверен руководителем",
  needs_revision: "Требует уточнения",
  pending: "Ожидает подписания",
};

export default function CandidateCrmContractsTab({
  candidateId,
  companyId,
}: CandidateCrmContractsTabProps) {
  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<CandidateContractRecord[]>([]);
  const [openHtmlId, setOpenHtmlId] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadContracts = useCallback(async () => {
    if (!candidateId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/candidate/${encodeURIComponent(candidateId)}/contracts`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setContracts(data.contracts || []);
      }
    } finally {
      setLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    loadContracts();
  }, [loadContracts]);

  const handleStatusChange = async (contract: CandidateContractRecord, status: string) => {
    const cid = companyId || contract.company_id;
    if (!cid) return;
    setSavingId(contract.id);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(cid)}/contracts/signed/${encodeURIComponent(contract.id)}/status`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            status,
            employer_comment: comments[contract.id] ?? contract.employer_comment ?? "",
          }),
        }
      );
      if (res.ok) await loadContracts();
    } finally {
      setSavingId(null);
    }
  };

  const handleDownload = async (c: CandidateContractRecord) => {
    if (c.pdf_url) {
      window.open(c.pdf_url, "_blank", "noopener,noreferrer");
      return;
    }
    const { blob, filename } = await generateContractPdfBlob({
      title: c.template_title || c.contract_number,
      bodyHtml: c.rendered_html,
      filename: `${c.contract_number}_${c.template_title || "Договор"}`,
    });
    downloadPdfBlob(blob, filename);
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-white text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[#E7C768]" />
        <span>Загружаем договоры кандидата...</span>
      </div>
    );
  }

  if (contracts.length === 0) {
    return (
      <div className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-6 text-center space-y-2 text-white">
        <ScrollText className="w-7 h-7 text-[#E7C768] mx-auto" />
        <div className="text-base font-bold">Договоры пока не подписаны</div>
        <p className="text-sm text-white/75">
          Когда кандидат дойдёт до этапа «Сертификат готов» и оформит договор, здесь появится текст, реквизиты и PDF-файл.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-white">
      {contracts.map((c) => {
        const typeLabel =
          CONTRACT_TYPES.find((t) => t.key === c.contract_type)?.label || c.contract_type;
        let parsedFields: Record<string, string> = {};
        try {
          parsedFields = JSON.parse(c.filled_fields_json || "{}");
        } catch {}

        return (
          <div
            key={c.id}
            className="bg-transparent backdrop-blur-xl border border-white/20 rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-sm font-mono">
                    {c.contract_number}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg border border-white/25 text-white text-sm">
                    {STATUS_RU[c.status] || c.status}
                  </span>
                </div>
                <h4 className="text-base font-bold text-white">{c.template_title || "Договор"}</h4>
                <div className="text-sm text-[#E7C768]">{typeLabel}</div>
                {c.signed_at && (
                  <div className="text-sm text-white/75">
                    Подписан: {new Date(c.signed_at).toLocaleString("ru-RU")}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {c.candidate_signature_url && (
                  <img
                    src={c.candidate_signature_url}
                    alt="Подпись кандидата"
                    className="h-12 bg-white rounded-xl p-1 border border-[#E7C768]"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setOpenHtmlId((cur) => (cur === c.id ? null : c.id))}
                  className="px-3 py-2 rounded-xl border border-white/25 text-sm font-semibold hover:border-[#E7C768] flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-[#E7C768]" />
                  <span>{openHtmlId === c.id ? "Скрыть текст" : "Просмотр"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(c)}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {Object.keys(parsedFields).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/15 text-sm">
                {Object.entries(parsedFields).map(([k, v]) => (
                  <div key={k} className="truncate">
                    <span className="text-white/60">{k}: </span>
                    <span className="text-white font-medium">{v || "—"}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
              <input
                type="text"
                value={comments[c.id] ?? c.employer_comment ?? ""}
                onChange={(e) => setComments((p) => ({ ...p, [c.id]: e.target.value }))}
                placeholder="Комментарий работодателя к договору..."
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-transparent border border-white/25 text-white text-sm outline-none focus:border-[#E7C768]"
              />
              <button
                type="button"
                disabled={savingId === c.id}
                onClick={() => handleStatusChange(c, "verified")}
                className="px-3.5 py-2 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Подтвердить</span>
              </button>
              <button
                type="button"
                disabled={savingId === c.id}
                onClick={() => handleStatusChange(c, "needs_revision")}
                className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-sm font-semibold hover:border-[#E7C768] cursor-pointer"
              >
                На доработку
              </button>
            </div>

            {openHtmlId === c.id && (
              <div className="p-4 sm:p-6 bg-white text-[#111827] rounded-2xl overflow-x-auto border border-[#E7C768]/50">
                <div
                  className="contract-a4-content"
                  dangerouslySetInnerHTML={{ __html: sanitizeContractHtml(c.rendered_html || "") }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
