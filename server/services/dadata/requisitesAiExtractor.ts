import { queryGetPg, queryRunPg } from "../../db/protalkDb";
import { callProTalkLLM, getProTalkPrompt } from "../protalkAi";
import { tryParseLLMJson } from "../utils";
import { lookupOrSuggestBank, lookupOrSuggestParty } from "./dadataClient";
import {
  composeActingBasis,
  getJurisdictionSpec,
} from "../../../src/lib/contracts/jurisdictions/jurisdictionsCatalog";
import { parseRequisiteCardText } from "../../../src/lib/contracts/jurisdictions/requisiteTextParser";

export const REQUISITES_PARSE_PROMPT_KEY = "company_requisites_parse";
export const REQUISITES_PARSE_PROMAX_PROMPT_KEY = "company_requisites_parse_promax";

const JSON_SCHEMA_INSTRUCTION = `Верни СТРОГО валидный JSON без markdown-обёрток (\`\`\`json), без таблиц, без пояснений и без лишнего текста:
{
  "country_code": "RU",
  "country_name": "Россия",
  "legal_form": "ООО",
  "title": "",
  "short_name": "",
  "full_name": "",
  "inn": "",
  "kpp": "",
  "ogrn": "",
  "tax_id_label": "",
  "reg_id_label": "",
  "kpp_label": "",
  "legal_address": "",
  "actual_address": "",
  "bank_name": "",
  "bik": "",
  "bank_swift": "",
  "bank_iban": "",
  "checking_account": "",
  "corr_account": "",
  "currency": "RUB",
  "signer_fio": "",
  "signer_position": "",
  "authority_type": "charter",
  "poa_number": "",
  "poa_date": "",
  "acting_basis": "Устав",
  "phone": "",
  "email": "",
  "website": "",
  "extra_fields": {
    "okpo": "",
    "okato": "",
    "oktmo": "",
    "okved": "",
    "routing_number": "",
    "intermediary_bank": "",
    "tax_regime": ""
  }
}`;

const DEFAULT_SYSTEM_PROMPT = `Ты — ведущий юридический аналитик платформы «Робот Рекрутер» (RRcompany).
Извлеки все реквизиты компании (РФ, СНГ или зарубежной юрисдикции) и верни ТОЛЬКО сырой валидный JSON-объект без таблиц и markdown.

Правила:
1. Определи страну (country_code: RU, KZ, BY, UZ, AM, KG, GE, AZ, HK, US, AE, EU, TR, GB, INTL) и ОПФ (legal_form — кратким кодом: ООО, ИП, АО, ПАО, ФГУП, Самозанятый, ТОО, LLC, Inc, Ltd, FZCO, GmbH и т.д.).
2. Для ИП, самозанятых, КЗ, РБ и всех иностранных компаний kpp ВСЕГДА "". Для иностранных компаний укажи локальные подписи полей (tax_id_label: EIN / TIN, VAT ID, CR / BR No., TRN и т.д.; reg_id_label; kpp_label: "").
3. Никогда не склеивай разные поля: отделяй Юридический адрес от Почтового/Фактического, Банк от БИК и Р/с. Если какое-то значение отсутствует в тексте, оставь пустую строку "", НЕ пиши «Не указано».
4. ФИО подписанта в Именительном падеже (signer_fio), должность (signer_position) — отдельно без капслока. Если доверенность — заполни authority_type="poa", poa_number, poa_date.

${JSON_SCHEMA_INSTRUCTION}`;

