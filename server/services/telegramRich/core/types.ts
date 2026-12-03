export type RichButtonStyle = "primary" | "success" | "danger";

export interface RichButton {
  type: "url" | "copy_text";
  label: string;
  url?: string;
  copy_text?: string;
  style?: RichButtonStyle;
}

export interface RichMediaAttachment {
  id: string;
  type: "photo" | "document" | "audio" | "video";
  /** Either an HTTP URL or an uploaded buffer attached via multipart attach://<id> */
  url?: string;
  buffer?: Buffer;
  filename?: string;
  mimeType?: string;
}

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

export interface CompanyVacancyLinks {
  companyId?: string | null;
  companyName: string;
  companyUrl: string;
  companyLogoUrl?: string | null;
  vacancyId?: string | null;
  vacancyName: string;
  vacancyUrl: string;
}

export interface RichNotificationMeta {
  company_name?: string;
  company_url?: string;
  vacancy_name?: string;
  vacancy_url?: string;
  candidate_id?: string;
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
  [key: string]: any;
}

export interface RichMessagePayload {
  markdown: string;
  media?: RichMediaAttachment[];
  fallbackHtml: string;
  fallbackButton?: { text: string; url: string };
}

export interface SendRichResult {
  ok: boolean;
  result?: any;
  error?: string;
  usedFallback?: boolean;
  usedLegacyHtml?: boolean;
}
