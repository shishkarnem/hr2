import React, { useMemo, useState } from "react";
import {
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  Send,
  Smartphone,
  UserCheck,
  Users,
} from "lucide-react";
import { usePushNotifications } from "@/pwa/usePushNotifications";
import {
  NotificationChannelKey,
  VACANCY_EVENT_DESCRIPTORS,
  VacancyNotificationsConfig,
  normalizeVacancyNotificationsConfig,
} from "@/pwa/notificationConfig";
import { validateTelegramTargetsInput } from "./TelegramTargetsEditor";

export interface VacancyTeamOption {
  id: string;
  public_id?: string;
  name?: string;
  email?: string;
  roleLabel?: string;
}

interface VacancyNotificationsEditorProps {
  employerId?: string | number | null;
  projectId?: string;
  companyMembers: VacancyTeamOption[];
  creatorName?: string;
  creatorId?: string;
  responsibleIds: string[];
  onResponsibleIdsChange: (nextIds: string[]) => void;
  onOpenResponsiblesModal?: () => void;
  rawNotificationsConfig: any;
  onNotificationsConfigChange: (next: VacancyNotificationsConfig) => void;
}

function normId(val?: string | null): string {
  return String(val || "").trim().replace(/^emp-?/i, "").trim();
}

export default function VacancyNotificationsEditor({
  employerId,
  projectId,
  companyMembers,
  creatorName,
  creatorId,
  responsibleIds,
  onResponsibleIdsChange,
  onOpenResponsiblesModal,
  rawNotificationsConfig,
  onNotificationsConfigChange,
}: VacancyNotificationsEditorProps) {
  const { config: profileConfig, sendTestEvent } = usePushNotifications({
    role: "employer",
    employerId,
  });

  const [testingKeyChannel, setTestingKeyChannel] = useState<string | null>(null);
  const [eventTestResults, setEventTestResults] = useState<Record<string, { ok: boolean; text: string }>>({});

  const vacCfg = useMemo(
    () => normalizeVacancyNotificationsConfig(rawNotificationsConfig, profileConfig),
    [rawNotificationsConfig, profileConfig]
  );

  // Merge company team members with creator fallback and any already-selected IDs
  const selectableMembers = useMemo<VacancyTeamOption[]>(() => {
    const out: VacancyTeamOption[] = [];
    const seen = new Set<string>();
    const add = (m: VacancyTeamOption) => {
      const k = normId(m.public_id || m.id);
      if (!k || seen.has(k)) return;
      seen.add(k);
      out.push(m);
    };
    for (const m of companyMembers || []) add(m);
    if (creatorId || employerId) {
      const cid = String(creatorId || employerId);
      add({
        id: cid,
        public_id: normId(cid),
        name: creatorName || `Аккаунт #${normId(cid)}`,
        roleLabel: "Создатель вакансии",
      });
    }
    for (const sid of responsibleIds || []) {
      const k = normId(sid);
      if (k && !seen.has(k)) {
        add({
          id: sid,
          public_id: k,
          name: `Менеджер #${k}`,
          roleLabel: "Ответственный",
        });
      }
    }
    return out;
  }, [companyMembers, creatorId, creatorName, employerId, responsibleIds]);

  const normalizedSelectedSet = useMemo(() => {
    return new Set((responsibleIds || []).map((x) => normId(x)).filter(Boolean));
  }, [responsibleIds]);

  const toggleResponsibleMember = (member: VacancyTeamOption) => {
    const targetToken = String(member.public_id || member.id).trim();
    const targetNorm = normId(targetToken);
    if (!targetNorm) return;

    const currentlySelected = normalizedSelectedSet.has(targetNorm);
    if (currentlySelected) {
      const filtered = (responsibleIds || []).filter((x) => normId(x) !== targetNorm);
      // Keep at least one responsible selected
      if (filtered.length === 0) return;
      onResponsibleIdsChange(filtered);
    } else {
      onResponsibleIdsChange([...(responsibleIds || []), targetToken]);
    }
  };

  const handleToggleCustomMode = (checked: boolean) => {
    if (checked) {
      // Seed custom matrix from live profile config if vacancy didn't have custom values yet
      const seeded = normalizeVacancyNotificationsConfig(
        {
          ...(typeof rawNotificationsConfig === "object" && rawNotificationsConfig ? rawNotificationsConfig : {}),
          custom_enabled: true,
          channels:
            rawNotificationsConfig?.channels || {
              bell: profileConfig.channels.bell,
              telegram: profileConfig.channels.telegram,
              push: profileConfig.channels.push,
            },
          event_channels: rawNotificationsConfig?.event_channels || profileConfig.event_channels,
          events: rawNotificationsConfig?.events || profileConfig.events,
        },
        profileConfig
      );
      onNotificationsConfigChange({ ...seeded, custom_enabled: true });
    } else {
      onNotificationsConfigChange({
        ...vacCfg,
        custom_enabled: false,
      });
    }
  };

  const handleCopyTargetsFromProfile = () => {
    onNotificationsConfigChange({
      ...vacCfg,
      custom_enabled: true,
      telegram_user_ids: profileConfig.telegram_user_ids || "",
      telegram_group_ids: profileConfig.telegram_group_ids || "",
      telegram_channel_ids: profileConfig.telegram_channel_ids || "",
    });
  };

  const toggleVacancyGlobalChannel = (channel: NotificationChannelKey) => {
    if (!vacCfg.custom_enabled) return;
    onNotificationsConfigChange({
      ...vacCfg,
      channels: {
        ...vacCfg.channels,
        [channel]: !vacCfg.channels[channel],
      },
    });
  };

  const toggleVacancyEventChannel = (eventKey: string, channel: NotificationChannelKey) => {
    if (!vacCfg.custom_enabled) return;
    const cur = vacCfg.event_channels[eventKey] || { bell: true, telegram: true, push: true };
    const nextVal = !cur[channel];
    onNotificationsConfigChange({
      ...vacCfg,
      events: {
        ...vacCfg.events,
        ...(channel === "telegram" ? { [eventKey]: nextVal } : {}),
      },
      event_channels: {
        ...vacCfg.event_channels,
        [eventKey]: {
          ...cur,
          [channel]: nextVal,
        },
      },
    });
  };

  const handleTestVacancyEvent = async (eventKey: string, channel: NotificationChannelKey) => {
    const busyId = `${eventKey}:${channel}`;
    setTestingKeyChannel(busyId);
    const res = await sendTestEvent({
      eventKey,
      channel,
      projectId,
      vacancyCustomEnabled: vacCfg.custom_enabled,
      responsibleIdsOverride: responsibleIds,
      telegramTargetsOverride: vacCfg.custom_enabled
        ? {
            telegram_user_ids: vacCfg.telegram_user_ids,
            telegram_group_ids: vacCfg.telegram_group_ids,
            telegram_channel_ids: vacCfg.telegram_channel_ids,
          }
        : undefined,
    });
    setEventTestResults((prev) => ({
      ...prev,
      [eventKey]: { ok: res.ok, text: res.message },
    }));
    setTestingKeyChannel(null);
  };

  const tgValidation = useMemo(
    () =>
      validateTelegramTargetsInput(
        vacCfg.telegram_user_ids,
        vacCfg.telegram_group_ids,
        vacCfg.telegram_channel_ids
      ),
    [vacCfg.telegram_user_ids, vacCfg.telegram_group_ids, vacCfg.telegram_channel_ids]
  );

  const profileTargetsSummary = [
    profileConfig.telegram_user_ids ? `Личные ID: ${profileConfig.telegram_user_ids}` : "",
    profileConfig.telegram_group_ids ? `Группы: ${profileConfig.telegram_group_ids}` : "",
    profileConfig.telegram_channel_ids ? `Каналы: ${profileConfig.telegram_channel_ids}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const channelsMeta: Array<{ key: NotificationChannelKey; label: string; icon: React.ReactNode }> = [
    { key: "bell", label: "Колокольчик", icon: <Bell className="w-4 h-4 shrink-0" /> },
    { key: "push", label: "Push", icon: <Smartphone className="w-4 h-4 shrink-0" /> },
    { key: "telegram", label: "Telegram", icon: <Send className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <div className="bg-transparent border border-white/20 rounded-2xl p-4 sm:p-5 space-y-4 backdrop-blur-xl text-left">
      {/* Header + Custom Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="space-y-1 min-w-0">
          <h3 className="text-base font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#E7C768] shrink-0" />
            <span>Оповещения по этой вакансии (Telegram, Колокольчик, Push)</span>
          </h3>
          <p className="text-[14px] text-slate-300 leading-snug">
            {vacCfg.custom_enabled
              ? "Включены индивидуальные правила именно для этой вакансии."
              : "Действуют настройки из профиля выбранных ответственных менеджеров."}
          </p>
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={vacCfg.custom_enabled}
          onClick={() => handleToggleCustomMode(!vacCfg.custom_enabled)}
          className={`cursor-pointer px-3.5 py-2 min-h-[44px] rounded-xl border text-[14px] font-semibold transition inline-flex items-center gap-2 shrink-0 ${
            vacCfg.custom_enabled
              ? "bg-gradient-to-r from-[#FFE580] via-[#E7C768] to-[#C8A038] text-[#17344F] border-[#E7C768]"
              : "bg-transparent text-white border-white/25 hover:bg-white/10"
          }`}
        >
          <span
            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
              vacCfg.custom_enabled
                ? "border-[#17344F]/50 bg-[#17344F]/15 text-[#17344F]"
                : "border-white/40 text-transparent"
            }`}
          >
            {vacCfg.custom_enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
          <span>Индивидуальные настройки</span>
        </button>
      </div>

      {/* Block 1: Responsible Managers Selector (1 or multiple) */}
      <div className="bg-transparent border border-white/15 rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#E7C768] shrink-0" />
            <span className="text-[14px] font-bold text-[#F4EE8E]">
              Ответственные за вакансию ({normalizedSelectedSet.size}):
            </span>
          </div>
          {onOpenResponsiblesModal && (
            <button
              type="button"
              onClick={onOpenResponsiblesModal}
              className="cursor-pointer bg-transparent hover:bg-white/10 border border-white/25 hover:border-[#E7C768] text-white text-[14px] font-semibold px-3 py-1.5 min-h-[38px] rounded-xl transition inline-flex items-center gap-1.5"
            >
              <UserCheck className="w-4 h-4 text-[#E7C768]" />
              <span>Выбрать в списке команды</span>
            </button>
          )}
        </div>

        <p className="text-[14px] text-slate-300 leading-snug">
          Выберите одного или нескольких менеджеров, которым будут приходить уведомления в Колокольчик, Push и Telegram (если не заданы отдельные чаты вакансии).
        </p>

        <div className="flex flex-wrap gap-2">
          {selectableMembers.map((m) => {
            const key = normId(m.public_id || m.id);
            const active = normalizedSelectedSet.has(key);
            return (
              <button
                key={key}
                type="button"
                role="checkbox"
                aria-checked={active}
                onClick={() => toggleResponsibleMember(m)}
                className={`cursor-pointer px-3 py-2 min-h-[42px] rounded-xl border text-[14px] font-semibold transition inline-flex items-center gap-2 max-w-full ${
                  active
                    ? "bg-gradient-to-r from-[#FFE580] via-[#E7C768] to-[#C8A038] text-[#17344F] border-[#E7C768]"
                    : "bg-transparent text-white border-white/25 hover:bg-white/10"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                    active
                      ? "border-[#17344F]/50 bg-[#17344F]/15 text-[#17344F]"
                      : "border-white/40 text-transparent"
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
                <span className="truncate">{m.name || m.email || `Менеджер #${key}`}</span>
                <span className={`text-[14px] opacity-80 ${active ? "text-[#17344F]" : "text-slate-300"}`}>
                  ({m.roleLabel || "Менеджер"})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Block 2: Profile Inheritance Notice OR Custom Telegram Targets */}
      {!vacCfg.custom_enabled ? (
        <div className="bg-transparent border border-[#E7C768]/45 rounded-2xl p-3.5 sm:p-4 space-y-2 backdrop-blur-md">
          <div className="flex items-start gap-2.5 text-[14px] text-[#F4EE8E]">
            <Info className="w-4 h-4 text-[#E7C768] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                Галочки каналов и этапов ниже синхронизированы с вашим профилем работодателя.
              </div>
              <div className="text-slate-200">
                {profileTargetsSummary
                  ? `Цели Telegram профиля: ${profileTargetsSummary}.`
                  : "В профиле пока не заданы личные ID, группы или каналы Telegram — укажите их в редактировании профиля или включите «Индивидуальные настройки»."}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-transparent border border-white/15 rounded-2xl p-3.5 sm:p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] font-bold text-[#F4EE8E]">
              Куда отправлять в Telegram по этой вакансии:
            </span>
            <button
              type="button"
              onClick={handleCopyTargetsFromProfile}
              className="cursor-pointer bg-transparent hover:bg-white/10 border border-white/25 hover:border-[#E7C768] text-white text-[14px] font-semibold px-3 py-1.5 min-h-[38px] rounded-xl transition inline-flex items-center gap-1.5"
            >
              <Copy className="w-4 h-4 text-[#E7C768]" />
              <span>Скопировать чаты из профиля</span>
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[14px] text-slate-200 font-bold mb-1">
                Личные чаты Telegram (ID пользователей через запятую):
              </label>
              <input
                type="text"
                value={vacCfg.telegram_user_ids}
                onChange={(e) =>
                  onNotificationsConfigChange({ ...vacCfg, telegram_user_ids: e.target.value })
                }
                placeholder="например: 123456789, 987654321 (оставьте пустым для чатов ответственных)"
                className="w-full bg-transparent border border-white/20 rounded-xl px-3.5 py-2.5 text-[14px] text-white font-mono placeholder-slate-400 focus:outline-none focus:border-[#E7C768] transition-colors"
              />
            </div>

            <div>
              <label className="block text-[14px] text-slate-200 font-bold mb-1">
                Групповые чаты (ID супергрупп вида -100... через запятую):
              </label>
              <input
                type="text"
                value={vacCfg.telegram_group_ids}
                onChange={(e) =>
                  onNotificationsConfigChange({ ...vacCfg, telegram_group_ids: e.target.value })
                }
                placeholder="например: -1001234567890, -1009876543210"
                className="w-full bg-transparent border border-white/20 rounded-xl px-3.5 py-2.5 text-[14px] text-white font-mono placeholder-slate-400 focus:outline-none focus:border-[#E7C768] transition-colors"
              />
            </div>

            <div>
              <label className="block text-[14px] text-slate-200 font-bold mb-1">
                Публичные каналы / группы (@username, t.me или -100...):
              </label>
              <input
                type="text"
                value={vacCfg.telegram_channel_ids}
                onChange={(e) =>
                  onNotificationsConfigChange({ ...vacCfg, telegram_channel_ids: e.target.value })
                }
                placeholder="например: @hr_sales, https://t.me/vacancy_team"
                className="w-full bg-transparent border border-white/20 rounded-xl px-3.5 py-2.5 text-[14px] text-white font-mono placeholder-slate-400 focus:outline-none focus:border-[#E7C768] transition-colors"
              />
            </div>

            {tgValidation.hasErrors && (
              <div className="bg-transparent border border-[#E7C768]/70 rounded-xl px-3.5 py-2.5 text-[14px] text-[#F4EE8E] flex items-start gap-2 backdrop-blur-md">
                <Info className="w-4 h-4 text-[#E7C768] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  {tgValidation.personalInvalid.length > 0 && (
                    <div>
                      Личные ID: проверьте формат (<span className="font-mono">{tgValidation.personalInvalid.join(", ")}</span>) — нужны положительные числа.
                    </div>
                  )}
                  {tgValidation.groupInvalid.length > 0 && (
                    <div>
                      Группы: проверьте формат (<span className="font-mono">{tgValidation.groupInvalid.join(", ")}</span>) — нужны ID с минусом (<span className="font-mono">-100...</span>).
                    </div>
                  )}
                  {tgValidation.channelInvalid.length > 0 && (
                    <div>
                      Каналы: проверьте формат (<span className="font-mono">{tgValidation.channelInvalid.join(", ")}</span>) — допустимы <span className="font-mono">@username</span>, ссылки <span className="font-mono">t.me/...</span> или <span className="font-mono">-100...</span>.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Block 3: Global Channel Switches for Vacancy */}
      <div className="bg-transparent border border-white/15 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
        <div className="text-[14px] font-bold text-[#F4EE8E]">
          Каналы уведомлений по вакансии:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {channelsMeta.map((ch) => {
            const active = Boolean(vacCfg.channels[ch.key]);
            return (
              <button
                key={ch.key}
                type="button"
                role="checkbox"
                aria-checked={active}
                disabled={!vacCfg.custom_enabled}
                onClick={() => toggleVacancyGlobalChannel(ch.key)}
                className={`px-3 py-2.5 min-h-[44px] rounded-xl border text-[14px] font-bold transition flex items-center justify-center gap-2 ${
                  !vacCfg.custom_enabled ? "opacity-75 cursor-default" : "cursor-pointer"
                } ${
                  active
                    ? "bg-gradient-to-r from-[#FFE580] via-[#E7C768] to-[#C8A038] text-[#17344F] border-[#E7C768]"
                    : "bg-transparent text-white border-white/25 hover:bg-white/10"
                }`}
              >
                {ch.icon}
                <span>{ch.label}</span>
                <span className="text-[14px] font-normal">
                  ({active ? "вкл" : "выкл"})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Block 4: Per-Event Bell / Push / Telegram Checkboxes + Test Buttons */}
      <div className="space-y-2.5">
        <div className="text-[14px] font-bold text-[#F4EE8E]">
          События по вакансии и тестовая отправка:
        </div>
        <div className="space-y-2.5">
          {VACANCY_EVENT_DESCRIPTORS.map((ev) => {
            const mat = vacCfg.event_channels[ev.key] || { bell: true, telegram: true, push: true };
            return (
              <div
                key={ev.key}
                className="bg-transparent border border-white/15 rounded-2xl p-3.5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[14px] font-bold text-white break-words">{ev.title}</div>
                    <div className="text-[14px] text-slate-300 break-words">{ev.description}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {channelsMeta.map((ch) => {
                      const globalOff = !vacCfg.channels[ch.key];
                      const active = Boolean(mat[ch.key]) && !globalOff;
                      const locked = !vacCfg.custom_enabled || globalOff;
                      return (
                        <button
                          key={ch.key}
                          type="button"
                          role="checkbox"
                          aria-checked={active}
                          disabled={locked}
                          onClick={() => toggleVacancyEventChannel(ev.key, ch.key)}
                          className={`px-3 py-2 min-h-[42px] rounded-xl text-[14px] font-semibold border transition inline-flex items-center gap-2 ${
                            locked ? "opacity-65 cursor-default" : "cursor-pointer"
                          } ${
                            active
                              ? "border-[#E7C768] text-[#17344F] bg-gradient-to-r from-[#FFE580] via-[#E7C768] to-[#C8A038]"
                              : "border-white/25 text-white bg-transparent hover:bg-white/10"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                              active
                                ? "border-[#17344F]/50 bg-[#17344F]/15 text-[#17344F]"
                                : "border-white/40 bg-transparent text-transparent"
                            }`}
                          >
                            {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                          <span>{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Per-Event Test Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-[14px] text-slate-300">Проверить отправку по вакансии:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={testingKeyChannel !== null}
                      onClick={() => void handleTestVacancyEvent(ev.key, "telegram")}
                      className="cursor-pointer bg-transparent hover:bg-white/10 border border-white/25 hover:border-[#E7C768] text-white text-[14px] font-semibold px-3 py-1.5 min-h-[38px] rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {testingKeyChannel === `${ev.key}:telegram` ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#E7C768]" />
                      ) : (
                        <Send className="w-4 h-4 text-[#E7C768]" />
                      )}
                      <span>Тест Telegram</span>
                    </button>
                    <button
                      type="button"
                      disabled={testingKeyChannel !== null}
                      onClick={() => void handleTestVacancyEvent(ev.key, "bell")}
                      className="cursor-pointer bg-transparent hover:bg-white/10 border border-white/25 hover:border-[#E7C768] text-white text-[14px] font-semibold px-3 py-1.5 min-h-[38px] rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {testingKeyChannel === `${ev.key}:bell` ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#E7C768]" />
                      ) : (
                        <Bell className="w-4 h-4 text-[#E7C768]" />
                      )}
                      <span>Тест Колокольчик</span>
                    </button>
                    <button
                      type="button"
                      disabled={testingKeyChannel !== null}
                      onClick={() => void handleTestVacancyEvent(ev.key, "push")}
                      className="cursor-pointer bg-transparent hover:bg-white/10 border border-white/25 hover:border-[#E7C768] text-white text-[14px] font-semibold px-3 py-1.5 min-h-[38px] rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {testingKeyChannel === `${ev.key}:push` ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#E7C768]" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-[#E7C768]" />
                      )}
                      <span>Тест Push</span>
                    </button>
                  </div>
                </div>

                {eventTestResults[ev.key] && (
                  <div className="bg-transparent border border-[#E7C768]/60 rounded-xl px-3.5 py-2 text-[14px] text-[#F4EE8E] flex items-start gap-2 backdrop-blur-md">
                    <CheckCircle2 className="w-4 h-4 text-[#E7C768] shrink-0 mt-0.5" />
                    <span className="leading-snug break-words">{eventTestResults[ev.key].text}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