const DEFAULT_USER_TEMPLATE = `ВАЖНО: Ответь СТРОГО одним сырым JSON-объектом по схеме ниже. ЗАПРЕЩЕНО отвечать таблицей Markdown, текстом или обёрткой \`\`\`json. Если поля нет в тексте — ставь "" (НЕ пиши «Не указано»).

Правила разбора:
- Определи страну и юрисдикцию (RU для РФ; KZ/BY/UZ/... для СНГ; US/HK/AE/EU/GB/TR/INTL для зарубежных).
- Различай поля: для ИП, самозанятых и иностранных компаний "kpp": "". Для зарубежных укажи "tax_id_label" (например EIN / TIN, CR / BR No., VAT ID, TRN), "reg_id_label", "currency" (USD, EUR, HKD, AED и т.д.).
- Не склеивай Юридический адрес и Почтовый/Фактический адрес.
- "bank_name" — только название банка без Р/с, БИК и К/с.
- "short_name" — краткое наименование с ОПФ (например ООО «Весна»), "title" — краткое имя профиля.
- "signer_fio" — только ФИО в Именительном падеже, "signer_position" — только должность (с заглавной буквы, без капслока).

${JSON_SCHEMA_INSTRUCTION}

Подсказка выбранной юрисдикции в форме: {{country_hint}}

ТЕКСТ РЕКВИЗИТОВ:
{{raw_text}}`;

let promptSyncDone = false;

export async function ensureRequisitesAiPromptsInDb(): Promise<void> {
  if (promptSyncDone) return;
  try {
    const entries = [
      {
        id: "p-req-parse-1",
        key: REQUISITES_PARSE_PROMPT_KEY,
        name: "Разбор карточки реквизитов компании (РФ, СНГ, зарубежные)",
        botId: "pt-2",
        desc: "Извлекает структурированные реквизиты компании в JSON из текста с различением российских и иностранных юрисдикций (RRcompany).",
      },
      {
        id: "p-req-parse-promax-1",
        key: REQUISITES_PARSE_PROMAX_PROMPT_KEY,
        name: "ProMax Разбор карточки реквизитов компании (РФ, СНГ, зарубежные)",
        botId: "pt-promax-2",
        desc: "Резервный ProMax промпт для глубокого разбора реквизитов российских и иностранных компаний в JSON.",
      },
    ];

    for (const entry of entries) {
      const existing = await queryGetPg<{ id: string; user_prompt_template?: string }>(
        `SELECT id, user_prompt_template FROM protalk_prompts WHERE prompt_key = $1 LIMIT 1`,
        [entry.key]
      );
      if (!existing) {
        await queryRunPg(
          `INSERT INTO protalk_prompts (
             id, prompt_key, prompt_name, bot_id, system_prompt, user_prompt_template,
             function_id, description, is_active, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, '1', NOW(), NOW())
           ON CONFLICT (prompt_key) DO NOTHING`,
          [
            entry.id,
            entry.key,
            entry.name,
            entry.botId,
            DEFAULT_SYSTEM_PROMPT,
            DEFAULT_USER_TEMPLATE,
            entry.desc,
          ]
        );
      } else if (!String(existing.user_prompt_template || "").includes('"extra_fields"')) {
        // Ensure ProTalk user prompt template contains full JSON schema (ProTalk drops system role)
        await queryRunPg(
          `UPDATE protalk_prompts
           SET system_prompt = $1, user_prompt_template = $2, updated_at = NOW()
           WHERE prompt_key = $3`,
          [DEFAULT_SYSTEM_PROMPT, DEFAULT_USER_TEMPLATE, entry.key]
        );
      }
    }
    promptSyncDone = true;
  } catch (err) {
    console.warn("[RequisitesAI] Prompt seed notice:", err);
  }
}

const EMPTY_PLACEHOLDER_RE =
  /^(?:не\s+указан[оаы]?|не\s+определен[оаы]?|отсутствует|нет\s+данных|нет|unknown|none|null|n\/a|-|—|–|\.{2,})$/i;

