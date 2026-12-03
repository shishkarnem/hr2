import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Building2, Loader2, ScrollText } from "lucide-react";
import { CompanyRequisite, ContractSignatureAsset } from "@/lib/contracts/contractMacros";
import { getAuthHeaders } from "@/lib/dbClient";
import CompanyRequisitesPanel from "../contracts/CompanyRequisitesPanel";
import { ContractHelpTrigger } from "../contracts/menu/ContractHelpModal";

interface CompanyRequisitesWorkspaceProps {
  companyId: string;
  employerId: string;
  onBack: () => void;
  onGoToOnboarding?: () => void;
}

export default function CompanyRequisitesWorkspace({
  companyId,
  employerId,
  onBack,
  onGoToOnboarding,
}: CompanyRequisitesWorkspaceProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [company, setCompany] = useState<any>({ id: companyId });
  const [requisites, setRequisites] = useState<CompanyRequisite[]>([]);
  const [signatures, setSignatures] = useState<ContractSignatureAsset[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/contracts/workspace`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось загрузить реквизиты компании");
      setCompany(data.company || { id: companyId });
      setRequisites(data.requisites || []);
      setSignatures(data.signatures || []);
    } catch (err: any) {
      setError(err?.message || "Ошибка загрузки реквизитов");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading && requisites.length === 0 && signatures.length === 0) {
    return (
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-10 flex flex-col items-center justify-center gap-3 text-white">
        <Loader2 className="w-7 h-7 animate-spin text-[#E7C768]" />
        <span className="text-[14px]">Загружаем реквизиты, логотип и печати компании...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-white text-left">
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] transition cursor-pointer flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4 text-[#E7C768]" />
              <span>К компаниям</span>
            </button>

            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 flex-wrap">
                <Building2 className="w-5 h-5 text-[#E7C768] shrink-0" />
                <span className="break-words">Реквизиты компании: {company.name || "Организация"}</span>
                <ContractHelpTrigger topicKey="workspace.requisites" variant="section" />
              </h2>
              <p className="text-[14px] text-slate-200 mt-0.5">
                Юридические лица, банковские счета, печати, подписи руководителей и логотип — автоматически подставляются во все договоры вакансий в разделе «Онбординг».
              </p>
            </div>
          </div>

          {onGoToOnboarding && (
            <button
              type="button"
              onClick={onGoToOnboarding}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-2 cursor-pointer shadow-lg hover:brightness-105"
            >
              <ScrollText className="w-4 h-4" />
              <span>К договорам и онбордингу</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-[#E7C768]/60 text-[14px] text-white">
          {error}
        </div>
      )}

      <CompanyRequisitesPanel
        companyId={company.id || companyId}
        employerId={employerId}
        requisites={requisites}
        signatures={signatures}
        onRefresh={loadData}
      />
    </div>
  );
}
