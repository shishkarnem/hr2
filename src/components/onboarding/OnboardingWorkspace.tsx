import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  ClipboardCheck,
  FileText,
  Loader2,
  Rocket,
  ScrollText,
  UserMinus,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/dbClient";
import CompanyContractsWorkspace from "../contracts/company/CompanyContractsWorkspace";
import { LiquidGlassSelect } from "../contracts/menu/PortalDropdown";
import OnboardingChecklistStage, {
  CandidateOnboardingProgressItem,
  OnboardingCandidateSummary,
  OnboardingChecklistItem,
} from "./OnboardingChecklistStage";
import OnboardingList, { OnboardingSystemSummaryItem } from "./OnboardingList";
import CreateOnboardingModal from "./CreateOnboardingModal";

export type OnboardingStageTab = "contracts" | "preparation" | "work_start" | "offboarding";

interface OnboardingWorkspaceProps {
  projects: any[];
  companies: any[];
  employerId: string;
  employerName?: string;
  initialProjectId?: string;
  onOpenCompanyRequisites: (companyId: string) => void;
  onOpenCompaniesPage: () => void;
  onOpenVacanciesPage: () => void;
  onContractEditorOpenChange?: (isOpen: boolean) => void;
}

export default function OnboardingWorkspace({
  projects,
  companies,
  employerId,
  employerName,
  initialProjectId,
  onOpenCompanyRequisites,
  onOpenCompaniesPage,
  onOpenVacanciesPage,
  onContractEditorOpenChange,
}: OnboardingWorkspaceProps) {
  const sortedProjects = useMemo(() => {
    const active: any[] = [];
    const archived: any[] = [];
    for (const p of projects || []) {
      const st = String(p?.status || "active").toLowerCase();
      if (st === "archived" || st === "deleted" || st === "trash") archived.push(p);
      else active.push(p);
    }
    return [...active, ...archived];
  }, [projects]);

  const [viewMode, setViewMode] = useState<"list" | "editor">(() =>
    initialProjectId ? "editor" : "list"
  );
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);

  const [summaries, setSummaries] = useState<Record<string, OnboardingSystemSummaryItem>>({});
  const [summaryLoading, setSummaryLoading] = useState<boolean>(true);
  const firstSummaryLoadRef = useRef<boolean>(true);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    if (initialProjectId && sortedProjects.some((p) => p.id === initialProjectId)) {
      return initialProjectId;
    }
    const rop = sortedProjects.find(
      (p) =>
        p.id === "vac_7vpe7kv_mw5402gf" ||
        String(p.roleName || p.role_name || "").includes("Руководитель отдела продаж (РОП)")
    );
    return rop?.id || sortedProjects[0]?.id || "";
  });

  const [activeStage, setActiveStage] = useState<OnboardingStageTab>("contracts");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [contractsCount, setContractsCount] = useState<number>(0);
  const [stages, setStages] = useState<{
    preparation: OnboardingChecklistItem[];
    work_start: OnboardingChecklistItem[];
    offboarding: OnboardingChecklistItem[];
  }>({ preparation: [], work_start: [], offboarding: [] });
  const [candidates, setCandidates] = useState<OnboardingCandidateSummary[]>([]);
  const [progress, setProgress] = useState<CandidateOnboardingProgressItem[]>([]);
  const [wsProjectMeta, setWsProjectMeta] = useState<any>(null);

  const idsKey = useMemo(
    () =>
      Array.from(new Set(sortedProjects.map((p) => String(p.id || "")).filter(Boolean)))
        .sort()
        .join(","),
    [sortedProjects]
  );

  const loadSummaries = useCallback(async () => {
    const ids = idsKey ? idsKey.split(",").filter(Boolean) : [];
    if (ids.length === 0) {
      setSummaries({});
      setSummaryLoading(false);
      firstSummaryLoadRef.current = false;
      return;
    }
    if (firstSummaryLoadRef.current) setSummaryLoading(true);
    try {
      const res = await fetch(
        `/api/onboarding/summary?projectIds=${encodeURIComponent(ids.join(","))}`,
        { headers: getAuthHeaders() }
      );
      if (res.ok) {
        const json = await res.json();
        const map: Record<string, OnboardingSystemSummaryItem> = {};
        for (const item of json?.data || []) {
          if (item?.project_id) map[String(item.project_id)] = item;
        }
        setSummaries(map);
      }
    } catch {
      // ignore quietly
    } finally {
      setSummaryLoading(false);
      firstSummaryLoadRef.current = false;
    }
  }, [idsKey]);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries]);

  useEffect(() => {
    if (initialProjectId && sortedProjects.some((p) => p.id === initialProjectId)) {
      setSelectedProjectId(initialProjectId);
      setViewMode("editor");
    }
  }, [initialProjectId, sortedProjects]);

  const selectedProject = useMemo(
    () => sortedProjects.find((p) => p.id === selectedProjectId) || sortedProjects[0] || null,
    [sortedProjects, selectedProjectId]
  );

  const resolvedCompanyId = useMemo(() => {
    const direct = String(
      wsProjectMeta?.company_id || selectedProject?.company_id || selectedProject?.companyId || ""
    ).trim();
    if (direct) return direct;
    const cname = String(
      wsProjectMeta?.company_name || selectedProject?.companyName || selectedProject?.company_name || ""
    )
      .trim()
      .toLowerCase();
    if (!cname) return "";
    const matched = (companies || []).find((c) => String(c?.name || "").trim().toLowerCase() === cname);
    return matched ? String(matched.id) : "";
  }, [wsProjectMeta, selectedProject, companies]);

  const resolvedCompanyName = useMemo(() => {
    const matched = (companies || []).find((c) => String(c?.id) === resolvedCompanyId);
    return (
      matched?.name ||
      wsProjectMeta?.company_name ||
      selectedProject?.companyName ||
      selectedProject?.company_name ||
      ""
    );
  }, [companies, resolvedCompanyId, wsProjectMeta, selectedProject]);

  const loadOnboarding = useCallback(async () => {
    if (viewMode !== "editor" || !selectedProject?.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(String(selectedProject.id))}/onboarding`,
        { headers: getAuthHeaders() }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось загрузить онбординг вакансии");
      setWsProjectMeta(data.project || null);
      setContractsCount(Number(data.contractsCount || 0));
      setStages({
        preparation: data.stages?.preparation || [],
        work_start: data.stages?.work_start || [],
        offboarding: data.stages?.offboarding || [],
      });
      setCandidates(data.candidates || []);
      setProgress(data.progress || []);
    } catch (err: any) {
      setError(err?.message || "Ошибка загрузки онбординга");
    } finally {
      setLoading(false);
    }
  }, [viewMode, selectedProject?.id]);

  useEffect(() => {
    loadOnboarding();
  }, [loadOnboarding]);

  useEffect(() => {
    if (viewMode !== "editor" || activeStage !== "contracts") {
      onContractEditorOpenChange?.(false);
    }
  }, [viewMode, activeStage, onContractEditorOpenChange]);

  const existingProjectIds = useMemo(() => new Set(Object.keys(summaries)), [summaries]);

  const initializedProjectOptions = useMemo(() => {
    const list = sortedProjects.filter(
      (p) => existingProjectIds.has(String(p.id)) || String(p.id) === selectedProjectId
    );
    return list.map((p) => {
      const title = String(p.roleName || p.role_name || "Вакансия");
      const cname = String(p.companyName || p.company_name || "");
      const pid = p.public_id || p.publicId ? `#${p.public_id || p.publicId}` : "";
      return {
        value: String(p.id),
        label: `${title}${pid ? ` (${pid})` : ""}`,
        subLabel: cname || undefined,
      };
    });
  }, [sortedProjects, existingProjectIds, selectedProjectId]);

  const handleOpenEditor = (projectId: string) => {
    setSelectedProjectId(projectId);
    setActiveStage("contracts");
    setViewMode("editor");
  };

  const handleBackToList = () => {
    setViewMode("list");
    onContractEditorOpenChange?.(false);
    loadSummaries();
  };

  if (viewMode === "list") {
    return (
      <>
        <OnboardingList
          projects={sortedProjects}
          summaries={summaries}
          loading={summaryLoading}
          onOpen={handleOpenEditor}
          onCreate={() => setCreateModalOpen(true)}
        />
        <CreateOnboardingModal
          isOpen={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          companies={companies}
          projects={sortedProjects}
          existingProjectIds={existingProjectIds}
          onCreated={async (projectId) => {
            await loadSummaries();
            handleOpenEditor(projectId);
          }}
          onGoToCompanies={onOpenCompaniesPage}
          onGoToVacancies={onOpenVacanciesPage}
        />
      </>
    );
  }

  const vacancyTitle = String(
    selectedProject?.roleName || selectedProject?.role_name || wsProjectMeta?.role_name || "Вакансия"
  );

  return (
    <div className="space-y-5 text-white text-left">
      {/* Шапка редактора онбординга + Кнопка возврата + Выбор вакансии + 4 этапа */}
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleBackToList}
                className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] transition cursor-pointer flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4 text-[#E7C768]" />
                <span>К системам онбординга</span>
              </button>
              <h2 className="text-xl font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 flex-wrap">
                <Rocket className="w-5 h-5 text-[#E7C768] shrink-0" />
                <span>Онбординг: {vacancyTitle}</span>
              </h2>
            </div>
            <p className="text-[14px] text-slate-200">
              Договоры, подготовка к выходу, запуск в работу и увольнение — вся база знаний и чек-листы привязаны к выбранной вакансии.
            </p>
          </div>

          {initializedProjectOptions.length > 1 && (
            <div className="w-full lg:w-[380px] space-y-1.5">
              <label className="text-[14px] font-semibold text-[#F4EE8E] flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-[#E7C768]" />
                <span>Переключить систему онбординга</span>
              </label>
              <LiquidGlassSelect
                value={selectedProject?.id || ""}
                options={initializedProjectOptions}
                placeholder="Выберите вакансию..."
                ariaLabel="Переключение системы онбординга"
                onChange={(val) => setSelectedProjectId(val)}
                className="w-full"
                minDropdownWidth={320}
              />
            </div>
          )}
        </div>

        {/* Информация о компании выбранной вакансии */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl border border-white/15 text-[14px]">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="w-4 h-4 text-[#E7C768] shrink-0" />
            <span className="text-slate-200">Компания вакансии:</span>
            <span className="font-bold text-white">
              {resolvedCompanyName || "Не привязана к компании"}
            </span>
          </div>
          {resolvedCompanyId ? (
            <button
              type="button"
              onClick={() => onOpenCompanyRequisites(resolvedCompanyId)}
              className="px-3 py-1 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold hover:border-[#E7C768] cursor-pointer"
            >
              Реквизиты и печати компании
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenCompaniesPage}
              className="px-3 py-1 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] cursor-pointer"
            >
              Настроить компании
            </button>
          )}
        </div>

        {/* 4 этапа Онбординга: адаптивная сетка кнопок без горизонтального скролла */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setActiveStage("contracts")}
            className={`px-4 py-3 rounded-2xl border text-[14px] font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
              activeStage === "contracts"
                ? "border-[#E7C768] text-[#F4EE8E] bg-[#E7C768]/10 shadow"
                : "border-white/20 text-white hover:border-white/40"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <ScrollText className="w-4 h-4 text-[#E7C768] shrink-0" />
              <span className="truncate">Договор</span>
            </span>
            <span className="text-[14px] font-mono text-[#F4EE8E]">{contractsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStage("preparation")}
            className={`px-4 py-3 rounded-2xl border text-[14px] font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
              activeStage === "preparation"
                ? "border-[#E7C768] text-[#F4EE8E] bg-[#E7C768]/10 shadow"
                : "border-white/20 text-white hover:border-white/40"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <ClipboardCheck className="w-4 h-4 text-[#E7C768] shrink-0" />
              <span className="truncate">Подготовка</span>
            </span>
            <span className="text-[14px] font-mono text-[#F4EE8E]">
              {stages.preparation.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStage("work_start")}
            className={`px-4 py-3 rounded-2xl border text-[14px] font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
              activeStage === "work_start"
                ? "border-[#E7C768] text-[#F4EE8E] bg-[#E7C768]/10 shadow"
                : "border-white/20 text-white hover:border-white/40"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-[#E7C768] shrink-0" />
              <span className="truncate">На работу</span>
            </span>
            <span className="text-[14px] font-mono text-[#F4EE8E]">
              {stages.work_start.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveStage("offboarding")}
            className={`px-4 py-3 rounded-2xl border text-[14px] font-bold flex items-center justify-between gap-2 cursor-pointer transition ${
              activeStage === "offboarding"
                ? "border-[#E7C768] text-[#F4EE8E] bg-[#E7C768]/10 shadow"
                : "border-white/20 text-white hover:border-white/40"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <UserMinus className="w-4 h-4 text-[#E7C768] shrink-0" />
              <span className="truncate">Увольнение</span>
            </span>
            <span className="text-[14px] font-mono text-[#F4EE8E]">
              {stages.offboarding.length}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl border border-[#E7C768]/60 text-[14px] text-white">
          {error}
        </div>
      )}

      {loading && (
        <div className="p-6 rounded-3xl border border-white/20 flex items-center justify-center gap-3 text-[14px]">
          <Loader2 className="w-5 h-5 animate-spin text-[#E7C768]" />
          <span>Загружаем данные онбординга вакансии...</span>
        </div>
      )}

      {/* Содержимое активного этапа */}
      {activeStage === "contracts" && selectedProject && (
        resolvedCompanyId ? (
          <CompanyContractsWorkspace
            companyId={resolvedCompanyId}
            projectId={String(selectedProject.id)}
            vacancyTitle={vacancyTitle}
            employerId={employerId}
            employerName={employerName}
            embeddedInOnboarding={true}
            onOpenRequisitesSettings={() => onOpenCompanyRequisites(resolvedCompanyId)}
            onEditorOpenChange={onContractEditorOpenChange}
          />
        ) : (
          <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-8 text-center space-y-3">
            <div className="text-[16px] font-bold text-[#F4EE8E]">
              Для создания договора привяжите компанию к этой вакансии
            </div>
            <p className="text-[14px] text-slate-200 max-w-xl mx-auto">
              Реквизиты и печати для подстановки в договор хранятся в карточке компании. Выберите компанию в настройках вакансии на Шаге 3 или создайте компанию на Шаге 2.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={onOpenVacanciesPage}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold cursor-pointer"
              >
                Открыть вакансии (Шаг 3)
              </button>
              <button
                type="button"
                onClick={onOpenCompaniesPage}
                className="px-4 py-2.5 rounded-xl border border-white/25 text-white text-[14px] font-semibold hover:border-[#E7C768] cursor-pointer"
              >
                Мои компании (Шаг 2)
              </button>
            </div>
          </div>
        )
      )}

      {activeStage !== "contracts" && selectedProject && (
        <OnboardingChecklistStage
          projectId={String(selectedProject.id)}
          vacancyTitle={vacancyTitle}
          stage={activeStage}
          items={stages[activeStage]}
          candidates={candidates}
          progress={progress}
          onRefresh={loadOnboarding}
        />
      )}
    </div>
  );
}