function cleanStr(v: unknown, maxLen = 400): string {
  const s = String(v ?? "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  if (!s || EMPTY_PLACEHOLDER_RE.test(s)) return "";
  return s;
}

function buildShortNameFromFullName(fullName: string): string {
  const s = fullName.trim();
  if (!s) return "";
  return s
    .replace(/^Общество с ограниченной ответственностью\s+/i, "ООО ")
    .replace(/^Публичное акционерное общество\s+/i, "ПАО ")
    .replace(/^Открытое акционерное общество\s+/i, "ОАО ")
    .replace(/^Закрытое акционерное общество\s+/i, "ЗАО ")
    .replace(/^Акционерное общество\s+/i, "АО ")
    .replace(/^Федеральное государственное унитарное предприятие\s+/i, "ФГУП ")
    .replace(/^Индивидуальный предприниматель\s+/i, "ИП ")
    .replace(/^Товарищество с ограниченной ответственностью\s+/i, "ТОО ")
    .trim();
}

function normalizeUrl(raw: unknown): string {
  const s = cleanStr(raw, 200);
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}/i.test(s)) return `https://${s}`;
  return s;
}

function detectCountryCode(rawCountryOrText: string, fallback = "RU"): string {
  const s = rawCountryOrText.trim().toUpperCase();
  const codeMatch = s.match(/\b(RU|KZ|BY|UZ|AM|KG|GE|AZ|MD|TJ|HK|US|AE|EU|TR|GB|CN|SG|CY|INTL)\b/);
  if (codeMatch?.[1]) return codeMatch[1];
  if (/РОССИ|RUSSIA/i.test(s)) return "RU";
  if (/КАЗАХСТАН|KAZAKHSTAN/i.test(s)) return "KZ";
  if (/БЕЛАРУС|БЕЛОРУС|BELARUS/i.test(s)) return "BY";
  if (/УЗБЕКИСТ|UZBEKISTAN/i.test(s)) return "UZ";
  if (/АРМЕНИ|ARMENIA/i.test(s)) return "AM";
  if (/КЫРГЫЗ|КИРГИЗ|KYRGYZ/i.test(s)) return "KG";
  if (/ГРУЗИ|GEORGIA/i.test(s)) return "GE";
  if (/АЗЕРБАЙДЖ|AZERBAIJAN/i.test(s)) return "AZ";
  if (/ГОНКОНГ|HONG\s*KONG/i.test(s)) return "HK";
  if (/США|UNITED\s*STATES|USA|DELAWARE|CALIFORNIA/i.test(s)) return "US";
  if (/ОАЭ|UAE|EMIRATES|DUBAI|ABU\s*DHABI/i.test(s)) return "AE";
  if (/ТУРЦ|TURK|TÜRK/i.test(s)) return "TR";
  if (/ВЕЛИКОБРИТ|UNITED\s*KINGDOM|\bUK\b|LONDON/i.test(s)) return "GB";
  if (/ЕВРО|GERMANY|FRANCE|NETHERLANDS|POLAND|CYPRUS|ESTONIA|LATVIA|LITHUANIA/i.test(s)) return "EU";
  return fallback;
}

function normalizeLegalForm(rawForm: string, countryCode: string, shortOrFullName: string): string {
  const spec = getJurisdictionSpec(countryCode);
  const clean = cleanStr(rawForm, 100);
  if (clean) {
    // Direct value or substring match like "Общество с ограниченной ответственностью (ООО)" -> "ООО"
    const parenMatch = clean.match(/\(([A-Za-zА-Яа-яЁё0-9.-]{2,20})\)/);
    if (parenMatch) {
      const foundParen = spec.legalForms.find(
        (lf) => lf.value.toLowerCase() === parenMatch[1].toLowerCase()
      );
      if (foundParen) return foundParen.value;
    }
    const exact = spec.legalForms.find((lf) => lf.value.toLowerCase() === clean.toLowerCase());
    if (exact) return exact.value;
    const partial = spec.legalForms.find(
      (lf) =>
        clean.toLowerCase().includes(lf.value.toLowerCase()) ||
        lf.label.toLowerCase().includes(clean.toLowerCase())
    );
    if (partial) return partial.value;
  }
  const src = `${clean} ${shortOrFullName}`.trim();
  if (/\b(?:ООО|Общество с ограниченной ответственностью)\b/i.test(src)) return "ООО";
  if (/\b(?:ИП|Индивидуальный предприниматель)\b/i.test(src)) return "ИП";
  if (/\b(?:Самозанятый|НПД)\b/i.test(src)) return "Самозанятый";
  if (/\b(?:ПАО|Публичное акционерное)\b/i.test(src)) return "ПАО";
  if (/\b(?:ОАО|Открытое акционерное)\b/i.test(src)) return "ОАО";
  if (/\b(?:НАО|Непубличное акционерное)\b/i.test(src)) return "НАО";
  if (/\b(?:АО|Акционерное общество)\b/i.test(src)) return "АО";
  if (/\b(?:ФГУП)\b/i.test(src)) return "ФГУП";
  if (/\b(?:ТОО)\b/i.test(src)) return "ТОО";
  return clean || spec.legalForms[0]?.value || "ООО";
}

