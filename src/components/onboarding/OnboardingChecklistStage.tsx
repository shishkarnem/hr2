import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Edit3,
  ListChecks,
  Loader2,
  Plus,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/dbClient";
import { LiquidGlassSelect } from "../contracts/menu/PortalDropdown";

export type OnboardingChecklistStageKey = "preparation" | "work_start" | "offboarding";
export type OnboardingAssigneeRole = "candidate" | "responsible" | "both";

export interface OnboardingChecklistItem {
  id: string;
  project_id: string;
  company_id: string;
  stage: OnboardingChecklistStageKey;
  title: string;
  description: string;
  assignee_role: OnboardingAssigneeRole;
  is_required: boolean;
  order_idx: number;
}

export interface OnboardingCandidateSummary {
  id: string;
  public_id?: string;
  full_name: string;
  email?: string;
  phone?: string;
  stage?: string;
  crm_stage?: string;
  hire_decision?: string;
  status?: string;
}

export interface CandidateOnboardingProgressItem {
  id: string;
  project_id: string;
  candidate_id: string;
  checklist_item_id: string;
  stage: OnboardingChecklistStageKey;
  completed: boolean;
  completed_by_role: string;
  completed_by_id: string;
  completed_by_name: string;
  comment: string;
  completed_at?: string | null;
}

const STAGE_META: Record<
  OnboardingChecklistStageKey,
  { title: string; subtitle: string; emptyHint: string }
> = {
  preparation: {
    title: "Подготовка к работе",
    subtitle: "Чек-лист шагов, которые кандидат и ответственный проходят до выхода: документы, доступы, регламенты.",
    emptyHint: "Добавьте пункты подготовки кандидата к выходу на работу или загрузите типовой чек-лист.",
  },
  work_start: {
    title: "Выход на работу",
    subtitle: "Чек-лист адаптации в первые рабочие дни: вводные встречи, проверка инструментов и первые KPI.",
    emptyHint: "Создайте чек-лист запуска нового сотрудника или добавьте готовый шаблон шагов.",
  },
  offboarding: {
    title: "Увольнение и передача дел",
    subtitle: "Чек-лист для сотрудника и ответственного за вакансию: передача сделок, отзыв доступов и закрытие профиля.",
    emptyHint: "Сформируйте порядок действий при увольнении, чтобы не потерять клиентов, доступы и оборудование.",
  },
};

const ROLE_LABELS: Record<OnboardingAssigneeRole, string> = {
  candidate: "Выполняет кандидат",
  responsible: "Выполняет ответственный",
  both: "Кандидат и ответственный",
};

interface OnboardingChecklistStageProps {
  projectId: string;
  vacancyTitle: string;
  stage: OnboardingChecklistStageKey;
  items: OnboardingChecklistItem[];
  candidates: OnboardingCandidateSummary[];
  progress: CandidateOnboardingProgressItem[];
  onRefresh: () => Promise<void>;
}

