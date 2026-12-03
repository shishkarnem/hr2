import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Bell } from "lucide-react";
import { dbClient } from "@/lib/dbClient";
import { useRouter } from "@/components/RouterContext";
import { useLandingTheme } from "./LandingStyleEditor";
import NotificationDropdown from "./notifications/bell/NotificationDropdown";
import NotificationDetailModal from "./notifications/bell/NotificationDetailModal";
import type { NotificationItem } from "./notifications/bell/types";

export type { NotificationItem } from "./notifications/bell/types";

type Props = {
  employerId?: string | null;
  candidateId?: string | null;
  className?: string;
  activeTheme?: any;
};

export default function NotificationsBell({
  employerId,
  candidateId,
  className = "",
  activeTheme: propTheme,
}: Props) {
  const { navigate } = useRouter();
  const { activeTheme: hookTheme } = useLandingTheme(propTheme);
  const theme = propTheme || hookTheme;
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [detail, setDetail] = useState<NotificationItem | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const getEffectiveEmployerId = useCallback((): string => {
    if (employerId) return String(employerId);
    try {
      const uStr = localStorage.getItem("emp_user");
      if (uStr) {
        const u = JSON.parse(uStr);
        if (u?.publicId || u?.public_id || u?.employerId || u?.id) {
          return String(u.publicId || u.public_id || u.employerId || u.id);
        }
      }
    } catch {}
    return "";
  }, [employerId]);

  const getEffectiveCandidateId = useCallback((): string => {
    if (candidateId) return String(candidateId);
    try {
      const cStr = localStorage.getItem("cand_session");
      if (cStr) {
        const c = JSON.parse(cStr);
        if (c?.public_id || c?.candidate_id || c?.publicId || c?.id) {
          return String(c.public_id || c.candidate_id || c.publicId || c.id);
        }
      }
      const rawId = localStorage.getItem("cand_session_id");
      if (rawId) return rawId.replace(/^candidate/i, "").replace(/^cand/i, "");
    } catch {}
    return "";
  }, [candidateId]);

  const buildAuthHeaders = useCallback(() => {
    const candId = getEffectiveCandidateId();
    const empId = candId ? "" : getEffectiveEmployerId();
    const empToken = candId
      ? ""
      : localStorage.getItem("emp_token") || localStorage.getItem("employer_auth_token") || "";
    const candToken = candId
      ? (() => {
          try {
            const raw = localStorage.getItem("cand_session");
            if (raw) return (JSON.parse(raw) as any)?.token || candId;
          } catch {}
          return candId;
        })()
      : "";

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (candId) {
      headers["x-candidate-id"] = candId;
      if (candToken) headers["x-candidate-token"] = candToken;
    } else {
      if (empToken) {
        headers["Authorization"] = `Bearer ${empToken}`;
        headers["x-employer-token"] = empToken;
      }
      if (empId) headers["x-employer-id"] = empId;
    }
    return { candId, empId, headers };
  }, [getEffectiveCandidateId, getEffectiveEmployerId]);

  const loadNotifications = useCallback(async () => {
    try {
      const { candId, empId, headers } = buildAuthHeaders();
      const queryUrl = candId
        ? `/api/notifications?candidate_id=${encodeURIComponent(candId)}&limit=100`
        : `/api/notifications?employer_id=${encodeURIComponent(empId)}&limit=100`;

      const resp = await fetch(queryUrl, { headers }).catch(() => null);
      if (resp && resp.ok) {
        const json = await resp.json();
        if (json && Array.isArray(json.items)) {
          setItems(json.items);
          setUnread(Number(json.unread || 0));
          return;
        }
      }

      if (!candId) {
        const { data } = await (dbClient as any).rpc("notifications_list", {
          _limit: 100,
          employer_id: empId,
        });
        if (data && typeof data === "object") {
          setItems(Array.isArray(data.items) ? data.items : []);
          setUnread(Number(data.unread || 0));
        }
      }
    } catch (e) {
      console.warn("[NotificationsBell] Failed to fetch notifications:", e);
    } finally {
      setLoading(false);
    }
  }, [buildAuthHeaders]);

  useEffect(() => {
    loadNotifications();
    const handleRefresh = () => loadNotifications();
    window.addEventListener("refresh-balance", handleRefresh);
    window.addEventListener("balance-updated", handleRefresh);
    window.addEventListener("notifications-refresh", handleRefresh);
    const interval = setInterval(loadNotifications, 30000);
    return () => {
      window.removeEventListener("refresh-balance", handleRefresh);
      window.removeEventListener("balance-updated", handleRefresh);
      window.removeEventListener("notifications-refresh", handleRefresh);
      clearInterval(interval);
    };
  }, [loadNotifications]);

  useEffect(() => {
    try {
      const channel = dbClient
        .channel("bell-notifications-feed")
        .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => {
          loadNotifications();
        })
        .subscribe();
      return () => {
        dbClient.removeChannel(channel);
      };
    } catch {}
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleDocClick);
    return () => document.removeEventListener("mousedown", handleDocClick);
  }, [open]);

  const handleItemClick = async (item: NotificationItem) => {
    if (!item.read_at) {
      const { candId, empId, headers } = buildAuthHeaders();
      try {
        await fetch("/api/notifications/mark-read", {
          method: "POST",
          headers,
          body: JSON.stringify({ ids: [item.id], employer_id: empId, candidate_id: candId }),
        }).catch(() => null);

        if (!candId) {
          await (dbClient as any)
            .rpc("notifications_mark_read", { _ids: [item.id], employer_id: empId })
            .catch(() => null);
        }
      } catch {}

      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, read_at: new Date().toISOString() } : x))
      );
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    setDetail({ ...item, read_at: item.read_at || new Date().toISOString() });
  };

  const handleMarkAllRead = async () => {
    const { candId, empId, headers } = buildAuthHeaders();
    try {
      await fetch("/api/notifications/mark-read", {
        method: "POST",
        headers,
        body: JSON.stringify({ employer_id: empId, candidate_id: candId }),
      }).catch(() => null);

      if (!candId) {
        await (dbClient as any)
          .rpc("notifications_mark_read", { _ids: null, employer_id: empId })
          .catch(() => null);
      }
    } catch {}

    setItems((prev) => prev.map((x) => (x.read_at ? x : { ...x, read_at: new Date().toISOString() })));
    setUnread(0);
  };

  const iconColor = theme?.iconColor || "#E7C768";
  const boldColor = theme?.boldTextColor || "#F4EE8E";
  const btnRadius = theme?.btnBorderRadius != null ? `${theme.btnBorderRadius}px` : "12px";
  const containerRadius = theme?.containerBorderRadius != null ? `${theme.containerBorderRadius}px` : "16px";
  const containerBorder = theme?.containerBorderColor
    ? theme?.containerBorderOpacity != null && theme.containerBorderColor.startsWith("#")
      ? `${theme.containerBorderColor}${Math.round((theme.containerBorderOpacity / 100) * 255)
          .toString(16)
          .padStart(2, "0")}`
      : theme.containerBorderColor
    : "rgba(255, 255, 255, 0.25)";
  const isCandidateCabinet = Boolean(
    candidateId || (typeof window !== "undefined" && window.location.pathname.includes("/cand"))
  );
  const containerBlur = Math.min(16, Math.max(8, theme?.glassBlurPx ?? 12));

  const headingStyle: React.CSSProperties = useMemo(() => {
    if (!theme || theme?.headingsColorMode === "gradient-gold") {
      return {
        backgroundImage: "linear-gradient(to right, #F4EE8E, #E7C768, #D99E41)",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextFillColor: "transparent",
        color: "transparent",
      };
    }
    if (theme?.headingsColorMode === "gradient-silver") {
      return {
        backgroundImage: "linear-gradient(to right, #FFFFFF, #E2E8F0, #94A3B8)",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        WebkitTextFillColor: "transparent",
        color: "transparent",
      };
    }
    const solid = theme?.headingsSolidColor || "#FFFFFF";
    return { color: solid, WebkitTextFillColor: solid };
  }, [theme]);

  const activeBtnStyle: React.CSSProperties = {
    backgroundColor: theme?.btnActiveBgColor || "#E7C768",
    color: theme?.btnActiveTextColor || "#17344F",
    borderColor: theme?.btnBorderColor || "rgba(231, 199, 104, 0.6)",
    borderRadius: btnRadius,
  };

  const inactiveBtnStyle: React.CSSProperties = {
    backgroundColor: "transparent",
    color: theme?.btnInactiveTextColor || "#FFFFFF",
    borderColor: theme?.btnBorderColor || "rgba(255, 255, 255, 0.25)",
    borderRadius: btnRadius,
  };

  const activeBadgeColor = theme?.btnActiveBgColor || iconColor;

  return (
    <div className={`relative ${className}`} ref={wrapRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) loadNotifications();
        }}
        aria-label="Уведомления и транзакции"
        title="Уведомления и транзакции"
        className="relative inline-flex items-center justify-center w-10 h-10 bg-transparent backdrop-blur-xl transition active:scale-95 shadow-md cursor-pointer border"
        style={{
          borderColor: theme?.btnBorderColor || containerBorder,
          borderRadius: btnRadius,
          color: iconColor,
        }}
      >
        <Bell className="w-5 h-5" style={{ color: iconColor }} />
        {unread > 0 && (
          <span
            className="landing-btn-active absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 text-[14px] font-black flex items-center justify-center shadow-lg leading-none border transition-all z-20"
            style={{
              backgroundColor: theme?.btnActiveBgColor || "#FFFFFF",
              color: theme?.btnActiveTextColor || "#000000",
              WebkitTextFillColor: theme?.btnActiveTextColor || "#000000",
              borderColor: theme?.btnBorderColor || "rgba(255, 255, 255, 0.25)",
              borderRadius: theme?.btnBorderRadius != null ? `${theme.btnBorderRadius}px` : "0px",
            }}
          >
            <span
              style={{
                color: theme?.btnActiveTextColor || "#000000",
                WebkitTextFillColor: theme?.btnActiveTextColor || "#000000",
              }}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          </span>
        )}
      </button>

      {open && (
        <NotificationDropdown
          items={items}
          loading={loading}
          unread={unread}
          containerRadius={containerRadius}
          containerBorder={containerBorder}
          containerBlur={containerBlur}
          btnRadius={btnRadius}
          iconColor={iconColor}
          boldColor={boldColor}
          activeBadgeColor={activeBadgeColor}
          headingStyle={headingStyle}
          onMarkAllRead={handleMarkAllRead}
          onItemClick={handleItemClick}
          onClose={() => setOpen(false)}
        />
      )}

      {detail && (
        <NotificationDetailModal
          detail={detail}
          isCandidateCabinet={isCandidateCabinet}
          employerId={getEffectiveEmployerId()}
          containerRadius={containerRadius}
          containerBorder={containerBorder}
          containerBlur={containerBlur}
          btnRadius={btnRadius}
          iconColor={iconColor}
          boldColor={boldColor}
          headingStyle={headingStyle}
          activeBtnStyle={activeBtnStyle}
          inactiveBtnStyle={inactiveBtnStyle}
          onClose={() => setDetail(null)}
          onNavigate={navigate}
        />
      )}
    </div>
  );
}
