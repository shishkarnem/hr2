import React from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Pencil,
  Plus,
  Rocket,
  ScrollText,
  UserMinus,
  Users2,
} from "lucide-react";

export interface OnboardingSystemSummaryItem {
  project_id: string;
  company_id: string;
  contracts_count: number;
  preparation_count: number;
  work_start_count: number;
  offboarding_count: number;
  candidates_count: number;
  initialized: boolean;
}

interface OnboardingListProps {
  projects: any[];
  summaries: Record<string, OnboardingSystemSummaryItem>;
  loading: boolean;
  onOpen: (projectId: string) => void;
  onCreate: () => void;
}

export default function OnboardingList({
  projects,
  summaries,
  loading,
  onOpen,
  onCreate,
}: OnboardingListProps) {
  const existing = (projects || []).filter((p) => Boolean(summaries[String(p.id)]));

  return (
    <div className="space-y-6 text-left text-white">
      {/* Верхняя шапка раздела */}
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-6 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl border border-[#E7C768]/50 bg-transparent flex items-center justify-center text-[#E7C768] shrink-0">
            <Rocket className="w-6 h-6 text-[#E7C768]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
              Шаг 6 — Системы онбординга
            </h2>
            <p className="text-[14px] text-slate-200 mt-1">
              Одна система на одну вакансию. 4 раздела: договор, подготовка, на работу и увольнение.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCreate}
          className="cursor-pointer bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] hover:brightness-105 active:scale-95 text-[#17344F] font-bold text-[14px] py-3 px-5 rounded-2xl flex items-center gap-2 transition-all shadow-lg shrink-0"
        >
          <Plus className="w-4 h-4 text-[#17344F]" />
          <span>Создать систему онбординга</span>
        </button>
      </div>

      {/* Список карточек онбординга по 2 в ряд */}
      {loading ? (
        <div className="text-center text-[14px] text-slate-200 py-10">
          Загрузка систем онбординга…
        </div>
      ) : existing.length === 0 ? (
        <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-10 text-center space-y-4">
          <p className="text-[15px] text-slate-200 max-w-xl mx-auto">
            Пока не создано ни одной системы онбординга. Нажмите «Создать систему онбординга», выберите компанию и вакансию для запуска.
          </p>
          <button
            type="button"
            onClick={onCreate}
            className="cursor-pointer bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] hover:brightness-105 text-[#17344F] font-bold text-[14px] py-2.5 px-5 rounded-2xl inline-flex items-center gap-2 shadow-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Создать систему онбординга</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {existing.map((p, idx) => {
            const pid = String(p.id);
            const s = summaries[pid];
            const companyName = String(p.companyName || p.company_name || "Компания");
            const roleName = String(p.roleName || p.role_name || "Вакансия");

            const blocks = [
              {
                key: "contracts",
                label: "Договор",
                count: s.contracts_count,
                unit: "шабл.",
                icon: ScrollText,
              },
              {
                key: "preparation",
                label: "Подготовка",
                count: s.preparation_count,
                unit: "п.",
                icon: ClipboardCheck,
              },
              {
                key: "work_start",
                label: "На работу",
                count: s.work_start_count,
                unit: "п.",
                icon: FileText,
              },
              {
                key: "offboarding",
                label: "Увольнение",
                count: s.offboarding_count,
                unit: "п.",
                icon: UserMinus,
              },
            ];

            const isAllComplete = blocks.every((b) => b.count > 0);

            return (
              <div
                key={`${pid}-${idx}`}
                className="border border-white/25 hover:border-[#E7C768]/65 p-6 rounded-3xl flex flex-col justify-between hover:shadow-2xl transition-all bg-transparent backdrop-blur-2xl space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2 text-[14px]">
                    <span className="font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
                      {companyName}
                    </span>
                    <span className="text-[14px] font-semibold text-[#F4EE8E]">
                      {isAllComplete ? "Настроена" : "В процессе"}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-white leading-snug break-words">
                    {roleName}
                  </h3>

                  <div className="flex items-center gap-2 text-[14px] text-slate-200 pb-2 border-b border-white/15">
                    <Users2 className="w-4 h-4 text-[#E7C768] shrink-0" />
                    <span>Кандидатов в вакансии:</span>
                    <strong className="text-white font-bold">{s.candidates_count}</strong>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {blocks.map((b) => {
                      const ok = b.count > 0;
                      const Icon = b.icon;
                      return (
                        <div
                          key={b.key}
                          className={`p-3 rounded-2xl border transition bg-transparent backdrop-blur-xl ${
                            ok ? "border-[#E7C768]/60 text-white" : "border-white/20 text-white/80"
                          }`}
                        >
                          <div className="text-[14px] flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent min-w-0">
                              <Icon className="w-4 h-4 text-[#E7C768] shrink-0" />
                              <span className="truncate">{b.label}</span>
                            </span>
                            {ok ? (
                              <CheckCircle2 className="w-4 h-4 text-[#E7C768] shrink-0" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-white/55 shrink-0" />
                            )}
                          </div>
                          <div className="text-[14px] text-white mt-1">
                            {ok ? `Готово: ${b.count} ${b.unit}` : "Не заполнено"}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpen(pid)}
                  className="w-full cursor-pointer bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] hover:brightness-105 text-[#17344F] font-bold text-[14px] py-2.5 px-4 rounded-2xl flex items-center justify-center gap-2 transition shadow-lg active:scale-95"
                >
                  <Pencil className="w-4 h-4 text-[#17344F]" />
                  <span>Открыть редактор</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