function normalizePositionCase(raw: string): string {
  const s = cleanStr(raw, 150);
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Parses ProTalk Markdown tables (`| Поле | Значение |`) or `Ключ: Значение` output
 * into the same structured dictionary expected from LLM JSON responses.
 */
export function parseProTalkStructuredFallback(aiRaw: string): Record<string, any> | null {
  const text = String(aiRaw || "").trim();
  if (!text) return null;

  const out: Record<string, any> = {};
  const extra: Record<string, string> = {};

  const assignField = (rawKey: string, rawVal: string) => {
    const key = cleanStr(rawKey, 120).toLowerCase();
    const val = cleanStr(rawVal, 500);
    if (!key || !val) return;

    if (/полное\s+наименование|full[\s_]?name/.test(key)) out.full_name = val;
    else if (/сокращ[её]нное\s+наименование|краткое\s+наименование|краткое\s+название|short[\s_]?name/.test(key)) out.short_name = val;
    else if (/название\s+профиля|title/.test(key)) out.title = val;
    else if (/страна|юрисдикция|country/.test(key)) out.country_code = detectCountryCode(val, "RU");
    else if (/опф|организационно-правовая|legal[\s_]?form/.test(key)) out.legal_form = val;
    else if (/^(?:инн|бин|унп|tax[\s_]?id|ein|tin|vat)/.test(key) || /инн\s*\/\s*tax/.test(key)) out.inn = val;
    else if (/^(?:кпп|kpp)/.test(key)) out.kpp = val;
    else if (/огрн|reg[\s_]?no|registration/.test(key)) out.ogrn = val;
    else if (/юридический\s+адрес|legal[\s_]?address/.test(key)) out.legal_address = val;
    else if (/фактический\s+адрес|почтовый\s+адрес|actual[\s_]?address/.test(key)) {
      if (!out.actual_address || /фактическ/.test(key)) out.actual_address = val;
    } else if (/^банк$|наименование\s+банка|bank[\s_]?name/.test(key)) out.bank_name = val;
    else if (/^бик$|bik/.test(key)) out.bik = val;
    else if (/swift/.test(key)) out.bank_swift = val;
    else if (/iban/.test(key)) out.bank_iban = val;
    else if (/расч[её]тный\s+сч[её]т|иик|checking[\s_]?account/.test(key)) out.checking_account = val;
    else if (/корр|корреспондентский\s+сч[её]т|corr[\s_]?account/.test(key)) out.corr_account = val;
    else if (/валюта|currency/.test(key)) out.currency = val;
    else if (/полномочи|основани|acting[\s_]?basis/.test(key)) {
      if (!/не\s+указан|отсутству/i.test(val)) out.acting_basis = val;
    } else if (/должность|signer[\s_]?position/.test(key)) out.signer_position = normalizePositionCase(val);
    else if (/подписант|signer[\s_]?fio/.test(key)) {
      const parts = val.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        out.signer_fio = parts[0];
        if (!out.signer_position) out.signer_position = normalizePositionCase(parts.slice(1).join(", "));
      } else {
        out.signer_fio = val;
      }
    } else if (/почта|e-?mail/.test(key)) out.email = val;
    else if (/телефон|phone/.test(key)) out.phone = val;
    else if (/сайт|web|site/.test(key)) out.website = val;
    else if (/окпо|okpo/.test(key)) extra.okpo = val;
    else if (/окато|okato/.test(key)) extra.okato = val;
    else if (/октмо|oktmo/.test(key)) extra.oktmo = val;
    else if (/оквэд|okved/.test(key)) extra.okved = val;
    else if (/routing|aba/.test(key)) extra.routing_number = val;
    else if (/банк-корреспондент|intermediary/.test(key)) extra.intermediary_bank = val;
    else if (/налоговый\s+режим|tax[\s_]?regime/.test(key)) extra.tax_regime = val;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\|?[\s:-]+\|[\s|:-]+$/.test(line)) continue;
    if (line.startsWith("|") && line.endsWith("|")) {
      const cells = line.slice(1, -1).split("|").map((c) => c.trim());
      if (cells.length >= 2 && !/^поле$/i.test(cells[0])) {
        assignField(cells[0], cells.slice(1).join(" | "));
      }
    } else if (/^[-*]?\s*[^:]{2,45}:\s+.+$/.test(line)) {
      const m = line.match(/^[-*]?\s*([^:]{2,45}):\s+(.+)$/);
      if (m) assignField(m[1], m[2]);
    }
  }

  if (Object.keys(extra).length > 0) out.extra_fields = extra;
  return Object.keys(out).length >= 2 ? out : null;
}

