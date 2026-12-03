import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Radio, Users, WifiOff } from "lucide-react";
import { getAuthHeaders } from "@/lib/dbClient";
import { PortalDropdown } from "../menu/PortalDropdown";
import { OnlineTeamUser } from "./useContractCollab";

interface CollabPresenceBarProps {
  companyId: string;
  templateId?: string;
  connected: boolean;
  onlineUsers: OnlineTeamUser[];
  awareness: any;
  onJumpToClientCaret?: (clientId: number) => void;
}

export default function CollabPresenceBar({
  companyId,
  templateId,
  connected,
  onlineUsers,
  awareness,
  onJumpToClientCaret,
}: CollabPresenceBarProps) {
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [awarenessUsers, setAwarenessUsers] = useState<Array<{ clientId: number; name: string; color: string; employerId?: string }>>([]);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!awareness) return;
    const syncList = () => {
      const states = awareness.getStates() as Map<number, any>;
      const list: Array<{ clientId: number; name: string; color: string; employerId?: string }> = [];
      states.forEach((st, cid) => {
        if (st?.user) {
          list.push({
            clientId: cid,
            name: String(st.user.name || "Коллега"),
            color: String(st.user.color || "#E7C768"),
            employerId: st.user.employerId,
          });
        }
      });
      setAwarenessUsers(list);
    };
    syncList();
    awareness.on("change", syncList);
    return () => awareness.off("change", syncList);
  }, [awareness]);

  useEffect(() => {
    if (!teamOpen || !companyId) return;
    fetch(
      `/api/companies/${encodeURIComponent(companyId)}/contracts/team-presence?templateId=${encodeURIComponent(
        templateId || "new"
      )}`,
      { headers: getAuthHeaders() }
    )
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.team)) setTeamMembers(d.team);
      })
      .catch(() => {});
  }, [teamOpen, companyId, templateId]);

  const copyContractLink = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Статус онлайн WebSocket */}
      <div
        className={`px-3 py-1.5 rounded-xl border text-[14px] font-semibold flex items-center gap-1.5 ${
          connected ? "border-[#E7C768]/60 text-[#F4EE8E]" : "border-white/25 text-white/80"
        }`}
      >
        {connected ? (
          <Radio className="w-4 h-4 text-[#E7C768] animate-pulse" />
        ) : (
          <WifiOff className="w-4 h-4 text-white/70" />
        )}
        <span>{connected ? `Онлайн (${Math.max(1, onlineUsers.length)})` : "Подключение..."}</span>
      </div>

      {/* Аватары активных соавторов (клик переводит к курсору коллеги) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {awarenessUsers.map((au) => {
          const initials = au.name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || "")
            .join("");
          return (
            <button
              key={au.clientId}
              type="button"
              onClick={() => onJumpToClientCaret?.(au.clientId)}
              title={`${au.name} — нажмите, чтобы перейти к месту правки`}
              style={{ borderColor: au.color }}
              className="px-2.5 py-1 rounded-xl border-2 text-[14px] font-semibold text-white flex items-center gap-1.5 hover:bg-white/10 transition cursor-pointer"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: au.color }}
              />
              <span className="max-w-[140px] truncate">{au.name || initials}</span>
            </button>
          );
        })}
      </div>

      {/* Кнопка команды и ссылки */}
      <button
        ref={btnRef}
        type="button"
        onClick={() => setTeamOpen((v) => !v)}
        className="px-3 py-1.5 rounded-xl border border-white/25 hover:border-[#E7C768] text-white text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
      >
        <Users className="w-4 h-4 text-[#E7C768]" />
        <span>Команда</span>
      </button>

      <PortalDropdown
        open={teamOpen}
        anchorEl={btnRef.current}
        onClose={() => setTeamOpen(false)}
        align="right"
        minWidth={320}
        maxWidth={380}
      >
        <div className="p-2.5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
            <span className="text-[14px] font-bold bg-gradient-to-r from-[#F4EE8E] via-[#E7C768] to-[#D99E41] bg-clip-text text-transparent">
              Команда компании в договоре
            </span>
            <button
              type="button"
              onClick={copyContractLink}
              className="px-2.5 py-1 rounded-xl border border-[#E7C768]/60 text-[#F4EE8E] text-[14px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Скопировано" : "Ссылка"}</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-[260px] overflow-y-auto custom-gold-scrollbar">
            {teamMembers.length === 0 ? (
              <div className="text-[14px] text-white/80 py-2">
                Пригласить коллег можно в карточке компании («Команда»). Все участники компании автоматически имеют доступ к онлайн-работе с договором.
              </div>
            ) : (
              teamMembers.map((tm) => (
                <div
                  key={tm.employerId}
                  className="p-2 rounded-xl border border-white/15 flex items-center justify-between gap-2 text-[14px]"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{tm.name}</div>
                    <div className="text-[14px] text-white/75">
                      {tm.role === "owner" ? "Владелец" : "Участник команды"}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg border text-[14px] shrink-0 ${
                      tm.online ? "border-[#E7C768] text-[#F4EE8E]" : "border-white/20 text-white/70"
                    }`}
                  >
                    {tm.online ? "В сети" : "Не в сети"}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </PortalDropdown>
    </div>
  );
}
