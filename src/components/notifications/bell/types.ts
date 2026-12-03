export interface RichScoreRow {
  label: string;
  score: string;
  status: string;
}

export interface RichFinanceRow {
  label: string;
  from: string;
  to: string;
  delta: string;
}

export interface RichSection {
  title: string;
  summary?: string;
  items?: string[];
  expanded?: boolean;
}

export interface RichContactInfo {
  phone?: string;
  email?: string;
  telegram?: string;
}

export interface RichNotificationMeta {
  transaction_id?: string;
  amount_rr?: number;
  amount_limits?: number;
  type?: string;
  type_balance?: string;
  type_limits?: string;
  limit_label?: string;
  description?: string;
  note?: string;
  decision?: string;
  wallet_id?: string;
  company_name?: string;
  company_url?: string;
  vacancy_name?: string;
  vacancy_url?: string;
  candidate_id?: string;
  candidateId?: string;
  candidate_name?: string;
  avatar_url?: string | null;
  collage_urls?: string[];
  resume_url?: string | null;
  resume_name?: string | null;
  resume_is_external?: boolean;
  audio_url?: string | null;
  contacts?: RichContactInfo;
  scores_table?: RichScoreRow[];
  finance_rows?: RichFinanceRow[];
  sections?: RichSection[];
  verdict?: string | null;
  recommendation?: string | null;
  markdown_body?: string | null;
  crm_url?: string | null;
  button_text?: string | null;
  image_url?: string | null;
  format?: string | null;
  [key: string]: any;
}

export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
  meta?: RichNotificationMeta;
};

export function formatTimeAgo(isoString: string): string {
  try {
    const time = new Date(isoString).getTime();
    if (isNaN(time)) return "Недавно";
    const diff = Math.max(0, Date.now() - time);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Только что";
    if (mins < 60) return `${mins} мин. назад`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} ч. назад`;
    const days = Math.floor(hours / 24);
    return `${days} дн. назад`;
  } catch {
    return "Недавно";
  }
}

export function formatFullDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export function extractCandidateId(item: NotificationItem | null): string | null {
  if (!item) return null;
  if (item.meta?.candidate_id) return String(item.meta.candidate_id);
  if (item.meta?.candidateId) return String(item.meta.candidateId);
  if ((item as any).candidate_id) return String((item as any).candidate_id);
  if (item.link) {
    const qMatch = item.link.match(/[?&]candidate=([^&]+)/i);
    if (qMatch) return decodeURIComponent(qMatch[1]);
    const cMatch = item.link.match(/\/(?:candidates?|c)\/([a-zA-Z0-9_-]+)/i);
    if (cMatch) return decodeURIComponent(cMatch[1]);
  }
  return null;
}

export function isTransactionNotification(item: NotificationItem | null): boolean {
  if (!item) return false;
  if (
    item.kind === "transaction" ||
    item.kind === "limits" ||
    item.kind === "balance" ||
    item.kind === "billing" ||
    item.kind === "topup" ||
    item.kind === "profile" ||
    item.kind === "low_balance_rr" ||
    item.kind === "low_general_limits" ||
    item.kind === "low_vacancy_limits"
  ) {
    return true;
  }
  if (item.id && (item.id.startsWith("tx_") || item.id.startsWith("tr_"))) {
    return true;
  }
  if (
    item.meta &&
    (item.meta.transaction_id ||
      item.meta.amount_rr !== undefined ||
      item.meta.amount_limits !== undefined ||
      item.meta.wallet_id ||
      (Array.isArray(item.meta.finance_rows) && item.meta.finance_rows.length > 0))
  ) {
    return true;
  }
  return false;
}

export function isCandidateProgressionNotification(item: NotificationItem | null): boolean {
  if (!item) return false;
  if (isTransactionNotification(item)) return false;
  if (extractCandidateId(item)) return true;
  const k = (item.kind || "").toLowerCase();
  if (
    [
      "candidate",
      "new_candidate",
      "interview",
      "interview_stage",
      "interview_stages",
      "interview_reject",
      "interview_success",
      "training",
      "training_progress",
      "certificate_ready",
      "certificate_issued",
      "hire_decision",
      "stage",
      "test",
      "candidate_stage",
      "candidate_interview",
      "candidate_training",
    ].includes(k)
  ) {
    return true;
  }
  const title = (item.title || "").toLowerCase();
  const body = (item.body || "").toLowerCase();
  if (
    title.includes("кандидат") ||
    title.includes("собеседован") ||
    title.includes("интервью") ||
    title.includes("обучен") ||
    title.includes("этап") ||
    body.includes("кандидат") ||
    body.includes("интервью") ||
    body.includes("обучен") ||
    body.includes("этап")
  ) {
    return Boolean(item.link || extractCandidateId(item));
  }
  return false;
}

export function hasRichMetaBlocks(meta?: RichNotificationMeta | null): boolean {
  if (!meta) return false;
  return Boolean(
    meta.company_url ||
      meta.vacancy_url ||
      meta.company_name ||
      meta.vacancy_name ||
      meta.candidate_name ||
      meta.avatar_url ||
      (Array.isArray(meta.collage_urls) && meta.collage_urls.length > 0) ||
      (meta.contacts && (meta.contacts.phone || meta.contacts.email || meta.contacts.telegram)) ||
      (Array.isArray(meta.scores_table) && meta.scores_table.length > 0) ||
      (Array.isArray(meta.finance_rows) && meta.finance_rows.length > 0) ||
      (Array.isArray(meta.sections) && meta.sections.length > 0) ||
      meta.verdict ||
      meta.recommendation ||
      meta.resume_url ||
      meta.audio_url
  );
}

export function resolveBellCrmHref(
  detail: NotificationItem | null,
  employerId?: string | null
): string {
  if (!detail) return "";
  const candId = extractCandidateId(detail);
  const rawCrmLink = String(detail.meta?.crm_url || detail.link || "").trim();

  // Extract employer public id either from passed prop or from raw link (/emp100755.../crm)
  const cleanPropEmp = String(employerId || "").replace(/\D+/g, "");
  const linkEmpMatch = rawCrmLink.match(/\/emp(\d+)\//i);
  const empNum = cleanPropEmp || (linkEmpMatch ? linkEmpMatch[1] : "");

  let resolved = rawCrmLink;
  if (resolved) {
    // Repair legacy /emp/crm -> /emp<pub>/crm while preserving candidate domain origin
    if (empNum && /\/emp\/crm\b/i.test(resolved)) {
      resolved = resolved.replace(/\/emp\/crm\b/i, `/emp${empNum}/crm`);
    }
    if (candId && !/[?&]candidate=/i.test(resolved)) {
      resolved = `${resolved}${resolved.includes("?") ? "&" : "?"}candidate=${encodeURIComponent(candId)}`;
    }
    return resolved;
  }

  if (candId && empNum) {
    return `/emp${empNum}/crm?candidate=${encodeURIComponent(candId)}`;
  }
  return "";
}