export default function OnboardingChecklistStage({
  projectId,
  vacancyTitle,
  stage,
  items,
  candidates,
  progress,
  onRefresh,
}: OnboardingChecklistStageProps) {
  const meta = STAGE_META[stage];

  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(candidates[0]?.id || "");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<OnboardingChecklistItem | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formRole, setFormRole] = useState<OnboardingAssigneeRole>(
    stage === "offboarding" ? "both" : "candidate"
  );
  const [formRequired, setFormRequired] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  const activeCandidateId = useMemo(() => {
    if (candidates.some((c) => c.id === selectedCandidateId)) return selectedCandidateId;
    return candidates[0]?.id || "";
  }, [candidates, selectedCandidateId]);

  const activeCandidate = useMemo(
    () => candidates.find((c) => c.id === activeCandidateId) || null,
    [candidates, activeCandidateId]
  );

  const stageProgressForCandidate = useMemo(() => {
    const map = new Map<string, CandidateOnboardingProgressItem>();
    for (const row of progress) {
      if (row.candidate_id === activeCandidateId && row.stage === stage) {
        map.set(row.checklist_item_id, row);
      }
    }
    return map;
  }, [progress, activeCandidateId, stage]);

  const completedCount = useMemo(
    () => items.filter((item) => stageProgressForCandidate.get(item.id)?.completed).length,
    [items, stageProgressForCandidate]
  );

  const openCreateModal = () => {
    setEditingItem(null);
    setFormTitle("");
    setFormDesc("");
    setFormRole(stage === "offboarding" ? "both" : "candidate");
    setFormRequired(true);
    setModalOpen(true);
  };

  const openEditModal = (item: OnboardingChecklistItem) => {
    setEditingItem(item);
    setFormTitle(item.title);
    setFormDesc(item.description);
    setFormRole(item.assignee_role);
    setFormRequired(item.is_required);
    setModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setBusyKey("save-item");
    setNotice(null);
    try {
      const url = editingItem
        ? `/api/projects/${encodeURIComponent(projectId)}/onboarding/checklists/${encodeURIComponent(editingItem.id)}`
        : `/api/projects/${encodeURIComponent(projectId)}/onboarding/checklists`;
      const res = await fetch(url, {
        method: editingItem ? "PUT" : "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          stage,
          title: formTitle.trim(),
          description: formDesc.trim(),
          assignee_role: formRole,
          is_required: formRequired,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось сохранить пункт");
      setModalOpen(false);
      await onRefresh();
      setNotice(editingItem ? "Пункт чек-листа обновлён" : "Пункт добавлен в чек-лист вакансии");
    } catch (err: any) {
      setNotice(err?.message || "Ошибка сохранения пункта");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSeedDefaults = async () => {
    setBusyKey("seed");
    setNotice(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/onboarding/checklists/seed-defaults`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ stage }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось добавить типовой чек-лист");
      await onRefresh();
      setNotice("Типовые пункты добавлены и сохранены в базу данных");
    } catch (err: any) {
      setNotice(err?.message || "Ошибка добавления типовых пунктов");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    setBusyKey(`del-${itemId}`);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/onboarding/checklists/${encodeURIComponent(itemId)}`,
        { method: "DELETE", headers: getAuthHeaders() }
      );
      if (res.ok) {
        await onRefresh();
        setNotice("Пункт удалён из чек-листа");
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleMoveItem = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setBusyKey(`move-${moved.id}`);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/onboarding/checklists/reorder`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify({ stage, orderedIds: reordered.map((x) => x.id) }),
        }
      );
      if (res.ok) await onRefresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleCandidateProgress = async (item: OnboardingChecklistItem, nextCompleted: boolean) => {
    if (!activeCandidateId) return;
    setBusyKey(`prog-${item.id}`);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/onboarding/progress`,
        {
          method: "PUT",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            candidate_id: activeCandidateId,
            checklist_item_id: item.id,
            completed: nextCompleted,
            comment: commentDrafts[item.id] ?? stageProgressForCandidate.get(item.id)?.comment ?? "",
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Не удалось обновить статус");
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || "Ошибка обновления прогресса");
    } finally {
      setBusyKey(null);
    }
  };

  const candidateOptions = useMemo(
    () =>
      candidates.map((c) => {
        const done = items.filter((it) =>
          progress.some(
            (p) => p.candidate_id === c.id && p.checklist_item_id === it.id && p.completed
          )
        ).length;
        return {
          value: c.id,
          label: `${c.full_name}${c.public_id ? ` (#${c.public_id})` : ""}`,
          subLabel: items.length > 0 ? `Выполнено: ${done} из ${items.length}` : c.phone || c.email || undefined,
        };
      }),
    [candidates, items, progress]
  );

  return (
    <div className="space-y-5 text-white text-left">
      {/* Заголовок этапа и действия */}
      <div className="bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 shadow-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2 flex-wrap">
              <ListChecks className="w-5 h-5 text-[#E7C768] shrink-0" />
              <span>{meta.title}</span>
              <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-mono">
                {items.length} пунктов
              </span>
            </h3>
            <p className="text-[14px] text-slate-200">
              {meta.subtitle} Вакансия: <span className="text-white font-semibold">{vacancyTitle}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyKey === "seed"}
              onClick={handleSeedDefaults}
              className="px-4 py-2.5 rounded-xl border border-[#E7C768] text-[#F4EE8E] text-[14px] font-bold flex items-center gap-2 cursor-pointer hover:bg-white/5 disabled:opacity-50"
            >
              {busyKey === "seed" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#E7C768]" />
              )}
              <span>Добавить типовой чек-лист</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-2 cursor-pointer shadow-lg hover:brightness-105"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить пункт</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="p-3 rounded-2xl border border-[#E7C768]/70 text-[#F4EE8E] text-[14px] font-medium">
            {notice}
          </div>
        )}
      </div>

      {/* Двухколоночная сетка: конструктор чек-листа + контроль выполнения по кандидату */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Левая часть (7/12): Шаблон чек-листа вакансии */}
        <div className="xl:col-span-7 bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/15">
            <h4 className="text-[16px] font-bold text-[#F4EE8E] flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-[#E7C768]" />
              <span>Шаги чек-листа вакансии</span>
            </h4>
            <span className="text-[14px] text-slate-300">Сохраняется автоматически в PostgreSQL</span>
          </div>

          {items.length === 0 ? (
            <div className="p-6 rounded-2xl border border-white/15 text-center space-y-3">
              <p className="text-[14px] text-slate-200">{meta.emptyHint}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleSeedDefaults}
                  className="px-4 py-2 rounded-xl border border-[#E7C768]/70 text-[#F4EE8E] text-[14px] font-semibold cursor-pointer hover:bg-white/5"
                >
                  Загрузить готовые шаги
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold cursor-pointer"
                >
                  Создать свой пункт
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl border border-white/20 hover:border-[#E7C768]/65 transition space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-mono font-bold">
                        {idx + 1}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg border border-white/25 text-white text-[14px]">
                        {ROLE_LABELS[item.assignee_role]}
                      </span>
                      {item.is_required && (
                        <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/50 text-[#F4EE8E] text-[14px]">
                          Обязательный
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || busyKey !== null}
                        onClick={() => handleMoveItem(idx, -1)}
                        className="p-1.5 rounded-xl border border-white/20 hover:border-[#E7C768] disabled:opacity-35 cursor-pointer"
                        title="Поднять выше"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1 || busyKey !== null}
                        onClick={() => handleMoveItem(idx, 1)}
                        className="p-1.5 rounded-xl border border-white/20 hover:border-[#E7C768] disabled:opacity-35 cursor-pointer"
                        title="Опустить ниже"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                        title="Редактировать пункт"
                      >
                        <Edit3 className="w-4 h-4 text-[#E7C768]" />
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `del-${item.id}`}
                        onClick={() => handleDeleteItem(item.id)}
                        className="p-1.5 rounded-xl border border-white/20 hover:border-[#E7C768] cursor-pointer"
                        title="Удалить пункт"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-[15px] font-bold text-white break-words">{item.title}</div>
                  {item.description && (
                    <p className="text-[14px] text-slate-200 break-words leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Правая часть (5/12): Выполнение по кандидату */}
        <div className="xl:col-span-5 bg-transparent backdrop-blur-2xl border border-white/20 rounded-3xl p-5 shadow-xl space-y-4">
          <div className="space-y-2 pb-3 border-b border-white/15">
            <h4 className="text-[16px] font-bold text-[#F4EE8E] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#E7C768]" />
              <span>Контроль прохождения по кандидату</span>
            </h4>
            {candidates.length === 0 ? (
              <p className="text-[14px] text-slate-200">
                По этой вакансии пока нет кандидатов. Как только кандидаты появятся, вы сможете отмечать прохождение каждого пункта здесь.
              </p>
            ) : (
              <div className="space-y-2">
                <LiquidGlassSelect
                  value={activeCandidateId}
                  options={candidateOptions}
                  placeholder="Выберите кандидата..."
                  ariaLabel="Выбор кандидата для отметки чек-листа"
                  onChange={setSelectedCandidateId}
                  className="w-full"
                  minDropdownWidth={280}
                />
                {activeCandidate && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-slate-200 pt-1">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#E7C768]" />
                      <span>{activeCandidate.phone || activeCandidate.email || "Профиль кандидата"}</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg border border-[#E7C768]/60 text-[#F4EE8E] font-bold">
                      {completedCount} / {items.length} выполнено
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {activeCandidate && items.length > 0 && (
            <div className="space-y-3">
              {items.map((item) => {
                const prog = stageProgressForCandidate.get(item.id);
                const isDone = Boolean(prog?.completed);
                const isSaving = busyKey === `prog-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border transition space-y-2 ${
                      isDone ? "border-[#E7C768]/80" : "border-white/20"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleToggleCandidateProgress(item, !isDone)}
                      className="w-full flex items-start gap-2.5 text-left cursor-pointer"
                    >
                      <span className="mt-0.5 shrink-0 text-[#E7C768]">
                        {isSaving ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : isDone ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 text-white/70" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className="block text-[14px] font-bold text-white break-words">
                          {item.title}
                        </span>
                        <span className="block text-[14px] text-[#E7C768]">
                          {ROLE_LABELS[item.assignee_role]}
                        </span>
                      </span>
                    </button>

                    {prog?.completed_at && isDone && (
                      <div className="text-[14px] text-slate-300 pl-7">
                        Отметил: {prog.completed_by_name || "Участник"} •{" "}
                        {new Date(prog.completed_at).toLocaleString("ru-RU")}
                      </div>
                    )}

                    <div className="pl-7 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={commentDrafts[item.id] ?? prog?.comment ?? ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Комментарий по выполнению (необязательно)..."
                        className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-transparent border border-white/20 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/50"
                      />
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleToggleCandidateProgress(item, isDone)}
                        className="px-3 py-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] text-[14px] font-semibold cursor-pointer flex items-center gap-1"
                        title="Сохранить комментарий"
                      >
                        <Check className="w-4 h-4 text-[#E7C768]" />
                        <span>Сохранить</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Модальное окно создания/редактирования пункта чек-листа */}
      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[2700] flex items-center justify-center p-3 sm:p-5 bg-[#0B1E30]/75 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          >
            <form
              onSubmit={handleSaveItem}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[90vh] overflow-y-auto custom-gold-scrollbar bg-gradient-to-br from-[#132E47] via-[#1C4367] to-[#265582] border border-[#E7C768]/75 rounded-3xl p-5 sm:p-6 space-y-4 text-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/15">
                <div>
                  <h3 className="text-lg font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
                    {editingItem ? "Редактировать пункт чек-листа" : "Новый пункт чек-листа"}
                  </h3>
                  <p className="text-[14px] text-white/80">Этап: {meta.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-xl border border-white/25 text-white hover:border-[#E7C768] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-white">
                  Название шага
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Например: Проверить доступ к CRM и корпоративной почте"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-white">
                  Подробная инструкция для участника
                </label>
                <textarea
                  rows={3}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Опишите простыми словами, что нужно сделать или проверить на этом шаге..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E2439]/75 border border-white/25 text-white text-[14px] outline-none focus:border-[#E7C768] placeholder:text-white/55"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-white">
                  Кто выполняет этот шаг
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(["candidate", "responsible", "both"] as OnboardingAssigneeRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setFormRole(role)}
                      className={`px-3 py-2.5 rounded-xl border text-[14px] font-semibold cursor-pointer transition ${
                        formRole === role
                          ? "border-[#E7C768] bg-[#E7C768]/15 text-[#F4EE8E]"
                          : "border-white/25 text-white hover:border-white/50"
                      }`}
                    >
                      {ROLE_LABELS[role]}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer text-[14px] text-white">
                <input
                  type="checkbox"
                  checked={formRequired}
                  onChange={(e) => setFormRequired(e.target.checked)}
                  className="w-4 h-4 accent-[#E7C768]"
                />
                <span>Обязательный пункт для завершения этапа</span>
              </label>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-white/15">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-white/25 text-white text-[14px] font-semibold cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={busyKey === "save-item" || !formTitle.trim()}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] text-[#17344F] text-[14px] font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {busyKey === "save-item" && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingItem ? "Сохранить изменения" : "Добавить в чек-лист"}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </div>
  );
}
