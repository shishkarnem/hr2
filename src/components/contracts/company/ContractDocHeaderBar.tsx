import React from "react";
import { ArrowLeft, Building2, FileDown } from "lucide-react";
import {
  CONTRACT_TYPES,
  CompanyRequisite,
  ContractTypeKey,
} from "@/lib/contracts/contractMacros";
import { LiquidGlassSelect } from "../menu/PortalDropdown";
import { ContractHelpTrigger } from "../menu/ContractHelpModal";
import CollabPresenceBar from "../collab/CollabPresenceBar";
import { OnlineTeamUser } from "../collab/useContractCollab";

interface ContractDocHeaderBarProps {
  company: { id: string; name?: string };
  tplId?: string;
  publicId: string;
  title: string;
  onChangeTitle: (v: string) => void;
  contractType: ContractTypeKey;
  onChangeContractType: (v: ContractTypeKey) => void;
  activeRequisite: CompanyRequisite | null;
  onOpenRequisitesModal: () => void;
  status: "draft" | "active" | "archived";
  onChangeStatus: (v: "draft" | "active" | "archived") => void;
  availableForCandidates: boolean;
  onChangeAvailableForCandidates: (v: boolean) => void;
  requireOnCertificate: boolean;
  onChangeRequireOnCertificate: (v: boolean) => void;
  lastPdfUrl?: string;
  notice: string | null;
  connected: boolean;
  onlineUsers: OnlineTeamUser[];
  awareness: any;
  onJumpToClientCaret: (clientId: number) => void;
  onBack: () => void;
}

export default function ContractDocHeaderBar({
  company,
  tplId,
  publicId,
  title,
  onChangeTitle,
  contractType,
  onChangeContractType,
  activeRequisite,
  onOpenRequisitesModal,
  status,
  onChangeStatus,
  availableForCandidates,
  onChangeAvailableForCandidates,
  requireOnCertificate,
  onChangeRequireOnCertificate,
  lastPdfUrl,
  notice,
  connected,
  onlineUsers,
  awareness,
  onJumpToClientCaret,
  onBack,
}: ContractDocHeaderBarProps) {
  return (
    <div className="contract-no-print bg-transparent backdrop-blur-2xl border border-white/25 rounded-3xl p-4 sm:p-5 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] transition cursor-pointer flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4 text-[#E7C768]" />
            <span>К списку</span>
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-mono">
                {publicId}
              </span>
              <span className="text-[14px] text-white/85 truncate">{company.name || "Компания"}</span>
            </div>
            <h2 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex flex-wrap items-center gap-2">
              <span>Редактор договора и совместная канва</span>
              <ContractHelpTrigger topicKey="doc.section" variant="section" />
            </h2>
          </div>
        </div>

        <CollabPresenceBar
          companyId={company.id}
          templateId={tplId}
          connected={connected}
          onlineUsers={onlineUsers}
          awareness={awareness}
          onJumpToClientCaret={onJumpToClientCaret}
        />
      </div>

      {notice && (
        <div className="px-4 py-2 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label className="text-[14px] font-semibold text-white flex items-center gap-1.5">
            <span>Название договора</span>
            <ContractHelpTrigger topicKey="doc.title" />
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Договор ГПХ с менеджером"
            className="w-full px-3.5 py-2 rounded-xl bg-transparent border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768]"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[14px] font-semibold text-white flex items-center gap-1.5">
            <span>Тип договора</span>
            <ContractHelpTrigger topicKey="doc.type" />
          </label>
          <LiquidGlassSelect
            ariaLabel="Тип договора"
            value={contractType}
            options={CONTRACT_TYPES.map((t) => ({ value: t.key, label: t.label }))}
            onChange={(v) => onChangeContractType(v as ContractTypeKey)}
            className="w-full py-2"
            minDropdownWidth={270}
          />
        </div>

        <div className="space-y-1">
          <label className="text-[14px] font-semibold text-white flex items-center gap-1.5">
            <span>Профиль реквизитов</span>
            <ContractHelpTrigger topicKey="doc.requisites" />
          </label>
          <button
            type="button"
            onClick={onOpenRequisitesModal}
            className="w-full px-3.5 py-2 rounded-xl bg-transparent border border-white/25 hover:border-[#E7C768] text-white text-[14px] flex items-center justify-between gap-2 transition cursor-pointer"
          >
            <span className="truncate flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#E7C768] shrink-0" />
              <span className="truncate">
                {activeRequisite
                  ? `${activeRequisite.title} (${activeRequisite.legal_form})`
                  : "Выбрать / заполнить реквизиты"}
              </span>
            </span>
            <span className="text-[#F4EE8E] font-semibold shrink-0">Настроить</span>
          </button>
        </div>

        <div className="space-y-1">
          <label className="text-[14px] font-semibold text-white flex items-center gap-1.5">
            <span>Статус и выдача</span>
            <ContractHelpTrigger topicKey="doc.status" />
          </label>
          <LiquidGlassSelect
            ariaLabel="Статус договора"
            value={status}
            options={[
              { value: "active", label: "Активен (доступен к выбору)" },
              { value: "draft", label: "Черновик" },
              { value: "archived", label: "В архиве" },
            ]}
            onChange={(v) => onChangeStatus(v as "draft" | "active" | "archived")}
            className="w-full py-2"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-1 text-[14px] text-white">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={availableForCandidates}
            onChange={(e) => onChangeAvailableForCandidates(e.target.checked)}
            className="w-4 h-4 accent-[#E7C768]"
          />
          <span>Показывать кандидатам на этапе «Сертификат готов»</span>
          <ContractHelpTrigger topicKey="doc.availableForCandidates" />
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={requireOnCertificate}
            onChange={(e) => onChangeRequireOnCertificate(e.target.checked)}
            className="w-4 h-4 accent-[#E7C768]"
          />
          <span>Рекомендованный договор при оформлении</span>
          <ContractHelpTrigger topicKey="doc.requireOnCertificate" />
        </label>
        {lastPdfUrl && (
          <a
            href={lastPdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[14px] text-[#E7C768] hover:underline"
          >
            <FileDown className="w-4 h-4" />
            <span>Последний PDF в БД</span>
          </a>
        )}
      </div>
    </div>
  );
}