export interface ExtractedCompanyRequisitePayload {
  title: string;
  country_code: string;
  country_name: string;
  legal_form: string;
  full_name: string;
  short_name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  tax_id_label: string;
  reg_id_label: string;
  kpp_label: string;
  legal_address: string;
  actual_address: string;
  bank_name: string;
  bik: string;
  bank_swift: string;
  bank_iban: string;
  checking_account: string;
  corr_account: string;
  currency: string;
  signer_fio: string;
  signer_position: string;
  authority_type: string;
  poa_number: string;
  poa_date: string;
  acting_basis: string;
  phone: string;
  email: string;
  website: string;
  extra_requisites_json: string;
}

export async function extractCompanyRequisitesWithAI(params: {
  rawText: string;
  chatId: string;
  employerPublicId: string;
  countryCodeHint?: string;
  useProMax?: boolean;
}): Promise<{ requisite: ExtractedCompanyRequisitePayload; aiUsed: boolean }> {
  await ensureRequisitesAiPromptsInDb();

  const rawText = String(params.rawText || "").trim().slice(0, 12000);
  const countryHint = String(params.countryCodeHint || "RU").trim().toUpperCase();
  const isProMax = Boolean(params.useProMax);
  const promptKey = isProMax ? REQUISITES_PARSE_PROMAX_PROMPT_KEY : REQUISITES_PARSE_PROMPT_KEY;

  const promptData = await getProTalkPrompt(promptKey, DEFAULT_SYSTEM_PROMPT, isProMax);
  const userTemplate =
    promptData.user_prompt_template && promptData.user_prompt_template.includes('"extra_fields"')
      ? promptData.user_prompt_template
      : DEFAULT_USER_TEMPLATE;

  const userContent = userTemplate
    .replace(/\{\{country_hint\}\}/g, countryHint)
    .replace(/\{\{raw_text\}\}/g, rawText);

  // IMPORTANT: Send prompt + JSON schema inside the `user` message because ProTalk strips `system` role messages
  const aiRaw = await callProTalkLLM(
    "company",
    [{ role: "user", content: userContent }],
    params.chatId,
    params.employerPublicId,
    undefined,
    promptKey,
    isProMax
  );

  const det = parseRequisiteCardText(rawText);
  let aiParsed = tryParseLLMJson<Record<string, any>>(aiRaw);
  if (!aiParsed || typeof aiParsed !== "object" || Array.isArray(aiParsed) || Object.keys(aiParsed).length === 0) {
    aiParsed = parseProTalkStructuredFallback(aiRaw);
  }
  if (!aiParsed || typeof aiParsed !== "object" || Object.keys(aiParsed).length === 0) {
    if (Object.keys(det).length < 2) {
      throw new Error("Нейросеть не смогла распознать реквизиты компании. Попробуйте RR ProMax.");
    }
    aiParsed = {};
  }

  const rawCountry = detectCountryCode(
    `${cleanStr(aiParsed.country_code, 30)} ${cleanStr(aiParsed.country_name, 60)}`,
    countryHint || "RU"
  );
  const spec = getJurisdictionSpec(rawCountry);
  const isRu = spec.code === "RU";

  const fullName = cleanStr(aiParsed.full_name, 400) || cleanStr(det.full_name, 400);
  const shortNameRaw = cleanStr(aiParsed.short_name, 200) || cleanStr(det.short_name, 200);
  const shortName = shortNameRaw || buildShortNameFromFullName(fullName);

  const legalForm = normalizeLegalForm(cleanStr(aiParsed.legal_form, 100), spec.code, `${shortName} ${fullName}`);
  const hideKpp = !spec.fields.showKpp || /^(ИП|Самозанятый)$/i.test(legalForm);

  const inn = cleanStr(det.inn, 60) || cleanStr(aiParsed.inn, 60);
  const kpp = hideKpp ? "" : cleanStr(det.kpp, 40) || cleanStr(aiParsed.kpp, 40);
  const ogrn = cleanStr(det.ogrn, 60) || cleanStr(aiParsed.ogrn, 60);
  const bik = cleanStr(det.bik, 60) || cleanStr(aiParsed.bik, 60);
  const checkingAccount = cleanStr(det.checking_account, 80) || cleanStr(aiParsed.checking_account, 80);
  let corrAccount = cleanStr(det.corr_account, 60) || cleanStr(aiParsed.corr_account, 60);
  let bankSwift = (cleanStr(aiParsed.bank_swift, 60) || cleanStr(det.bank_swift, 60)).toUpperCase();
  const bankIban = cleanStr(aiParsed.bank_iban, 80) || cleanStr(det.bank_iban, 80);

  let legalAddress = cleanStr(aiParsed.legal_address, 500) || cleanStr(det.legal_address, 500);
  let actualAddress = cleanStr(aiParsed.actual_address, 500) || cleanStr(det.actual_address, 500);
  let bankName = cleanStr(aiParsed.bank_name, 350) || cleanStr(det.bank_name, 350);

  let signerFio = cleanStr(aiParsed.signer_fio, 200) || cleanStr(det.signer_fio, 200);
  let signerPosition =
    normalizePositionCase(aiParsed.signer_position) ||
    normalizePositionCase(det.signer_position) ||
    spec.legalForms.find((lf) => lf.value === legalForm)?.defaultPosition ||
    spec.legalForms[0]?.defaultPosition ||
    "Генеральный директор";

  if (signerFio.includes(",")) {
    const parts = signerFio.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      signerFio = parts[0];
      if (!cleanStr(aiParsed.signer_position, 150)) {
        signerPosition = normalizePositionCase(parts.slice(1).join(", ")) || signerPosition;
      }
    }
  }

  let enrichedFullName = fullName;
  let enrichedShortName = shortName;
  let enrichedKpp = kpp;
  let enrichedOgrn = ogrn;
  let enrichedPhone = cleanStr(aiParsed.phone, 60) || cleanStr(det.phone, 60);
  let enrichedEmail = cleanStr(aiParsed.email, 140) || cleanStr(det.email, 140);
  let enrichedWebsite = normalizeUrl(aiParsed.website || det.website);

  if (spec.supportsDaDataParty && inn.length >= 9) {
    try {
      const parties = await lookupOrSuggestParty({ query: inn, countryCode: spec.code });
      const hit = parties[0];
      if (hit) {
        if (!enrichedShortName) enrichedShortName = hit.short_name;
        if (!enrichedFullName) enrichedFullName = hit.full_name;
        if (!enrichedKpp && !hideKpp) enrichedKpp = hit.kpp;
        if (!enrichedOgrn) enrichedOgrn = hit.ogrn;
        if (!legalAddress) legalAddress = hit.legal_address;
        if (!actualAddress) actualAddress = hit.actual_address || legalAddress;
        if (!signerFio) signerFio = hit.signer_fio;
        if (!cleanStr(aiParsed.signer_position, 150) && hit.signer_position) {
          signerPosition = normalizePositionCase(hit.signer_position);
        }
        if (!enrichedPhone && hit.phone) enrichedPhone = hit.phone;
        if (!enrichedEmail && hit.email) enrichedEmail = hit.email;
        if (!enrichedWebsite && hit.website) enrichedWebsite = hit.website;
      }
    } catch {
      // DaData enrichment is best-effort
    }
  }

  if (!actualAddress && legalAddress) {
    actualAddress = legalAddress;
  }

  if (spec.supportsDaDataBank && (bik.length === 9 || bankSwift.length >= 8)) {
    try {
      const banks = await lookupOrSuggestBank({ query: bik || bankSwift });
      const b = banks[0];
      if (b) {
        if (!bankName) bankName = b.bank_name;
        if (!corrAccount && b.corr_account) corrAccount = b.corr_account;
        if (!bankSwift && b.swift) bankSwift = b.swift.toUpperCase();
      }
    } catch {
      // DaData bank lookup is best-effort
    }
  }

  const authorityType =
    cleanStr(aiParsed.authority_type, 40) ||
    (isRu && legalForm === "ИП" ? "egrip" : isRu ? "charter" : "constitutional");
  const poaNumber = cleanStr(aiParsed.poa_number, 80);
  const poaDate = cleanStr(aiParsed.poa_date, 40);
  const rawBasis = cleanStr(aiParsed.acting_basis, 250);
  const actingBasis =
    rawBasis && !/не\s+указан|отсутству/i.test(rawBasis)
      ? rawBasis
      : composeActingBasis({ authorityType, poaNumber, poaDate });

  const extraObj: Record<string, string> = {};
  const aiExtra = aiParsed.extra_fields && typeof aiParsed.extra_fields === "object" ? aiParsed.extra_fields : {};
  for (const k of ["okpo", "okato", "oktmo", "okved", "routing_number", "intermediary_bank", "tax_regime"]) {
    const val = cleanStr((aiExtra as any)[k], 200) || cleanStr((det as any)[k], 200);
    if (val) extraObj[k] = val;
  }

  const title =
    cleanStr(aiParsed.title, 160) ||
    enrichedShortName ||
    enrichedFullName ||
    (inn ? `${spec.fields.taxIdLabel} ${inn}` : "Реквизиты организации");

  return {
    aiUsed: true,
    requisite: {
      title,
      country_code: spec.code,
      country_name: cleanStr(aiParsed.country_name, 80) || spec.name,
      legal_form: legalForm,
      full_name: enrichedFullName || enrichedShortName,
      short_name: enrichedShortName || buildShortNameFromFullName(enrichedFullName),
      inn,
      kpp: enrichedKpp,
      ogrn: enrichedOgrn,
      tax_id_label: cleanStr(aiParsed.tax_id_label, 60) || spec.fields.taxIdLabel,
      reg_id_label: cleanStr(aiParsed.reg_id_label, 60) || spec.fields.regIdLabel,
      kpp_label: hideKpp ? "" : cleanStr(aiParsed.kpp_label, 60) || spec.fields.kppLabel,
      legal_address: legalAddress,
      actual_address: actualAddress,
      bank_name: bankName,
      bik,
      bank_swift: bankSwift,
      bank_iban: bankIban,
      checking_account: checkingAccount,
      corr_account: corrAccount,
      currency: cleanStr(aiParsed.currency, 30).toUpperCase() || spec.fields.defaultCurrency,
      signer_fio: signerFio,
      signer_position: signerPosition,
      authority_type: authorityType,
      poa_number: poaNumber,
      poa_date: poaDate,
      acting_basis: actingBasis,
      phone: enrichedPhone,
      email: enrichedEmail,
      website: enrichedWebsite,
      extra_requisites_json: JSON.stringify(extraObj),
    },
  };
}
