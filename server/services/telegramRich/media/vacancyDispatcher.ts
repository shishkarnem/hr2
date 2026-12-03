import type { PgDBWrapper } from "../../../db";
import { collectTelegramTargetsFromConfig, normalizeTelegramTargetKey } from "../../telegram";
import {
  isChannelEnabledForEvent,
  isVacancyChannelEnabledForEvent,
  parseNotificationsConfig,
  parseVacancyNotificationsConfig,
} from "../../push/pushService";
import { resolveVacancyResponsibleEmployers } from "../../notifications/vacancyResponsiblesResolver";
import type { RichMessagePayload } from "../core/types";
import { sendTelegramRichMessage } from "../core/client";

const memoryRichDedup = new Map<string, number>();

async function claimRichDedupSlot(
  db: PgDBWrapper,
  projectId: string,
  eventKey: string,
  dedupKey: string | undefined,
  normalizedChatId: string
): Promise<boolean> {
  if (!dedupKey || !normalizedChatId) return true;
  const fullKey = `${String(projectId)}::${String(eventKey || "event")}::${String(dedupKey)}::${normalizedChatId}`;
  const now = Date.now();

  if (memoryRichDedup.size > 500) {
    for (const [k, exp] of memoryRichDedup.entries()) {
      if (exp < now) memoryRichDedup.delete(k);
    }
  }
  const existingMem = memoryRichDedup.get(fullKey);
  if (existingMem && existingMem > now) return false;
  memoryRichDedup.set(fullKey, now + 180_000);

  try {
    const inserted = await db.get(
      `INSERT INTO telegram_notification_dedup (dedup_key, project_id, event_key, chat_id, created_at)
       VALUES (?, ?, ?, ?, NOW())
       ON CONFLICT (dedup_key) DO NOTHING
       RETURNING dedup_key`,
      [fullKey, String(projectId), String(eventKey || "event"), normalizedChatId]
    );
    return Boolean(inserted?.dedup_key);
  } catch {
    return true;
  }
}

export async function sendVacancyTelegramRichNotification(
  db: PgDBWrapper,
  projectId: string,
  buildPayload: (primaryEmpPub: string) => Promise<RichMessagePayload> | RichMessagePayload,
  options?: {
    eventKey?: string;
    dedupKey?: string;
  }
): Promise<{ sent: number; targets: string[] }> {
  const sentTargets: string[] = [];
  try {
    if (!db || !projectId) return { sent: 0, targets: [] };

    const cleanPid = String(projectId).replace(/^vac_?/i, "").trim();
    const proj = await db.get(
      `SELECT id, public_id, slug, employer_id, responsible_employer_id, responsible_employer_ids, company_id, role_name, notifications_config
       FROM projects
       WHERE id = ? OR CAST(public_id AS TEXT) = ? OR slug = ? OR id = ? OR CAST(public_id AS TEXT) = ?
       LIMIT 1`,
      [String(projectId), String(projectId), String(projectId), cleanPid, cleanPid]
    );

    const resolvedProjId = String(proj?.id || projectId);
    const responsibles = await resolveVacancyResponsibleEmployers(db, proj || { id: resolvedProjId });

    const primaryEmpPub = String(
      responsibles[0]?.public_id || responsibles[0]?.id || proj?.responsible_employer_id || proj?.employer_id || ""
    ).replace(/^emp-?/i, "");
    const primaryProfileCfg = responsibles[0]?.empRow
      ? parseNotificationsConfig(responsibles[0].empRow.notifications_config, "employer")
      : null;

    const targetMap = new Map<string, string>();
    const addTarget = (raw: string) => {
      const trimmed = String(raw || "").trim();
      const normKey = normalizeTelegramTargetKey(trimmed);
      if (trimmed && normKey && !targetMap.has(normKey)) {
        targetMap.set(normKey, trimmed);
      }
    };

    const vacCfg = parseVacancyNotificationsConfig(proj?.notifications_config, primaryProfileCfg);
    if (vacCfg.custom_enabled) {
      if (!isVacancyChannelEnabledForEvent(vacCfg, options?.eventKey || "", "telegram")) {
        return { sent: 0, targets: [] };
      }
      const customTargets = collectTelegramTargetsFromConfig(vacCfg);
      if (customTargets.length > 0) {
        for (const t of customTargets) addTarget(t);
      } else {
        // Custom vacancy toggles are ON, but no vacancy-specific Telegram chats were entered -> deliver to responsibles' chats
        for (const resp of responsibles) {
          const emp = resp.empRow;
          const empCfg = parseNotificationsConfig(emp?.notifications_config, "employer");
          for (const t of collectTelegramTargetsFromConfig(empCfg, emp?.telegram_chat_id)) {
            addTarget(t);
          }
        }
      }
    } else {
      for (const resp of responsibles) {
        const emp = resp.empRow;
        const empCfg = parseNotificationsConfig(emp?.notifications_config, "employer");
        if (!isChannelEnabledForEvent(empCfg, options?.eventKey || "", "telegram")) continue;
        for (const t of collectTelegramTargetsFromConfig(empCfg, emp?.telegram_chat_id)) {
          addTarget(t);
        }
      }
    }

    if (targetMap.size === 0) return { sent: 0, targets: [] };

    // Build payload once for all targets (so any binary media downloads happen once!)
    const payload = await buildPayload(primaryEmpPub);

    for (const [normKey, chatId] of targetMap.entries()) {
      const canSend = await claimRichDedupSlot(
        db,
        resolvedProjId,
        options?.eventKey || "vacancy_event",
        options?.dedupKey,
        normKey
      );
      if (!canSend) continue;

      try {
        const res = await sendTelegramRichMessage({ chatId, payload });
        if (res.ok) sentTargets.push(chatId);
      } catch (err: any) {
        console.error(`[TelegramRich] Vacancy send failed to ${chatId}:`, err?.message || err);
      }
    }
  } catch (err: any) {
    console.error("[TelegramRich] Error in sendVacancyTelegramRichNotification:", err?.message || err);
  }
  return { sent: sentTargets.length, targets: sentTargets };
}
