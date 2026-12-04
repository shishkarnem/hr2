import {
  declineActingBasis,
  declineRussianFio,
  declineRussianPosition,
  formatShortFio,
} from "./russianDeclension";
import { escapeContractHtml, isSafeContractMediaUrl, sanitizeContractHtml } from "./contractSanitizer";

export type ContractTypeKey =
  | "gph"
  | "self_employed"
  | "ip"
  | "ooo"
  | "employment"
  | "nda"
  | "custom";

export interface ContractTypeMeta {
  key: ContractTypeKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const CONTRACT_TYPES: ContractTypeMeta[] = [
  {
    key: "self_employed",
    label: "Договор с самозанятым (НПД)",
    shortLabel: "Самозанятый (НПД)",
    description: "Для исполнителей на налоге на профессиональный доход",
  },
  {
    key: "gph",
    label: "Договор ГПХ (с физическим лицом)",
    shortLabel: "ГПХ (физлицо)",
    description: "Гражданско-правовой договор оказания услуг / подряда",
  },
  {
    key: "ip",
    label: "Договор с ИП",
    shortLabel: "ИП",
    description: "Договор возмездного оказания услуг с индивидуальным предпринимателем",
  },
  {
    key: "ooo",
    label: "Договор с юридическим лицом (ООО)",
    shortLabel: "Юрлицо (ООО)",
    description: "Договор оказания услуг / поставки между организациями",
  },
  {
    key: "employment",
    label: "Трудовой договор",
    shortLabel: "Трудовой договор",
    description: "Оформление сотрудника в штат по ТК РФ",
  },
  {
    key: "nda",
    label: "Соглашение о конфиденциальности (NDA)",
    shortLabel: "NDA",
    description: "Обязательство о неразглашении коммерческой тайны",
  },
  {
    key: "custom",
    label: "Индивидуальный шаблон договора",
    shortLabel: "Другой тип",
    description: "Произвольный договор или дополнительное соглашение",
  },
];

export const CONTRACT_MM_TO_PX = 96 / 25.4;

export interface ContractPageSettings {
  orientation: "portrait" | "landscape";
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  headerTopMm: number;
  footerBottomMm: number;
  showHeader: boolean;
  showFooter: boolean;
  showPageNumbers: boolean;
  firstPageDifferentHeader?: boolean;
  showRuler?: boolean;
  defaultFontFamily: string;
  defaultFontSizePt: number;
  defaultLineHeight?: string;
  defaultParagraphMarginBottomPt?: number;
}

export const DEFAULT_CONTRACT_PAGE_SETTINGS: ContractPageSettings = {
  orientation: "portrait",
  marginTopMm: 18,
  marginRightMm: 15,
  marginBottomMm: 18,
  marginLeftMm: 22,
  headerTopMm: 8,
  footerBottomMm: 8,
  showHeader: true,
  showFooter: true,
  showPageNumbers: true,
  firstPageDifferentHeader: false,
  showRuler: true,
  defaultFontFamily: "'Times New Roman', 'Liberation Serif', Georgia, serif",
  defaultFontSizePt: 11,
  defaultLineHeight: "1.45",
  defaultParagraphMarginBottomPt: 6,
};

import { composeActingBasis } from "./jurisdictions/jurisdictionsCatalog";

export interface CompanyRequisite {
  id: string;
  company_id: string;
  title: string;
  country_code?: string;
  country_name?: string;
  legal_form: string;
  full_name: string;
  short_name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  tax_id_label?: string;
  reg_id_label?: string;
  kpp_label?: string;
  legal_address: string;
  actual_address: string;
  bank_name: string;
  bik: string;
  bank_swift?: string;
  bank_iban?: string;
  corr_account: string;
  checking_account: string;
  currency?: string;
  signer_fio: string;
  signer_position: string;
  authority_type?: string;
  poa_number?: string;
  poa_date?: string;
  acting_basis: string;
  phone: string;
  email: string;
  website: string;
  seal_url: string;
  signature_url: string;
  logo_url: string;
  extra_requisites_json?: string;
  is_default: boolean;
}

export interface ContractSignatureAsset {
  id: string;
  company_id: string;
  kind: "signature" | "seal" | "logo";
  title: string;
  image_url: string;
  created_at?: string;
}

export interface ContractTemplate {
  id: string;
  public_id: string;
  company_id: string;
  project_id?: string | null;
  requisite_id: string | null;
  contract_type: ContractTypeKey;
  title: string;
  description: string;
  content_json: string;
  content_html: string;
  header_html: string;
  footer_html: string;
  page_settings_json: string;
  available_for_candidates: boolean;
  require_on_certificate: boolean;
  status: "draft" | "active" | "archived";
  version: number;
  last_pdf_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CandidateContractRecord {
  id: string;
  contract_number: string;
  company_id: string;
  project_id?: string | null;
  candidate_id: string;
  template_id: string;
  template_version: number;
  contract_type: ContractTypeKey;
  template_title?: string;
  filled_fields_json: string;
  rendered_html: string;
  candidate_signature_url: string;
  pdf_url: string;
  status: "pending" | "signed_by_candidate" | "verified" | "needs_revision";
  employer_comment?: string;
  signed_at?: string;
  sign_meta_json?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ContractCanvasObject {
  id: string;
  type: "pen" | "rect" | "arrow" | "sticky" | "stamp";
  layerType: "annotation" | "print";
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  points?: number[];
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
  text?: string;
  imageUrl?: string;
  authorId?: string;
  authorName?: string;
  updatedAt?: number;
}

export interface ContractCollabUser {
  employerId: string;
  displayName: string;
  role: string;
  color: string;
  avatarUrl?: string;
}

export interface ContractVersionSnapshot {
  id: string;
  company_id: string;
  template_id: string;
  version: number;
  author_id: string;
  author_name: string;
  note: string;
  content_html: string;
  canvas_json: string;
  header_html: string;
  footer_html: string;
  created_at: string;
}

export interface ContractCommentItem {
  id: string;
  company_id: string;
  template_id: string;
  author_id: string;
  author_name: string;
  quote: string;
  text: string;
  anchor_x: number;
  anchor_y: number;
  status: "open" | "resolved";
  created_at: string;
  updated_at: string;
}

export interface ContractMacroDef {
  key: string;
  label: string;
  category:
    | "company"
    | "signer"
    | "candidate_fio"
    | "candidate_docs"
    | "contract"
    | "media";
  sampleValue: string;
  isMedia?: boolean;
  candidateInputLabel?: string;
  candidateInputPlaceholder?: string;
  requiredForCandidateInput?: boolean;
}

export const CONTRACT_MACROS: ContractMacroDef[] = [
  // Реквизиты компании
  { key: "company.country", label: "Страна юрисдикции компании", category: "company", sampleValue: "Россия" },
  { key: "company.legal_form", label: "Организационно-правовая форма (ОПФ)", category: "company", sampleValue: "ООО" },
  { key: "company.full_name", label: "Полное наименование компании", category: "company", sampleValue: "Общество с ограниченной ответственностью «РентРоп»" },
  { key: "company.short_name", label: "Краткое наименование компании", category: "company", sampleValue: "ООО «РентРоп»" },
  { key: "company.inn", label: "ИНН / БИН / УНП / Tax ID компании", category: "company", sampleValue: "7726477438" },
  { key: "company.kpp", label: "КПП / Дополнительный код", category: "company", sampleValue: "772601001" },
  { key: "company.ogrn", label: "ОГРН / ОГРНИП / Reg. №", category: "company", sampleValue: "1217700234157" },
  { key: "company.legal_address", label: "Юридический адрес", category: "company", sampleValue: "115191, г. Москва, пер. Духовской, д. 17, стр. 15" },
  { key: "company.actual_address", label: "Фактический адрес", category: "company", sampleValue: "115191, г. Москва, пер. Духовской, д. 17, стр. 15" },
  { key: "company.bank_name", label: "Банк компании", category: "company", sampleValue: "АО «ТБанк»" },
  { key: "company.bik", label: "БИК банка компании", category: "company", sampleValue: "044525974" },
  { key: "company.swift", label: "SWIFT / BIC банка компании", category: "company", sampleValue: "KCJBKZKX" },
  { key: "company.checking_account", label: "Расчётный счёт / ИИК компании", category: "company", sampleValue: "40702810000000012345" },
  { key: "company.iban", label: "IBAN / Международный счёт компании", category: "company", sampleValue: "KZ128562203128054697" },
  { key: "company.corr_account", label: "Корр. счёт банка компании", category: "company", sampleValue: "30101810145250000974" },
  { key: "company.currency", label: "Валюта расчётов", category: "company", sampleValue: "RUB" },
  { key: "company.bank_details", label: "Полные банковские реквизиты", category: "company", sampleValue: "Р/с 40702810000000012345 в АО «ТБанк», БИК 044525974, К/с 30101810145250000974" },
  { key: "company.okpo", label: "Код ОКПО компании", category: "company", sampleValue: "12345678" },
  { key: "company.okato", label: "Код ОКАТО компании", category: "company", sampleValue: "45286575000" },
  { key: "company.okved", label: "Основной ОКВЭД компании", category: "company", sampleValue: "62.01" },
  { key: "company.phone", label: "Телефон компании", category: "company", sampleValue: "+7 (495) 000-00-00" },
  { key: "company.email", label: "Email компании", category: "company", sampleValue: "info@arenda-ropa.com" },
  { key: "company.website", label: "Сайт компании", category: "company", sampleValue: "https://rent-rop.com" },

  // Подписант компании + падежи
  { key: "company.signer_fio", label: "ФИО подписанта (Именительный)", category: "signer", sampleValue: "Петров Пётр Петрович" },
  { key: "company.signer_fio_genitive", label: "ФИО подписанта (Родительный: кого?)", category: "signer", sampleValue: "Петрова Петра Петровича" },
  { key: "company.signer_fio_dative", label: "ФИО подписанта (Дательный: кому?)", category: "signer", sampleValue: "Петрову Петру Петровичу" },
  { key: "company.signer_fio_instrumental", label: "ФИО подписанта (Творительный: кем?)", category: "signer", sampleValue: "Петровым Петром Петровичем" },
  { key: "company.signer_fio_short", label: "Подписант кратко (Фамилия И.О.)", category: "signer", sampleValue: "Петров П.П." },
  { key: "company.signer_position", label: "Должность подписанта (Им. п.)", category: "signer", sampleValue: "Генеральный директор" },
  { key: "company.signer_position_genitive", label: "Должность подписанта (Род. п.)", category: "signer", sampleValue: "Генерального директора" },
  { key: "company.acting_basis", label: "Основание полномочий (Род. п.)", category: "signer", sampleValue: "Устава" },
  { key: "company.poa_number", label: "Номер доверенности подписанта", category: "signer", sampleValue: "15/2026" },
  { key: "company.poa_date", label: "Дата доверенности подписанта", category: "signer", sampleValue: "01.02.2026" },

  // Кандидат: ФИО и падежи
  { key: "candidate.fio", label: "ФИО кандидата (Именительный)", category: "candidate_fio", sampleValue: "Иванов Иван Иванович", candidateInputLabel: "ФИО полностью", candidateInputPlaceholder: "Иванов Иван Иванович", requiredForCandidateInput: true },
  { key: "candidate.fio_genitive", label: "ФИО кандидата (Родительный: кого?)", category: "candidate_fio", sampleValue: "Иванова Ивана Ивановича" },
  { key: "candidate.fio_dative", label: "ФИО кандидата (Дательный: кому?)", category: "candidate_fio", sampleValue: "Иванову Ивану Ивановичу" },
  { key: "candidate.fio_instrumental", label: "ФИО кандидата (Творительный: кем?)", category: "candidate_fio", sampleValue: "Ивановым Иваном Ивановичем" },
  { key: "candidate.fio_short", label: "ФИО кандидата кратко (Иванов И.И.)", category: "candidate_fio", sampleValue: "Иванов И.И." },
  { key: "candidate.phone", label: "Телефон кандидата", category: "candidate_fio", sampleValue: "+7 (999) 123-45-67", candidateInputLabel: "Телефон", candidateInputPlaceholder: "+7 (999) 000-00-00" },
  { key: "candidate.email", label: "Email кандидата", category: "candidate_fio", sampleValue: "ivanov@example.ru", candidateInputLabel: "Email", candidateInputPlaceholder: "name@example.ru" },
  { key: "candidate.city", label: "Город кандидата", category: "candidate_fio", sampleValue: "Москва", candidateInputLabel: "Город", candidateInputPlaceholder: "Москва" },

  // Документы и реквизиты кандидата (запрашиваются на этапе подписания)
  { key: "candidate.birth_date", label: "Дата рождения кандидата", category: "candidate_docs", sampleValue: "15.05.1992", candidateInputLabel: "Дата рождения", candidateInputPlaceholder: "ДД.ММ.ГГГГ" },
  { key: "candidate.passport_series", label: "Серия паспорта", category: "candidate_docs", sampleValue: "4510", candidateInputLabel: "Серия паспорта", candidateInputPlaceholder: "4510" },
  { key: "candidate.passport_number", label: "Номер паспорта", category: "candidate_docs", sampleValue: "654321", candidateInputLabel: "Номер паспорта", candidateInputPlaceholder: "654321" },
  { key: "candidate.passport_issued_by", label: "Кем выдан паспорт", category: "candidate_docs", sampleValue: "ГУ МВД России по г. Москве", candidateInputLabel: "Кем выдан паспорт", candidateInputPlaceholder: "ОУФМС / МВД..." },
  { key: "candidate.passport_issue_date", label: "Дата выдачи паспорта", category: "candidate_docs", sampleValue: "20.06.2016", candidateInputLabel: "Дата выдачи паспорта", candidateInputPlaceholder: "ДД.ММ.ГГГГ" },
  { key: "candidate.passport_code", label: "Код подразделения", category: "candidate_docs", sampleValue: "770-001", candidateInputLabel: "Код подразделения", candidateInputPlaceholder: "770-001" },
  { key: "candidate.reg_address", label: "Адрес регистрации кандидата", category: "candidate_docs", sampleValue: "г. Москва, ул. Тверская, д. 10, кв. 25", candidateInputLabel: "Адрес регистрации (по прописке)", candidateInputPlaceholder: "Индекс, город, улица, дом, кв." },
  { key: "candidate.country", label: "Страна резидентства / паспорта", category: "candidate_docs", sampleValue: "Kazakhstan / Russia", candidateInputLabel: "Страна (Country)", candidateInputPlaceholder: "Например: Russia / Kazakhstan / UAE" },
  { key: "candidate.inn", label: "ИНН / БИН кандидата (ИП / СЗ)", category: "candidate_docs", sampleValue: "770100000012", candidateInputLabel: "ИНН / БИН", candidateInputPlaceholder: "12 цифр" },
  { key: "candidate.snils", label: "СНИЛС кандидата", category: "candidate_docs", sampleValue: "123-456-789 00", candidateInputLabel: "СНИЛС", candidateInputPlaceholder: "000-000-000 00" },
  { key: "candidate.ogrnip", label: "ОГРНИП (для ИП)", category: "candidate_docs", sampleValue: "321774600000123", candidateInputLabel: "ОГРНИП", candidateInputPlaceholder: "15 цифр (если ИП)" },
  { key: "candidate.bank_name", label: "Банк получателя", category: "candidate_docs", sampleValue: "ПАО Сбербанк", candidateInputLabel: "Наименование банка", candidateInputPlaceholder: "Банк получателя" },
  { key: "candidate.bik", label: "БИК банка кандидата", category: "candidate_docs", sampleValue: "044525225", candidateInputLabel: "БИК банка", candidateInputPlaceholder: "9 цифр" },
  { key: "candidate.checking_account", label: "Расчётный / личный счёт", category: "candidate_docs", sampleValue: "40817810038001234567", candidateInputLabel: "Номер счёта получателя", candidateInputPlaceholder: "20 цифр" },
  { key: "candidate.corr_account", label: "Корр. счёт банка кандидата", category: "candidate_docs", sampleValue: "30101810400000000225", candidateInputLabel: "Корреспондентский счёт", candidateInputPlaceholder: "20 цифр" },

  // Договор и вакансия
  { key: "contract.number", label: "Номер договора", category: "contract", sampleValue: "ДОГ-2026-001" },
  { key: "contract.date", label: "Дата договора", category: "contract", sampleValue: "«30» ноября 2026 г." },
  { key: "contract.city", label: "Город заключения", category: "contract", sampleValue: "г. Москва" },
  { key: "vacancy.role_name", label: "Должность / услуга по вакансии", category: "contract", sampleValue: "Руководитель отдела продаж" },
  { key: "vacancy.salary_terms", label: "Условия оплаты / вознаграждение", category: "contract", sampleValue: "от 150 000 ₽" },

  // Графика (альфа-PNG)
  { key: "company.logo_img", label: "Логотип компании (картинка)", category: "media", sampleValue: "", isMedia: true },
  { key: "company.seal_img", label: "Печать компании (PNG)", category: "media", sampleValue: "", isMedia: true },
  { key: "company.signature_img", label: "Подпись руководителя (PNG)", category: "media", sampleValue: "", isMedia: true },
  { key: "candidate.signature_img", label: "Подпись кандидата (PNG)", category: "media", sampleValue: "", isMedia: true },
];

export const MACRO_CATEGORY_LABELS: Record<ContractMacroDef["category"], string> = {
  company: "Реквизиты компании",
  signer: "Подписант компании (падежи)",
  candidate_fio: "Кандидат: ФИО и падежи",
  candidate_docs: "Паспорт, ИНН и банк кандидата",
  contract: "Параметры договора и вакансии",
  media: "Логотип, печати и подписи PNG",
};

export function extractUsedMacroKeys(htmlParts: string[]): string[] {
  const joined = htmlParts.filter(Boolean).join("\n");
  const found = new Set<string>();
  const re = /\{\{\s*([a-z0-9_.]+)\s*\}\}/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(joined)) !== null) {
    found.add(m[1].trim());
  }
  const attrRe = /data-macro\s*=\s*["']([a-z0-9_.]+)["']/gi;
  while ((m = attrRe.exec(joined)) !== null) {
    found.add(m[1].trim());
  }
  return Array.from(found);
}

export interface CandidateDynamicFieldDef {
  key: string;
  label: string;
  placeholder: string;
  required: boolean;
}

const FIO_DEPENDENT_MACROS = new Set([
  "candidate.fio",
  "candidate.fio_genitive",
  "candidate.fio_dative",
  "candidate.fio_instrumental",
  "candidate.fio_short",
]);

export function getCandidateInputFieldsForTemplate(htmlParts: string[]): CandidateDynamicFieldDef[] {
  const used = extractUsedMacroKeys(htmlParts);
  const fields: CandidateDynamicFieldDef[] = [];
  const addedKeys = new Set<string>();

  const needsFio = used.some((k) => FIO_DEPENDENT_MACROS.has(k));
  if (needsFio) {
    addedKeys.add("fio");
    fields.push({
      key: "fio",
      label: "ФИО полностью (автоматически склоняется в договоре)",
      placeholder: "Иванов Иван Иванович",
      required: true,
    });
  }

  for (const key of used) {
    if (!key.startsWith("candidate.")) continue;
    if (FIO_DEPENDENT_MACROS.has(key) || key === "candidate.signature_img") continue;
    const def = CONTRACT_MACROS.find((m) => m.key === key);
    if (!def) continue;
    const shortKey = key.replace(/^candidate\./, "");
    if (addedKeys.has(shortKey)) continue;
    addedKeys.add(shortKey);
    fields.push({
      key: shortKey,
      label: def.candidateInputLabel || def.label,
      placeholder: def.candidateInputPlaceholder || def.sampleValue,
      required: true,
    });
  }

  return fields;
}

export interface ContractMacroContext {
  requisite?: Partial<CompanyRequisite> | null;
  company?: any;
  candidate?: any;
  candidateExtra?: Record<string, string> | null;
  vacancy?: any;
  contractNumber?: string;
  contractDate?: string;
  contractCity?: string;
  candidateSignatureUrl?: string;
  useSampleFallback?: boolean;
}

function formatRussianLegalDate(d = new Date()): string {
  const months = [
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
  ];
  const day = String(d.getDate()).padStart(2, "0");
  return `«${day}» ${months[d.getMonth()]} ${d.getFullYear()} г.`;
}

export const MEDIA_MACRO_DEFAULT_DIMS: Record<string, { widthMm: number; heightMm: number }> = {
  "company.logo_img": { widthMm: 36, heightMm: 16 },
  "company.seal_img": { widthMm: 40, heightMm: 40 },
  "company.signature_img": { widthMm: 55, heightMm: 24 },
  "candidate.signature_img": { widthMm: 55, heightMm: 24 },
};

export function getMediaMacroDefaultPx(macroKey: string): { widthPx: number; heightPx: number } {
  const def = MEDIA_MACRO_DEFAULT_DIMS[macroKey] || { widthMm: 40, heightMm: 24 };
  return {
    widthPx: Math.round(def.widthMm * CONTRACT_MM_TO_PX),
    heightPx: Math.round(def.heightMm * CONTRACT_MM_TO_PX),
  };
}

function buildImgHtml(
  url: string,
  alt: string,
  widthPx: number,
  heightPx?: number | null
): string {
  if (!isSafeContractMediaUrl(url)) {
    return `<span class="contract-missing-media">[${escapeContractHtml(alt)}]</span>`;
  }
  const hasFixedH = typeof heightPx === "number" && Number.isFinite(heightPx) && heightPx > 8;
  const sizeCss = hasFixedH
    ? `width:${Math.round(widthPx)}px;height:${Math.round(heightPx)}px;object-fit:contain;`
    : `max-width:${Math.round(widthPx)}px;max-height:${Math.round(widthPx)}px;width:auto;height:auto;object-fit:contain;`;

  return `<img src="${escapeContractHtml(url)}" alt="${escapeContractHtml(alt)}" style="${sizeCss}display:inline-block;vertical-align:middle;background:transparent;" />`;
}

export function resolveContractMacroMap(ctx: ContractMacroContext): Record<string, string> {
  const req = ctx.requisite || {};
  const co = ctx.company || {};
  const cand = ctx.candidate || {};
  const extra = ctx.candidateExtra || {};
  const vac = ctx.vacancy || {};
  const fb = Boolean(ctx.useSampleFallback);

  const pickVal = (val: unknown, macroKey: string): string => {
    const clean = String(val ?? "").trim();
    if (clean) return clean;
    if (!fb) return "";
    return CONTRACT_MACROS.find((m) => m.key === macroKey)?.sampleValue || "";
  };

  const signerFio = pickVal(req.signer_fio, "company.signer_fio");
  const signerPos = pickVal(req.signer_position, "company.signer_position");
  const candFio = pickVal(
    extra.fio || cand.full_name || cand.fullName || cand.name || cand.resume_name,
    "candidate.fio"
  );
  const candGender = cand.gender || extra.gender || null;

  const bankName = String(req.bank_name || "").trim();
  const bik = String(req.bik || "").trim();
  const swift = String(req.bank_swift || req.bik || "").trim();
  const rs = String(req.checking_account || "").trim();
  const iban = String(req.bank_iban || req.checking_account || "").trim();
  const ks = String(req.corr_account || "").trim();
  const currency = String(req.currency || "").trim();
  const countryCode = String(req.country_code || "RU").trim().toUpperCase();

  let reqExtra: Record<string, string> = {};
  try {
    if (req.extra_requisites_json) {
      const parsedExtra = JSON.parse(String(req.extra_requisites_json));
      if (parsedExtra && typeof parsedExtra === "object") reqExtra = parsedExtra;
    }
  } catch {}

  const composedBank =
    countryCode !== "RU" && (req.bank_iban || req.bank_swift || reqExtra.routing_number)
      ? [
          iban ? `Account/IBAN ${iban}` : "",
          bankName ? `Bank: ${bankName}` : "",
          swift ? `SWIFT/BIC ${swift}` : "",
          reqExtra.routing_number ? `Routing/ABA ${reqExtra.routing_number}` : "",
          reqExtra.intermediary_bank ? `Correspondent: ${reqExtra.intermediary_bank}` : "",
          currency ? `(${currency})` : "",
        ]
          .filter(Boolean)
          .join(", ")
      : [
          rs ? `Р/с ${rs}` : "",
          bankName ? `в ${bankName}` : "",
          bik ? `БИК ${bik}` : "",
          ks ? `К/с ${ks}` : "",
        ]
          .filter(Boolean)
          .join(", ");

  const resolvedActingBasis =
    String(req.acting_basis || "").trim() ||
    (req.authority_type
      ? composeActingBasis({
          authorityType: req.authority_type,
          poaNumber: req.poa_number,
          poaDate: req.poa_date,
        })
      : "");

  const cityGuess =
    String(ctx.contractCity || "").trim() ||
    String(extra.city || cand.city || "").trim() ||
    "г. Москва";

  const logoUrl = String(req.logo_url || co.logo_url || co.logoUrl || "");
  const sealUrl = String(req.seal_url || "");
  const compSigUrl = String(req.signature_url || "");
  const candSigUrl = String(ctx.candidateSignatureUrl || "");

  const map: Record<string, string> = {
    "company.country": escapeContractHtml(pickVal(req.country_name || req.country_code, "company.country")),
    "company.legal_form": escapeContractHtml(pickVal(req.legal_form, "company.legal_form")),
    "company.full_name": escapeContractHtml(pickVal(req.full_name || co.name, "company.full_name")),
    "company.short_name": escapeContractHtml(pickVal(req.short_name || co.name, "company.short_name")),
    "company.inn": escapeContractHtml(pickVal(req.inn, "company.inn")),
    "company.kpp": escapeContractHtml(pickVal(req.kpp, "company.kpp")),
    "company.ogrn": escapeContractHtml(pickVal(req.ogrn, "company.ogrn")),
    "company.legal_address": escapeContractHtml(pickVal(req.legal_address, "company.legal_address")),
    "company.actual_address": escapeContractHtml(pickVal(req.actual_address || req.legal_address, "company.actual_address")),
    "company.bank_name": escapeContractHtml(pickVal(req.bank_name, "company.bank_name")),
    "company.bik": escapeContractHtml(pickVal(req.bik, "company.bik")),
    "company.swift": escapeContractHtml(pickVal(swift, "company.swift")),
    "company.checking_account": escapeContractHtml(pickVal(req.checking_account, "company.checking_account")),
    "company.iban": escapeContractHtml(pickVal(iban, "company.iban")),
    "company.corr_account": escapeContractHtml(pickVal(req.corr_account, "company.corr_account")),
    "company.currency": escapeContractHtml(pickVal(currency, "company.currency")),
    "company.bank_details": escapeContractHtml(pickVal(composedBank, "company.bank_details")),
    "company.okpo": escapeContractHtml(pickVal(reqExtra.okpo, "company.okpo")),
    "company.okato": escapeContractHtml(pickVal(reqExtra.okato, "company.okato")),
    "company.okved": escapeContractHtml(pickVal(reqExtra.okved, "company.okved")),
    "company.phone": escapeContractHtml(pickVal(req.phone, "company.phone")),
    "company.email": escapeContractHtml(pickVal(req.email, "company.email")),
    "company.website": escapeContractHtml(pickVal(req.website, "company.website")),

    "company.signer_fio": escapeContractHtml(signerFio),
    "company.signer_fio_genitive": escapeContractHtml(declineRussianFio(signerFio, "genitive")),
    "company.signer_fio_dative": escapeContractHtml(declineRussianFio(signerFio, "dative")),
    "company.signer_fio_instrumental": escapeContractHtml(declineRussianFio(signerFio, "instrumental")),
    "company.signer_fio_short": escapeContractHtml(formatShortFio(signerFio)),
    "company.signer_position": escapeContractHtml(signerPos),
    "company.signer_position_genitive": escapeContractHtml(declineRussianPosition(signerPos, "genitive")),
    "company.acting_basis": escapeContractHtml(declineActingBasis(pickVal(resolvedActingBasis, "company.acting_basis"))),
    "company.poa_number": escapeContractHtml(pickVal(req.poa_number, "company.poa_number")),
    "company.poa_date": escapeContractHtml(pickVal(req.poa_date, "company.poa_date")),

    "candidate.fio": escapeContractHtml(candFio),
    "candidate.fio_genitive": escapeContractHtml(declineRussianFio(candFio, "genitive", candGender)),
    "candidate.fio_dative": escapeContractHtml(declineRussianFio(candFio, "dative", candGender)),
    "candidate.fio_instrumental": escapeContractHtml(declineRussianFio(candFio, "instrumental", candGender)),
    "candidate.fio_short": escapeContractHtml(formatShortFio(candFio)),
    "candidate.phone": escapeContractHtml(pickVal(extra.phone || cand.phone, "candidate.phone")),
    "candidate.email": escapeContractHtml(pickVal(extra.email || cand.email, "candidate.email")),
    "candidate.city": escapeContractHtml(pickVal(extra.city || cand.city, "candidate.city")),

    "candidate.birth_date": escapeContractHtml(pickVal(extra.birth_date, "candidate.birth_date")),
    "candidate.passport_series": escapeContractHtml(pickVal(extra.passport_series, "candidate.passport_series")),
    "candidate.passport_number": escapeContractHtml(pickVal(extra.passport_number, "candidate.passport_number")),
    "candidate.passport_issued_by": escapeContractHtml(pickVal(extra.passport_issued_by, "candidate.passport_issued_by")),
    "candidate.passport_issue_date": escapeContractHtml(pickVal(extra.passport_issue_date, "candidate.passport_issue_date")),
    "candidate.passport_code": escapeContractHtml(pickVal(extra.passport_code, "candidate.passport_code")),
    "candidate.reg_address": escapeContractHtml(pickVal(extra.reg_address, "candidate.reg_address")),
    "candidate.country": escapeContractHtml(pickVal(extra.country || cand.country, "candidate.country")),
    "candidate.inn": escapeContractHtml(pickVal(extra.inn, "candidate.inn")),
    "candidate.snils": escapeContractHtml(pickVal(extra.snils, "candidate.snils")),
    "candidate.ogrnip": escapeContractHtml(pickVal(extra.ogrnip, "candidate.ogrnip")),
    "candidate.bank_name": escapeContractHtml(pickVal(extra.bank_name, "candidate.bank_name")),
    "candidate.bik": escapeContractHtml(pickVal(extra.bik, "candidate.bik")),
    "candidate.checking_account": escapeContractHtml(pickVal(extra.checking_account, "candidate.checking_account")),
    "candidate.corr_account": escapeContractHtml(pickVal(extra.corr_account, "candidate.corr_account")),

    "contract.number": escapeContractHtml(ctx.contractNumber || (fb ? "ДОГ-2026-001" : "б/н")),
    "contract.date": escapeContractHtml(ctx.contractDate || formatRussianLegalDate()),
    "contract.city": escapeContractHtml(cityGuess),
    "vacancy.role_name": escapeContractHtml(pickVal(vac.role_name || vac.roleName || cand.role_name, "vacancy.role_name")),
    "vacancy.salary_terms": escapeContractHtml(pickVal(vac.salary_terms || vac.salaryTerms, "vacancy.salary_terms")),

    "company.logo_img": buildImgHtml(logoUrl, "Логотип компании", getMediaMacroDefaultPx("company.logo_img").widthPx, getMediaMacroDefaultPx("company.logo_img").heightPx),
    "company.seal_img": buildImgHtml(sealUrl, "Печать компании", getMediaMacroDefaultPx("company.seal_img").widthPx, getMediaMacroDefaultPx("company.seal_img").heightPx),
    "company.signature_img": buildImgHtml(compSigUrl, "Подпись руководителя", getMediaMacroDefaultPx("company.signature_img").widthPx, getMediaMacroDefaultPx("company.signature_img").heightPx),
    "candidate.signature_img": buildImgHtml(candSigUrl, "Подпись исполнителя", getMediaMacroDefaultPx("candidate.signature_img").widthPx, getMediaMacroDefaultPx("candidate.signature_img").heightPx),
  };

  return map;
}

export function resolveContractMacrosInHtml(rawHtml: string, ctx: ContractMacroContext): string {
  const safe = sanitizeContractHtml(rawHtml);
  const map = resolveContractMacroMap(ctx);
  const req = ctx.requisite || {};
  const co = ctx.company || {};
  const mediaUrls: Record<string, { url: string; alt: string }> = {
    "company.logo_img": { url: String(req.logo_url || co.logo_url || co.logoUrl || ""), alt: "Логотип компании" },
    "company.seal_img": { url: String(req.seal_url || ""), alt: "Печать компании" },
    "company.signature_img": { url: String(req.signature_url || ""), alt: "Подпись руководителя" },
    "candidate.signature_img": { url: String(ctx.candidateSignatureUrl || ""), alt: "Подпись исполнителя" },
  };

  // Сначала заменяем span-чипы вида <span ... data-macro="key" ...>{{key}}</span> с учётом заданных размеров
  let out = safe.replace(
    /<span([^>]*)data-macro=["']([a-z0-9_.]+)["']([^>]*)>[\s\S]*?<\/span>/gi,
    (_m, beforeAttrs: string, key: string, afterAttrs: string) => {
      const k = String(key || "").trim();
      const attrs = `${beforeAttrs || ""} ${afterAttrs || ""}`;
      if (k in mediaUrls) {
        const wMatch = attrs.match(/data-width-px=["'](\d+(?:\.\d+)?)["']/i);
        const hMatch = attrs.match(/data-height-px=["'](\d+(?:\.\d+)?)["']/i);
        const def = getMediaMacroDefaultPx(k);
        const wPx = wMatch ? Math.max(16, Number(wMatch[1])) : def.widthPx;
        const hPx = hMatch ? Math.max(12, Number(hMatch[1])) : def.heightPx;
        return buildImgHtml(mediaUrls[k].url, mediaUrls[k].alt, wPx, hPx);
      }
      if (k in map) {
        if (map[k]) return map[k];
        return k.startsWith("company.") && ctx.requisite && !ctx.useSampleFallback ? "—" : `{{${k}}}`;
      }
      return `{{${escapeContractHtml(k)}}}`;
    }
  );

  // Схлопываем возможные split-теги внутри обычных {{...}} (напр. {{<strong>company.inn</strong>}})
  out = out.replace(/\{\{((?:(?!\}\})[\s\S]){1,120})\}\}/g, (full, inner: string) => {
    const plain = inner.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    return /^[a-z0-9_.]+$/i.test(plain) ? `{{${plain}}}` : full;
  });

  // Затем заменяем текстовые вхождения {{key}}
  out = out.replace(/\{\{\s*([a-z0-9_.]+)\s*\}\}/gi, (_m, key: string) => {
    const k = String(key || "").trim();
    if (k in map) {
      if (map[k]) return map[k];
      return k.startsWith("company.") && ctx.requisite && !ctx.useSampleFallback ? "—" : "__________";
    }
    return `{{${escapeContractHtml(k)}}}`;
  });

  return out;
}

export function buildDefaultStarterContractHtml(typeKey: ContractTypeKey): string {
  if (typeKey === "nda") {
    return `
<h2 style="text-align: center;"><strong>СОГЛАШЕНИЕ О НЕРАЗГЛАШЕНИИ КОНФИДЕНЦИАЛЬНОЙ ИНФОРМАЦИИ (NDA) № <span data-macro="contract.number">{{contract.number}}</span></strong></h2>
<p style="text-align: right;"><span><span data-macro="contract.city">{{contract.city}}</span>, <span data-macro="contract.date">{{contract.date}}</span></span></p>
<p style="text-align: justify; text-indent: 1.25cm;"><span data-macro="company.full_name">{{company.full_name}}</span>, ИНН <span data-macro="company.inn">{{company.inn}}</span>, ОГРН <span data-macro="company.ogrn">{{company.ogrn}}</span>, именуемое в дальнейшем «Раскрывающая сторона», в лице <span data-macro="company.signer_position_genitive">{{company.signer_position_genitive}}</span> <span data-macro="company.signer_fio_genitive">{{company.signer_fio_genitive}}</span>, действующего на основании <span data-macro="company.acting_basis">{{company.acting_basis}}</span>, с одной стороны, и гражданин(ка) <span data-macro="candidate.fio">{{candidate.fio}}</span> (паспорт <span data-macro="candidate.passport_series">{{candidate.passport_series}}</span> № <span data-macro="candidate.passport_number">{{candidate.passport_number}}</span>, выдан <span data-macro="candidate.passport_issued_by">{{candidate.passport_issued_by}}</span> <span data-macro="candidate.passport_issue_date">{{candidate.passport_issue_date}}</span>, зарегистрированный(ая) по адресу: <span data-macro="candidate.reg_address">{{candidate.reg_address}}</span>), именуемый(ая) в дальнейшем «Принимающая сторона», заключили настоящее Соглашение о нижеследующем:</p>
<h3><strong>1. Предмет соглашения</strong></h3>
<p style="text-align: justify; text-indent: 1.25cm;">1.1. Принимающая сторона обязуется не разглашать третьим лицам и не использовать в личных целях конфиденциальную информацию, полученную при взаимодействии по направлению «<span data-macro="vacancy.role_name">{{vacancy.role_name}}</span>».</p>
<p style="text-align: justify; text-indent: 1.25cm;">1.2. Настоящее Соглашение действует в течение 3 (трёх) лет с момента подписания.</p>
<h3><strong>2. Реквизиты и подписи сторон</strong></h3>
<table style="width: 100%;"><colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup><tbody>
<tr>
<td colwidth="327" style="width: 50%; vertical-align: top;"><p><strong>Раскрывающая сторона:</strong></p><p><span data-macro="company.short_name">{{company.short_name}}</span></p><p>ИНН <span data-macro="company.inn">{{company.inn}}</span> / ОГРН <span data-macro="company.ogrn">{{company.ogrn}}</span></p><p><span data-macro="company.legal_address">{{company.legal_address}}</span></p><p><span data-macro="company.signature_img">{{company.signature_img}}</span> <span data-macro="company.seal_img">{{company.seal_img}}</span></p><p><span data-macro="company.signer_fio_short">{{company.signer_fio_short}}</span></p></td>
<td colwidth="327" style="width: 50%; vertical-align: top;"><p><strong>Принимающая сторона:</strong></p><p><span data-macro="candidate.fio">{{candidate.fio}}</span></p><p>Паспорт: <span data-macro="candidate.passport_series">{{candidate.passport_series}}</span> <span data-macro="candidate.passport_number">{{candidate.passport_number}}</span></p><p>Тел.: <span data-macro="candidate.phone">{{candidate.phone}}</span></p><p><span data-macro="candidate.signature_img">{{candidate.signature_img}}</span></p><p><span data-macro="candidate.fio_short">{{candidate.fio_short}}</span></p></td>
</tr>
</tbody></table>`.trim();
  }

  const roleClause =
    typeKey === "self_employed"
      ? "применяющий специальный налоговый режим «Налог на профессиональный доход» (самозанятый)"
      : typeKey === "ip"
      ? `Индивидуальный предприниматель (ОГРНИП {{candidate.ogrnip}}, ИНН {{candidate.inn}})`
      : `гражданин(ка) РФ`;

  return `
<h2 style="text-align: center;"><strong>ДОГОВОР ОКАЗАНИЯ УСЛУГ № <span data-macro="contract.number">{{contract.number}}</span></strong></h2>
<table style="width: 100%; border: none;"><colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup><tbody><tr>
<td colwidth="327" style="border: none;"><strong><span data-macro="contract.city">{{contract.city}}</span></strong></td>
<td colwidth="327" style="border: none; text-align: right;"><strong><span data-macro="contract.date">{{contract.date}}</span></strong></td>
</tr></tbody></table>
<p style="text-align: justify; text-indent: 1.25cm;"><span data-macro="company.full_name">{{company.full_name}}</span>, именуемое в дальнейшем «Заказчик», в лице <span data-macro="company.signer_position_genitive">{{company.signer_position_genitive}}</span> <span data-macro="company.signer_fio_genitive">{{company.signer_fio_genitive}}</span>, действующего на основании <span data-macro="company.acting_basis">{{company.acting_basis}}</span>, с одной стороны, и <span data-macro="candidate.fio">{{candidate.fio}}</span> (${roleClause}, ИНН <span data-macro="candidate.inn">{{candidate.inn}}</span>), именуемый(ая) в дальнейшем «Исполнитель», с другой стороны, заключили настоящий Договор о нижеследующем:</p>
<h3><strong>1. Предмет договора</strong></h3>
<p style="text-align: justify; text-indent: 1.25cm;">1.1. Заказчик поручает, а Исполнитель обязуется оказать услуги по направлению «<span data-macro="vacancy.role_name">{{vacancy.role_name}}</span>» в соответствии с заданиями Заказчика.</p>
<p style="text-align: justify; text-indent: 1.25cm;">1.2. Заказчик обязуется принять и оплатить надлежащим образом оказанные услуги на условиях настоящего Договора.</p>
<h3><strong>2. Стоимость услуг и порядок расчётов</strong></h3>
<p style="text-align: justify; text-indent: 1.25cm;">2.1. Оплата услуг Исполнителя производится в рублях РФ по банковским реквизитам Исполнителя (<span data-macro="vacancy.salary_terms">{{vacancy.salary_terms}}</span>).</p>
<h3><strong>3. Реквизиты и подписи сторон</strong></h3>
<table style="width: 100%;"><colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup><tbody>
<tr>
<td colwidth="327" style="width: 50%; vertical-align: top;">
<p><strong>Заказчик:</strong></p>
<p><span data-macro="company.short_name">{{company.short_name}}</span></p>
<p>ИНН <span data-macro="company.inn">{{company.inn}}</span> / КПП <span data-macro="company.kpp">{{company.kpp}}</span></p>
<p>ОГРН <span data-macro="company.ogrn">{{company.ogrn}}</span></p>
<p>Адрес: <span data-macro="company.legal_address">{{company.legal_address}}</span></p>
<p><span data-macro="company.bank_details">{{company.bank_details}}</span></p>
<p><span data-macro="company.signature_img">{{company.signature_img}}</span> <span data-macro="company.seal_img">{{company.seal_img}}</span></p>
<p><span data-macro="company.signer_position">{{company.signer_position}}</span> / <span data-macro="company.signer_fio_short">{{company.signer_fio_short}}</span> /</p>
</td>
<td colwidth="327" style="width: 50%; vertical-align: top;">
<p><strong>Исполнитель:</strong></p>
<p><span data-macro="candidate.fio">{{candidate.fio}}</span></p>
<p>Паспорт: <span data-macro="candidate.passport_series">{{candidate.passport_series}}</span> № <span data-macro="candidate.passport_number">{{candidate.passport_number}}</span></p>
<p>Выдан: <span data-macro="candidate.passport_issued_by">{{candidate.passport_issued_by}}</span>, <span data-macro="candidate.passport_issue_date">{{candidate.passport_issue_date}}</span></p>
<p>Адрес: <span data-macro="candidate.reg_address">{{candidate.reg_address}}</span></p>
<p>ИНН: <span data-macro="candidate.inn">{{candidate.inn}}</span></p>
<p>Счёт: <span data-macro="candidate.checking_account">{{candidate.checking_account}}</span>, <span data-macro="candidate.bank_name">{{candidate.bank_name}}</span>, БИК <span data-macro="candidate.bik">{{candidate.bik}}</span></p>
<p>Тел.: <span data-macro="candidate.phone">{{candidate.phone}}</span></p>
<p><span data-macro="candidate.signature_img">{{candidate.signature_img}}</span></p>
<p>/ <span data-macro="candidate.fio_short">{{candidate.fio_short}}</span> /</p>
</td>
</tr>
</tbody></table>`.trim();
}

export function buildPreambleBlockHtml(): string {
  return `<p style="text-align: justify; text-indent: 1.25cm;"><span data-macro="company.full_name">{{company.full_name}}</span>, ИНН <span data-macro="company.inn">{{company.inn}}</span>, ОГРН <span data-macro="company.ogrn">{{company.ogrn}}</span>, именуемое в дальнейшем «Заказчик», в лице <span data-macro="company.signer_position_genitive">{{company.signer_position_genitive}}</span> <span data-macro="company.signer_fio_genitive">{{company.signer_fio_genitive}}</span>, действующего на основании <span data-macro="company.acting_basis">{{company.acting_basis}}</span>, с одной стороны, и <span data-macro="candidate.fio">{{candidate.fio}}</span>, паспорт <span data-macro="candidate.passport_series">{{candidate.passport_series}}</span> № <span data-macro="candidate.passport_number">{{candidate.passport_number}}</span>, именуемый(ая) в дальнейшем «Исполнитель», с другой стороны, заключили настоящий Договор о нижеследующем:</p>`;
}

export function buildSidesRequisitesTableHtml(borderless = false): string {
  const tdStyle = borderless
    ? `width: 50%; vertical-align: top; border: none;`
    : `width: 50%; vertical-align: top;`;
  const tableAttr = borderless ? ` data-borderless="true" style="width: 100%; border: none;"` : ` style="width: 100%;"`;
  return `<table${tableAttr}><colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup><tbody><tr>
<td colwidth="327" style="${tdStyle}"><p><strong>Заказчик:</strong></p><p><span data-macro="company.short_name">{{company.short_name}}</span></p><p>ИНН <span data-macro="company.inn">{{company.inn}}</span> / КПП <span data-macro="company.kpp">{{company.kpp}}</span></p><p>ОГРН <span data-macro="company.ogrn">{{company.ogrn}}</span></p><p>Адрес: <span data-macro="company.legal_address">{{company.legal_address}}</span></p><p><span data-macro="company.bank_details">{{company.bank_details}}</span></p></td>
<td colwidth="327" style="${tdStyle}"><p><strong>Исполнитель:</strong></p><p><span data-macro="candidate.fio">{{candidate.fio}}</span></p><p>Паспорт: <span data-macro="candidate.passport_series">{{candidate.passport_series}}</span> № <span data-macro="candidate.passport_number">{{candidate.passport_number}}</span></p><p>Выдан: <span data-macro="candidate.passport_issued_by">{{candidate.passport_issued_by}}</span></p><p>Адрес: <span data-macro="candidate.reg_address">{{candidate.reg_address}}</span></p><p>ИНН: <span data-macro="candidate.inn">{{candidate.inn}}</span></p><p>Счёт: <span data-macro="candidate.checking_account">{{candidate.checking_account}}</span></p></td>
</tr></tbody></table>`;
}

export function buildSignaturesBlockHtml(): string {
  return `<table data-borderless="true" style="width: 100%; border: none;"><colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup><tbody><tr>
<td colwidth="327" style="width: 50%; vertical-align: top; border: none;"><p><strong>От Заказчика:</strong></p><p><span data-macro="company.signature_img">{{company.signature_img}}</span> <span data-macro="company.seal_img">{{company.seal_img}}</span></p><p><span data-macro="company.signer_position">{{company.signer_position}}</span> / <span data-macro="company.signer_fio_short">{{company.signer_fio_short}}</span> /</p></td>
<td colwidth="327" style="width: 50%; vertical-align: top; border: none;"><p><strong>От Исполнителя:</strong></p><p><span data-macro="candidate.signature_img">{{candidate.signature_img}}</span></p><p>/ <span data-macro="candidate.fio_short">{{candidate.fio_short}}</span> /</p></td>
</tr></tbody></table>`;
}
