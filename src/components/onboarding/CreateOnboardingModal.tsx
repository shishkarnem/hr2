import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Briefcase, Building2, CheckCircle2, Loader2, Plus, Rocket, X } from "lucide-react";
import { getAuthHeaders } from "@/lib/dbClient";
import { LiquidGlassSelect } from "../contracts/menu/PortalDropdown";

interface CreateOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies: any[];
  projects: any[];
  existingProjectIds: Set<string>;
  onCreated: (projectId: string) => void;
  onGoToCompanies?: () => void;
  onGoToVacancies?: () => void;
}

export default function CreateOnboardingModal({
  isOpen,
  onClose,
  companies,
  projects,
  existingProjectIds,
  onCreated,
  onGoToCompanies,
  onGoToVacancies,
}: CreateOnboardingModalProps) {
  const [selectedCompanyKey, setSelectedCompanyKey] = useState<string>("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [seedDefaults, setSeedDefaults] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const activeProjects = useMemo(
    () =>
      (projects || []).filter((p) => {
        const st = String(p?.status || "active").toLowerCase();
        return st !== "archived" && st !== "deleted" && st !== "trash";
      }),
    [projects]
  );

  const companyOptions = useMemo(() => {
    const map = new Map<string, { value: string; label: string; nameLower: string; vacCount: number }>();

    for (const c of companies || []) {
      const id = String(c?.id || "").trim();
      const name = String(c?.name || "Компания").trim();
      if (!id) continue;
      map.set(id, { value: id, label: name, nameLower: name.toLowerCase(), vacCount: 0 });
    }

    for (const p of activeProjects) {
      const cid = String(p?.company_id || p?.companyId || "").trim();
      const cname = String(p?.companyName || p?.company_name || "").trim();
      if (cid && map.has(cid)) {
        map.get(cid)!.vacCount += 1;
      } else if (cname) {
        const byName = Array.from(map.values()).find((x) => x.nameLower === cname.toLowerCase());
        if (byName) {
          byName.vacCount += 1;
        } else {
          const syntheticKey = cid || `name:${cname.toLowerCase()}`;
          const prev = map.get(syntheticKey);
          if (prev) prev.vacCount += 1;
          else map.set(syntheticKey, { value: syntheticKey, label: cname, nameLower: cname.toLowerCase(), vacCount: 1 });
        }
      }
    }

    return Array.from(map.values()).map((c) => ({
      value: c.value,
      label: c.label,
      subLabel: `Вакансий: ${c.vacCount}`,
      nameLower: c.nameLower,
      vacCount: c.vacCount,
    }));
  }, [companies, activeProjects]);

  const filteredProjects = useMemo(() => {
    if (!selectedCompanyKey) return activeProjects;
    const compOpt = companyOptions.find((c) => c.value === selectedCompanyKey);
    return activeProjects.filter((p) => {
      const cid = String(p?.company_id || p?.companyId || "").trim();
      const cname = String(p?.companyName || p?.company_name || "").trim().toLowerCase();
      if (cid && cid === selectedCompanyKey) return true;
      if (compOpt && cname && cname === compOpt.nameLower) return true;
      return false;
    });
  }, [activeProjects, selectedCompanyKey, companyOptions]);

  useEffect(() => {
    if (!isOpen) return;
    setErrMsg(null);
    setSubmitting(false);
    setSeedDefaults(true);
    const preferredCompany =
      companyOptions.find((c) => c.vacCount > 0)?.value || companyOptions[0]?.value || "";
    setSelectedCompanyKey(preferredCompany);
  }, [isOpen, companyOptions]);

  useEffect(() => {
    if (!isOpen) return;
    const uninitialized = filteredProjects.find((p) => !existingProjectIds.has(String(p.id)));
    const first = uninitialized || filteredProjects[0];
    setSelectedProjectId(first ? String(first.id) : "");
  }, [isOpen, filteredProjects, existingProjectIds]);

  if (!isOpen || typeof document === "undefined") return null;

  const projectOptions = filteredProjects.map((p) => {
    const pid = String(p.id);
    const title = String(p.roleName || p.role_name || "Вакансия");
    const pub = p.public_id || p.publicId ? `#${p.public_id || p.publicId}` : "";
    const exists = existingProjectIds.has(pid);
    return {
      value: pid,
      label: `${title}${pub ? ` (${pub})` : ""}`,
      subLabel: exists ? "Система онбординга уже создана — откроется редактор" : "Доступна для создания",
    };
  });

  const selectedExists = selectedProjectId ? existingProjectIds.has(selectedProjectId) : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    if (selectedExists) {
      onCreated(selectedProjectId);
      onClose();
      return;
    }

    setSubmitting(true);
    setErrMsg(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/onboarding/create`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ seedDefaults }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось создать систему онбординга");
      onCreated(selectedProjectId);
      onClose();
    } catch (err: any) {
      setErrMsg(err?.message || "Ошибка создания системы онбординга");
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[2700] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto custom-gold-scrollbar bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/75 rounded-3xl p-5 sm:p-6 space-y-5 text-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/15">
          <div className="space-y-1">
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
              <Rocket className="w-5 h-5 text-[#E7C768] shrink-0" />
              <span>Создать систему онбординга</span>
            </h3>
            <p className="text-[14px] text-white/85">
              Выберите компанию и вакансию. Для новой системы сразу будут доступны разделы: Договор, Подготовка, На работу и Увольнение.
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

        {/* Шаг 1: Выбор компании */}
        <div className="space-y-2">
          <label className="text-[14px] font-semibold text-[#F4EE8E] flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#E7C768]" />
            <span>1. Выберите компанию</span>
          </label>
          {companyOptions.length === 0 ? (
            <div className="p-4 rounded-2xl border border-white/20 space-y-2 text-[14px]">
              <p className="text-white/85">У вас пока нет ни одной компании.</p>
              {onGoToCompanies && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToCompanies();
                  }}
                  className="px-4 py-2 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold cursor-pointer"
                >
                  Создать компанию в Шаге 2
                </button>
              )}
            </div>
          ) : (
            <LiquidGlassSelect
              value={selectedCompanyKey}
              options={companyOptions}
              placeholder="Выберите компанию..."
              ariaLabel="Выбор компании для онбординга"
              onChange={(val) => setSelectedCompanyKey(val)}
              className="w-full"
              minDropdownWidth={300}
            />
          )}
        </div>

        {/* Шаг 2: Выбор вакансии выбранной компании */}
        <div className="space-y-2">
          <label className="text-[14px] font-semibold text-[#F4EE8E] flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-[#E7C768]" />
            <span>2. Выберите вакансию</span>
          </label>
          {filteredProjects.length === 0 ? (
            <div className="p-4 rounded-2xl border border-white/20 space-y-2 text-[14px]">
              <p className="text-white/85">
                Для выбранной компании пока нет активных вакансий. Создайте вакансию на Шаге 3 или выберите другую компанию.
              </p>
              {onGoToVacancies && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToVacancies();
                  }}
                  className="px-4 py-2 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold cursor-pointer"
                >
                  Перейти к вакансиям (Шаг 3)
                </button>
              )}
            </div>
          ) : (
            <LiquidGlassSelect
              value={selectedProjectId}
              options={projectOptions}
              placeholder="Выберите вакансию..."
              ariaLabel="Выбор вакансии для онбординга"
              onChange={(val) => setSelectedProjectId(val)}
              className="w-full"
              minDropdownWidth={300}
            />
          )}
        </div>

        {selectedProjectId && !selectedExists && (
          <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#0F273D]/60 border border-white/20 cursor-pointer text-[14px]">
            <input
              type="checkbox"
              checked={seedDefaults}
              onChange={(e) => setSeedDefaults(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#E7C768]"
            />
            <span>
              Сразу заполнить типовые чек-листы для разделов «Подготовка», «На работу» и «Увольнение» (их можно свободно редактировать после создания)
            </span>
          </label>
        )}

        {selectedExists && (
          <div className="p-3.5 rounded-2xl border border-[#E7C768]/65 bg-[#E7C768]/10 text-[14px] text-[#F4EE8E] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Для этой вакансии система онбординга уже создана — при нажатии откроется её редактор.</span>
          </div>
        )}

        {errMsg && (
          <div className="p-3 rounded-2xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-semibold">
            {errMsg}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-white/15">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-white/25 text-white text-[14px] font-semibold cursor-pointer hover:border-white/50"
          >
            Отмена
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedProjectId}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-lg hover:brightness-105"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>{selectedExists ? "Открыть систему онбординга" : "Создать систему онбординга"}</span>
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
