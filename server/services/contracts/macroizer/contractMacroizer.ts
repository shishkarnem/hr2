import { sanitizeContractHtml } from "../../../../src/lib/contracts/contractSanitizer";
import { normalizeSplitMacroTokensInHtml } from "../docxLayoutEnricher";

const MEDIA_MACRO_DEFAULT_PX: Record<string, { w: number; h: number }> = {
  "company.logo_img": { w: 120, h: 36 },
  "company.seal_img": { w: 136, h: 136 },
  "company.signature_img": { w: 160, h: 72 },
  "candidate.signature_img": { w: 160, h: 72 },
};

export const buildMacroChipHtml = (key: string): string => {
  const dims = MEDIA_MACRO_DEFAULT_PX[key];
  if (dims) {
    return `<span class="contract-macro-chip" data-macro="${key}" data-width-px="${dims.w}" data-height-px="${dims.h}">{{${key}}}</span>`;
  }
  return `<span class="contract-macro-chip" data-macro="${key}">{{${key}}}</span>`;
};

export function replaceLegacyPlaceholdersWithMacros(
  html: string,
  defaultSide: "candidate" | "company" = "candidate"
): string {
  const isCo = defaultSide === "company";
  return String(html || "")
    .replace(/###code###/gi, buildMacroChipHtml("contract.number"))
    .replace(/###date_now###/gi, buildMacroChipHtml("contract.date"))
    .replace(/###city###/gi, buildMacroChipHtml("contract.city"))
    .replace(/###FullName_AI###/gi, buildMacroChipHtml(isCo ? "company.signer_fio_short" : "candidate.fio_short"))
    .replace(/###FullName###/gi, buildMacroChipHtml(isCo ? "company.full_name" : "candidate.fio"))
    .replace(
      /###Passport###/gi,
      `${buildMacroChipHtml("candidate.passport_series")} ${buildMacroChipHtml("candidate.passport_number")}`
    )
    .replace(/###DatePassport###/gi, buildMacroChipHtml("candidate.passport_issue_date"))
    .replace(/###GivePassport###/gi, buildMacroChipHtml("candidate.passport_issued_by"))
    .replace(/###Adress###/gi, buildMacroChipHtml(isCo ? "company.legal_address" : "candidate.reg_address"))
    .replace(/###Country###/gi, buildMacroChipHtml(isCo ? "company.country" : "candidate.country"))
    .replace(/###INN###/gi, buildMacroChipHtml(isCo ? "company.inn" : "candidate.inn"))
    .replace(/###BIN###/gi, buildMacroChipHtml(isCo ? "company.inn" : "candidate.inn"))
    .replace(/###SNILS###/gi, buildMacroChipHtml("candidate.snils"))
    .replace(/###OGRNIP###/gi, buildMacroChipHtml(isCo ? "company.ogrn" : "candidate.ogrnip"))
    .replace(/###RS###/gi, buildMacroChipHtml(isCo ? "company.checking_account" : "candidate.checking_account"))
    .replace(/###KS###/gi, buildMacroChipHtml(isCo ? "company.corr_account" : "candidate.corr_account"))
    .replace(/###Bank###/gi, buildMacroChipHtml(isCo ? "company.bank_name" : "candidate.bank_name"))
    .replace(/###BIK###/gi, buildMacroChipHtml(isCo ? "company.bik" : "candidate.bik"))
    .replace(/###Phone###/gi, buildMacroChipHtml(isCo ? "company.phone" : "candidate.phone"))
    .replace(/###Email###/gi, buildMacroChipHtml(isCo ? "company.email" : "candidate.email"))
    .replace(/###CompanyFullName###/gi, buildMacroChipHtml("company.full_name"))
    .replace(/###CompanyShortName###/gi, buildMacroChipHtml("company.short_name"))
    .replace(/###CompanyINN###/gi, buildMacroChipHtml("company.inn"))
    .replace(/###CompanyKPP###/gi, buildMacroChipHtml("company.kpp"))
    .replace(/###CompanyOGRN###/gi, buildMacroChipHtml("company.ogrn"))
    .replace(/###CompanyAddress###/gi, buildMacroChipHtml("company.legal_address"))
    .replace(/###CompanyBank###/gi, buildMacroChipHtml("company.bank_name"))
    .replace(/###CompanyBIK###/gi, buildMacroChipHtml("company.bik"))
    .replace(/###CompanyRS###/gi, buildMacroChipHtml("company.checking_account"))
    .replace(/###CompanyKS###/gi, buildMacroChipHtml("company.corr_account"))
    .replace(/###CompanySigner###/gi, buildMacroChipHtml("company.signer_fio"))
    .replace(/###CompanyPosition###/gi, buildMacroChipHtml("company.signer_position"))
    .replace(/###CompanyPhone###/gi, buildMacroChipHtml("company.phone"))
    .replace(/###CompanyEmail###/gi, buildMacroChipHtml("company.email"))
    .replace(/###CompanyWebsite###/gi, buildMacroChipHtml("company.website"));
}

export function wrapPlainMacroPlaceholdersWithChips(html: string): string {
  // Single-pass matcher: keep existing <span ... data-macro="...">...</span> untouched, wrap bare {{key}} in chips
  return String(html || "").replace(
    /(<span\b[^>]*data-macro=["'][^"']+["'][^>]*>[\s\S]*?<\/span>)|\{\{\s*([a-z0-9_.]+)\s*\}\}/gi,
    (full, existingSpan: string | undefined, bareKey: string | undefined) => {
      if (existingSpan) return full;
      if (!bareKey) return full;
      return buildMacroChipHtml(bareKey.trim());
    }
  );
}

function isBlankPlaceholderOrSample(valHtml: string): boolean {
  const plain = valHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return true;
  if (/^[_\-—–.\s/\\[\]«»"']+$/.test(plain)) return true;
  if (/^\[[^\]]+\]$/.test(plain)) return true;
  if (/^(?:указать|заполнить|не\s*указано|нет\s*данных)/i.test(plain)) return true;
  if (/(?:РентРоп|RentRop|rent-rop\.com|arenda-ropa\.com|Ваксман|Гаврюшина|Rakhmankulova|7726477438|230140021230|77840108|40702810120000031055|30101810745374525104|Банк Точка|ЦентрКредит|Banking Circle)/i.test(plain)) {
    return true;
  }
  return false;
}

export function macroizeLabeledCellContent(cellHtml: string, side: "company" | "candidate"): string {
  const labelRules: Array<{ regex: RegExp; macroKey: string }> =
    side === "company"
      ? [
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Полное\s+наименование(?:\s+организации)?|Наименование\s+организации|Full\s*name)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.full_name" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Краткое\s+наименование|Сокращ[её]нное\s+наименование)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.short_name" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Юр\.?\s*адрес|Юридический\s+адрес|Адрес|Место\s+нахождения|Legal(?:\/Postal)?\s+address)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.legal_address" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Факт\.?\s*адрес|Фактический\s+адрес|Почтовый\s+адрес|Actual\s+address)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.actual_address" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ОГРН(?:ИП)?|БИН|Reg\.?\s*(?:No|№)?)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.ogrn" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:КПП)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.kpp" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ИНН|УНП|BIN\/INN(?:\/CR)?|Tax\s*ID)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.inn" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:р\/с|Р\/с|ИИК|Расч[её]тный\s+сч[её]т|Bank\s+Account(?:\/IBAN)?)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.checking_account" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:IBAN)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.iban" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:к\/с|К\/с|Корр?\.?\s*сч[её]т|Корреспондентский\s+сч[её]т)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.corr_account" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Банк|Наименование\s+банка|At\s+the\s+Bank|Bank)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.bank_name" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:БИК|БИК\s*\/\s*SWIFT)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.bik" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:SWIFT(?:\s*\/\s*BIC)?)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.swift" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ОКПО)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.okpo" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ОКАТО)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.okato" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ОКВЭД(?:\s*\(основной\))?)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.okved" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Подписант|Генеральный\s+директор|Директор)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.signer_fio" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Тел\.?|Телефон|Contact\s+phone|Phone)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.phone" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:E-?mail|Электронная\s+почта|Email\s+address)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.email" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Сайт|Website|Web)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "company.website" },
        ]
      : [
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ФИО|Ф\.И\.О\.|Full\s*name)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.fio" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Адрес(?:\s+регистрации)?|Прописка)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.reg_address" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ИНН|БИН|Tax\s*ID)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.inn" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:СНИЛС)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.snils" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:ОГРНИП)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.ogrnip" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:р\/с|Р\/с|Сч[её]т|Расч[её]тный\s+сч[её]т)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.checking_account" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:к\/с|К\/с|Корр?\.?\s*сч[её]т)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.corr_account" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Банк)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.bank_name" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:БИК)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.bik" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:Тел\.?|Телефон)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.phone" },
          { regex: /^(\s*(?:<(?:strong|b)[^>]*>)?\s*(?:E-?mail|Электронная\s+почта)\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i, macroKey: "candidate.email" },
        ];

  // Process paragraph-by-paragraph so consecutive <p>...</p><p>...</p> on one line all match cleanly
  return String(cellHtml || "").replace(/<p(\b[^>]*)>([\s\S]*?)<\/p>/gi, (pFull, pAttrs: string, inner: string) => {
    if (inner.includes("data-macro=")) return pFull;

    // Combined INN/KPP line inside a single paragraph
    if (side === "company") {
      const innKppMatch = inner.match(
        /^(\s*(?:<(?:strong|b)[^>]*>)?\s*ИНН\s*\/\s*КПП\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i
      );
      if (innKppMatch && isBlankPlaceholderOrSample(innKppMatch[2])) {
        return `<p${pAttrs}>${innKppMatch[1]} ${buildMacroChipHtml("company.inn")} / ${buildMacroChipHtml("company.kpp")}</p>`;
      }
      const separatedInnKpp = inner.match(
        /^(\s*(?:<(?:strong|b)[^>]*>)?\s*ИНН\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*?)(\s*\/\s*(?:<(?:strong|b)[^>]*>)?\s*КПП\s*:?\s*(?:<\/(?:strong|b)>)?\s*:?\s*)([\s\S]*)$/i
      );
      if (separatedInnKpp) {
        const [, p1, v1, p2, v2] = separatedInnKpp;
        const leftVal = isBlankPlaceholderOrSample(v1) ? buildMacroChipHtml("company.inn") : v1;
        const rightVal = isBlankPlaceholderOrSample(v2) ? buildMacroChipHtml("company.kpp") : v2;
        return `<p${pAttrs}>${p1}${leftVal}${p2}${rightVal}</p>`;
      }
    }

    for (const rule of labelRules) {
      const m = inner.match(rule.regex);
      if (!m) continue;
      const prefix = m[1];
      const val = m[2];
      if (!isBlankPlaceholderOrSample(val)) continue;
      const space = /\s$/.test(prefix) ? "" : " ";
      return `<p${pAttrs}>${prefix}${space}${buildMacroChipHtml(rule.macroKey)}</p>`;
    }

    return pFull;
  });
}

function macroizeKeyValueTable(tableHtml: string): string {
  const plainAll = tableHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const isCandidateTable =
    /(?<![\p{L}\p{N}])(?:Исполнитель|Эксперт|Кандидат|Паспорт|СНИЛС|ОГРНИП)(?![\p{L}\p{N}])/iu.test(plainAll) &&
    !/(?<![\p{L}\p{N}])(?:Заказчик|Компания|КПП|ОГРН)(?![\p{L}\p{N}])/iu.test(plainAll);

  const kvRules: Array<{ regex: RegExp; macroKey: string }> = isCandidateTable
    ? [
        { regex: /^(?:ФИО|Ф\.И\.О\.|Full\s*name)$/i, macroKey: "candidate.fio" },
        { regex: /^(?:Дата\s+рождения)$/i, macroKey: "candidate.birth_date" },
        { regex: /^(?:Адрес(?:\s+регистрации)?|Прописка)$/i, macroKey: "candidate.reg_address" },
        { regex: /^(?:ИНН|БИН|Tax\s*ID)$/i, macroKey: "candidate.inn" },
        { regex: /^(?:СНИЛС)$/i, macroKey: "candidate.snils" },
        { regex: /^(?:ОГРНИП)$/i, macroKey: "candidate.ogrnip" },
        { regex: /^(?:р\/с|Расч[её]тный\s+сч[её]т|Личный\s+сч[её]т)$/i, macroKey: "candidate.checking_account" },
        { regex: /^(?:к\/с|Корр?\.?\s*сч[её]т)$/i, macroKey: "candidate.corr_account" },
        { regex: /^(?:Банк|Наименование\s+банка)$/i, macroKey: "candidate.bank_name" },
        { regex: /^(?:БИК)$/i, macroKey: "candidate.bik" },
        { regex: /^(?:Тел\.?|Телефон)$/i, macroKey: "candidate.phone" },
        { regex: /^(?:E-?mail|Электронная\s+почта)$/i, macroKey: "candidate.email" },
      ]
    : [
        { regex: /^(?:Полное\s+наименование(?:\s+организации)?|Наименование\s+организации|Full\s*name)$/i, macroKey: "company.full_name" },
        { regex: /^(?:Краткое\s+наименование|Сокращ[её]нное\s+наименование)$/i, macroKey: "company.short_name" },
        { regex: /^(?:Юр\.?\s*адрес|Юридический\s+адрес|Место\s+нахождения|Legal(?:\s*\/\s*Postal)?\s+address)$/i, macroKey: "company.legal_address" },
        { regex: /^(?:Факт\.?\s*адрес|Фактический\s+адрес|Почтовый\s+адрес|Actual\s+address)$/i, macroKey: "company.actual_address" },
        { regex: /^(?:ИНН|БИН|УНП|BIN\/INN(?:\/CR)?|Tax\s*ID)$/i, macroKey: "company.inn" },
        { regex: /^(?:КПП)$/i, macroKey: "company.kpp" },
        { regex: /^(?:ОГРН|ОГРНИП|Reg\.?\s*(?:No|№)?)$/i, macroKey: "company.ogrn" },
        { regex: /^(?:р\/с|ИИК|Расч[её]тный\s+сч[её]т)$/i, macroKey: "company.checking_account" },
        { regex: /^(?:IBAN|Bank\s+Account(?:\s*\/\s*IBAN)?)$/i, macroKey: "company.iban" },
        { regex: /^(?:к\/с|Корреспондентский\s+сч[её]т|Корр\.?\s*сч[её]т)$/i, macroKey: "company.corr_account" },
        { regex: /^(?:Банк|Наименование\s+банка|At\s+the\s+Bank|Bank)$/i, macroKey: "company.bank_name" },
        { regex: /^(?:БИК)$/i, macroKey: "company.bik" },
        { regex: /^(?:SWIFT(?:\s*\/\s*BIC)?)$/i, macroKey: "company.swift" },
        { regex: /^(?:Валюта(?:\s+расч[её]тов)?|Currency)$/i, macroKey: "company.currency" },
        { regex: /^(?:ОКПО)$/i, macroKey: "company.okpo" },
        { regex: /^(?:ОКАТО)$/i, macroKey: "company.okato" },
        { regex: /^(?:ОКВЭД(?:\s*\(основной\))?)$/i, macroKey: "company.okved" },
        { regex: /^(?:Подписант|ФИО\s+подписанта)$/i, macroKey: "company.signer_fio" },
        { regex: /^(?:Должность(?:\s+подписанта)?)$/i, macroKey: "company.signer_position" },
        { regex: /^(?:Основание\s+полномочий|Действует\s+на\s+основании)$/i, macroKey: "company.acting_basis" },
        { regex: /^(?:Тел\.?|Телефон|Contact\s+phone|Phone)$/i, macroKey: "company.phone" },
        { regex: /^(?:E-?mail|Электронная\s+почта|Email\s+address)$/i, macroKey: "company.email" },
        { regex: /^(?:Сайт|Website|Web)$/i, macroKey: "company.website" },
      ];

  return tableHtml.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (trHtml) => {
    const cellMatches = Array.from(trHtml.matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/gi));
    if (cellMatches.length !== 2) return trHtml;
    const labelPlain = cellMatches[0][3]
      .replace(/<[^>]+>/g, " ")
      .replace(/\s*:\s*$/, "")
      .replace(/\s+/g, " ")
      .trim();
    const valInner = cellMatches[1][3];
    if (valInner.includes("data-macro=")) return trHtml;
    if (!isBlankPlaceholderOrSample(valInner)) return trHtml;

    const matched = kvRules.find((r) => r.regex.test(labelPlain));
    if (!matched) return trHtml;

    const newRight = `<${cellMatches[1][1]}${cellMatches[1][2]}><p>${buildMacroChipHtml(matched.macroKey)}</p></${cellMatches[1][1]}>`;
    return trHtml.replace(cellMatches[1][0], newRight);
  });
}

function rebuildSampleSideBySideRequisitesTable(tableHtml: string, isEng: boolean): string {
  const trMatches = Array.from(tableHtml.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi));
  if (trMatches.length === 0) return tableHtml;

  let leftHeaderHtml = isEng ? "<p><strong>Company</strong></p>" : "<p><strong>Компания</strong></p>";
  let rightHeaderHtml = isEng ? "<p><strong>Expert</strong></p>" : "<p><strong>Эксперт</strong></p>";
  const rightBlocks: string[] = [];
  let hasSignatureLines = /Подпись|Ваксман|Гаврюшина|Rakhmankulova/i.test(tableHtml);

  trMatches.forEach((trM, rIdx) => {
    const cells = Array.from(trM[0].matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)).map((c) => c[1].trim());
    if (cells.length < 2) return;
    const leftPlain = cells[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const isTopHeader =
      rIdx === 0 &&
      trMatches.length > 1 &&
      /^(?:Компания|Заказчик|Раскрывающая\s+сторона|Company|Исполнитель|Эксперт|Expert)$/i.test(leftPlain);
    if (isTopHeader) {
      if (cells[0]) leftHeaderHtml = cells[0];
      if (cells[1]) rightHeaderHtml = cells[1];
      return;
    }

    let rightCell = cells[1];
    if (!rightCell) return;
    const rightPlain = rightCell.replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
    if (!rightPlain) return;

    // Clean leading duplicate "Эксперт" header in single-row blocks
    rightCell = rightCell.replace(/^<p[^>]*>\s*(?:<strong>)?\s*(?:Эксперт|Expert)\s*(?:<\/strong>)?\s*<\/p>/i, "");
    // Clean signature/MP placeholders in candidate column
    if (/(?:подпись|(?<![\p{L}\p{N}])м\.?\s*п\.?(?![\p{L}\p{N}]))/iu.test(rightCell) || /candidate\.fio_short/.test(rightCell)) {
      rightCell = rightCell
        .replace(/<p[^>]*>\s*(?:Подпись|М\.?\s*П\.?|\/?\s*_+\s*\/?)\s*<\/p>/gi, "")
        .trim();
    }
    if (rightCell) rightBlocks.push(rightCell);
  });

  if (hasSignatureLines && !rightBlocks.some((b) => b.includes("candidate.signature_img"))) {
    rightBlocks.push(`<p>${buildMacroChipHtml("candidate.signature_img")}</p>`);
  }

  const companyLines = isEng
    ? [
        `<p><strong>${buildMacroChipHtml("company.full_name")}</strong></p>`,
        `<p><strong>Legal/Postal address:</strong> ${buildMacroChipHtml("company.legal_address")}</p>`,
        `<p><strong>BIN/INN/CR:</strong> ${buildMacroChipHtml("company.inn")}</p>`,
        `<p><strong>Bank Account / IBAN:</strong> ${buildMacroChipHtml("company.iban")}</p>`,
        `<p><strong>At the Bank:</strong> ${buildMacroChipHtml("company.bank_name")}</p>`,
        `<p><strong>SWIFT / BIC:</strong> ${buildMacroChipHtml("company.swift")}</p>`,
        `<p><strong>Contact phone:</strong> ${buildMacroChipHtml("company.phone")}</p>`,
        `<p><strong>Email address:</strong> ${buildMacroChipHtml("company.email")}</p>`,
        `<p><strong>Website:</strong> ${buildMacroChipHtml("company.website")}</p>`,
      ]
    : [
        `<p><strong>${buildMacroChipHtml("company.short_name")}</strong></p>`,
        `<p><strong>Юр. адрес:</strong> ${buildMacroChipHtml("company.legal_address")}</p>`,
        `<p><strong>ИНН:</strong> ${buildMacroChipHtml("company.inn")} / <strong>КПП:</strong> ${buildMacroChipHtml("company.kpp")}</p>`,
        `<p><strong>ОГРН / БИН:</strong> ${buildMacroChipHtml("company.ogrn")}</p>`,
        `<p><strong>р/с / ИИК:</strong> ${buildMacroChipHtml("company.checking_account")}</p>`,
        `<p><strong>к/с:</strong> ${buildMacroChipHtml("company.corr_account")}</p>`,
        `<p><strong>Банк:</strong> ${buildMacroChipHtml("company.bank_name")}</p>`,
        `<p><strong>БИК / SWIFT:</strong> ${buildMacroChipHtml("company.bik")}</p>`,
        `<p><strong>Тел.:</strong> ${buildMacroChipHtml("company.phone")}</p>`,
        `<p><strong>Email:</strong> ${buildMacroChipHtml("company.email")}</p>`,
        `<p><strong>Сайт:</strong> ${buildMacroChipHtml("company.website")}</p>`,
      ];

  if (hasSignatureLines) {
    companyLines.push(
      `<p>${buildMacroChipHtml("company.signer_position")} /${buildMacroChipHtml("company.signer_fio_short")}/</p>`,
      `<p>${buildMacroChipHtml("company.signature_img")} ${buildMacroChipHtml("company.seal_img")}</p>`
    );
  }

  const rightBody = rightBlocks.join("") || `<p>${buildMacroChipHtml("candidate.fio")}</p>`;
  return [
    `<table style="width: 100%;">`,
    `<colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup>`,
    `<tbody>`,
    `<tr><td colwidth="327" style="vertical-align: top;">${leftHeaderHtml}</td><td colwidth="327" style="vertical-align: top;">${rightHeaderHtml}</td></tr>`,
    `<tr><td colwidth="327" style="vertical-align: top;">${companyLines.join("")}</td><td colwidth="327" style="vertical-align: top;">${rightBody}</td></tr>`,
    `</tbody>`,
    `</table>`,
  ].join("");
}

function macroizeImportedTables(html: string): string {
  let out = html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
    const plain = tableHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const isEng =
      /\b(?:Legal\/Postal address|Banking Circle|Company|Expert|BIN\/INN|SWIFT)\b/i.test(plain) &&
      !/(?:Юр\.?\s*адрес|Эксперт|Исполнитель|Заказчик)/i.test(plain);

    const hasRentRopSample =
      /(?:7726477438|230140021230|77840108|40702810120000031055|Банк Точка|Банк ЦентрКредит|Banking Circle|GALAXY FACTORY)/i.test(plain);
    const requisiteMarkerHits = [
      /(?<![\p{L}\p{N}])(?:ИНН|БИН|УНП)(?![\p{L}\p{N}])|BIN\/INN|Tax\s*ID/iu,
      /(?<![\p{L}\p{N}])(?:ОГРН|ОГРНИП)(?![\p{L}\p{N}])|Reg\.?\s*No/iu,
      /(?:р\/с|(?<![\p{L}\p{N}])(?:ИИК|IBAN)(?![\p{L}\p{N}])|Расч[её]тный\s+сч)/iu,
      /(?<![\p{L}\p{N}])(?:БИК|SWIFT)(?![\p{L}\p{N}])/iu,
      /(?<![\p{L}\p{N}])(?:Банк|Bank)(?![\p{L}\p{N}])/iu,
      /(?:Юр\.?\s*адрес|Юридический\s+адрес|(?<![\p{L}\p{N}])Адрес(?![\p{L}\p{N}])|Legal(?:\/Postal)?\s+address)/iu,
    ].filter((rx) => rx.test(plain)).length;

    // 1. Key-value 2-column requisites table (Field | Value) — check BEFORE side-by-side sample table
    const trMatches = Array.from(tableHtml.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi));
    const rowCount = trMatches.length;
    const looksLikeSideBySideSides =
      /(?<![\p{L}\p{N}])(?:Заказчик|Компания|Company)(?![\p{L}\p{N}])/iu.test(plain) &&
      /(?<![\p{L}\p{N}])(?:Эксперт|Исполнитель|Expert|Подрядчик)(?![\p{L}\p{N}])/iu.test(plain);
    const kvLabelHits = trMatches.filter((trM) => {
      const tds = Array.from(trM[0].matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi));
      if (tds.length !== 2) return false;
      const leftTxt = tds[0][1].replace(/<[^>]+>/g, " ").replace(/\s*:\s*$/, "").replace(/\s+/g, " ").trim();
      return /^(?:Полное\s+наименование(?:\s+организации)?|Наименование\s+организации|Краткое\s+наименование|Юр\.?\s*адрес|Юридический\s+адрес|Фактический\s+адрес|Почтовый\s+адрес|ИНН|КПП|ОГРН|ОГРНИП|БИН|БИК|SWIFT|IBAN|р\/с|к\/с|Банк|Подписант|Телефон|Тел\.?|E-?mail|Электронная\s+почта|Сайт|ФИО|СНИЛС|Full\s*name|Tax\s*ID|Website|Phone)$/i.test(
        leftTxt
      );
    }).length;

    if (rowCount >= 2 && !looksLikeSideBySideSides && (kvLabelHits >= 2 || (rowCount >= 4 && requisiteMarkerHits >= 3))) {
      return macroizeKeyValueTable(tableHtml);
    }

    // 2. Side-by-side Requisites Table (Company | Candidate)
    if (hasRentRopSample) {
      return rebuildSampleSideBySideRequisitesTable(tableHtml, isEng);
    }

    if (requisiteMarkerHits >= 3) {
      let rowIdx = 0;
      let nextTbl = tableHtml.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (trHtml) => {
        const currentRow = rowIdx++;
        const tds = Array.from(trHtml.matchAll(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi));
        if (tds.length < 2) return trHtml;

        let colIdx = 0;
        return trHtml.replace(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (cellFull, tag: string, attrs: string, inner: string) => {
          const isFirstCol = colIdx === 0;
          colIdx += 1;
          const cellPlain = inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          const isTopColumnHeader =
            currentRow === 0 &&
            /^(?:Компания|Заказчик|Раскрывающая\s+сторона|Company|Исполнитель|Эксперт|Принимающая\s+сторона|Expert|Сторона\s*[12])$/i.test(
              cellPlain
            );
          if (isTopColumnHeader) return cellFull;

          if (isFirstCol) {
            const withCompanyLegacy = wrapPlainMacroPlaceholdersWithChips(
              replaceLegacyPlaceholdersWithMacros(inner, "company")
            );
            return `<${tag}${attrs}>${macroizeLabeledCellContent(withCompanyLegacy, "company")}</${tag}>`;
          }

          const withCandidateLegacy = wrapPlainMacroPlaceholdersWithChips(
            replaceLegacyPlaceholdersWithMacros(inner, "candidate")
          );
          return `<${tag}${attrs}>${macroizeLabeledCellContent(withCandidateLegacy, "candidate")}</${tag}>`;
        });
      });

      // Inject signature media chip into candidate cell if Подпись / МП lines follow candidate FIO
      nextTbl = nextTbl.replace(
        /(<td\b[^>]*>(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?data-macro="candidate\.fio"(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?)(?:<p[^>]*>\s*(?:Подпись|М\.?\s*П\.?|\/?\s*_+\s*\/?)\s*<\/p>\s*)+/gi,
        (m, prefix: string) => {
          if (m.includes("candidate.signature_img")) return m;
          return `${prefix}<p>${buildMacroChipHtml("candidate.signature_img")}</p><p>/${buildMacroChipHtml("candidate.fio_short")}/</p>`;
        }
      );
      return nextTbl;
    }

    // 3. Dedicated Signature Table
    const isKnownSignTable =
      /(?:Ваксман|Гаврюшина|Rakhmankulova|company\.signer_fio)/i.test(plain) &&
      /(?:Эксперт|Исполнитель|Expert|candidate\.fio)/i.test(plain);
    const isGenericSignTable =
      /(?<![\p{L}\p{N}])(?:Заказчик|От\s+Заказчика|От\s+Компании|Компания|Company)(?![\p{L}\p{N}])/iu.test(plain) &&
      /(?<![\p{L}\p{N}])(?:Эксперт|Исполнитель|Подрядчик|Expert)(?![\p{L}\p{N}])/iu.test(plain) &&
      /(?:подпис|(?<![\p{L}\p{N}])м\.?\s*п\.?(?![\p{L}\p{N}])|signature|_{5,})/iu.test(plain);

    if (isKnownSignTable) {
      let nextTbl = tableHtml.replace(
        /<td\b([^>]*)>(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?(?:Ваксман|Гаврюшина|Rakhmankulova|company\.signer_fio)(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?<\/td>/gi,
        (cellFull, attrs: string) => {
          if (cellFull.includes("company.signature_img") && cellFull.includes("company.seal_img")) return cellFull;
          const sig = buildMacroChipHtml("company.signature_img");
          const seal = buildMacroChipHtml("company.seal_img");
          const body = isEng
            ? `<p><strong>Company: ${buildMacroChipHtml("company.short_name")}</strong></p><p>${buildMacroChipHtml("company.signer_position")}: ${buildMacroChipHtml("company.signer_fio_short")}</p><p>${sig} ${seal}</p>`
            : `<p><strong>${buildMacroChipHtml("company.signer_position")} ${buildMacroChipHtml("company.short_name")}</strong></p><p>/${buildMacroChipHtml("company.signer_fio_short")}/</p><p>${sig} ${seal}</p>`;
          return `<td${attrs}>${body}</td>`;
        }
      );
      nextTbl = nextTbl.replace(
        /<td\b([^>]*)>(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?(?:Эксперт|Исполнитель|Expert)(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?(?:data-macro="candidate\.fio_short"|\{\{candidate\.fio_short\}\})(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?<\/td>/gi,
        (cellFull, attrs: string) => {
          if (cellFull.includes("candidate.signature_img")) return cellFull;
          const sig = buildMacroChipHtml("candidate.signature_img");
          const body = isEng
            ? `<p><strong>Expert</strong></p><p>/${buildMacroChipHtml("candidate.fio_short")}/</p><p>${sig}</p>`
            : `<p><strong>Эксперт</strong></p><p>/${buildMacroChipHtml("candidate.fio_short")}/</p><p>${sig}</p>`;
          return `<td${attrs}>${body}</td>`;
        }
      );
      return nextTbl;
    }

    if (isGenericSignTable) {
      return tableHtml.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (trHtml) => {
        const cells = Array.from(trHtml.matchAll(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi));
        if (cells.length < 2) return trHtml;
        let colIdx = 0;
        return trHtml.replace(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (cellFull, tag: string, attrs: string, inner: string) => {
          const isFirst = colIdx === 0;
          colIdx += 1;
          if (isFirst) {
            if (inner.includes("company.signature_img") || !/(?:_{4,}|подпис|(?<![\p{L}\p{N}])м\.?\s*п\.?(?![\p{L}\p{N}])|signature)/iu.test(inner)) {
              return cellFull;
            }
            const cleaned = inner.replace(/<p[^>]*>\s*(?:М\.?\s*П\.?|Подпись\s*:?|\/?\s*_+\s*\/?)\s*<\/p>/gi, "");
            return `<${tag}${attrs}>${cleaned}<p>${buildMacroChipHtml("company.signature_img")} ${buildMacroChipHtml("company.seal_img")}</p></${tag}>`;
          }
          if (inner.includes("candidate.signature_img") || !/(?:_{4,}|подпис|(?<![\p{L}\p{N}])м\.?\s*п\.?(?![\p{L}\p{N}])|signature)/iu.test(inner)) {
            return cellFull;
          }
          const cleaned = inner.replace(/<p[^>]*>\s*(?:М\.?\s*П\.?|Подпись\s*:?|\/?\s*_+\s*\/?)\s*<\/p>/gi, "");
          return `<${tag}${attrs}>${cleaned}<p>${buildMacroChipHtml("candidate.signature_img")}</p></${tag}>`;
        });
      });
    }

    return tableHtml;
  });

  // Remove orphaned floating seal <p>(<strong>)?<img ...></p> directly BEFORE or AFTER a requisites/signature table when seal_img chip is active
  if (out.includes('data-macro="company.seal_img"') || out.includes('data-macro="company.inn"')) {
    out = out
      .replace(/(?:<p[^>]*>\s*(?:<strong>)?\s*<img\b[^>]*>\s*(?:<\/strong>)?\s*<\/p>\s*)+(<table\b)/gi, "$1")
      .replace(/(<\/table>\s*)(?:<p[^>]*>\s*(?:<strong>)?\s*<img\b[^>]*>\s*(?:<\/strong>)?\s*<\/p>\s*)+/gi, "$1");
  }

  return out;
}

export function macroizeImportedContractHtml(rawHtml: string): string {
  let html = normalizeSplitMacroTokensInHtml(String(rawHtml || ""));
  html = wrapPlainMacroPlaceholdersWithChips(html);
  html = macroizeImportedTables(html);
  html = replaceLegacyPlaceholdersWithMacros(html, "candidate");
  html = wrapPlainMacroPlaceholdersWithChips(html);

  // Macroize known RentROP preambles if importing Google Docs directly
  html = html.replace(
    /(?:ООО\s*«РентРоп»|ТОО\s*«РентРоп»)\s*в\s*лице\s*генерального\s*директора\s*(?:Ваксман\s*Ольги\s*Юрьевны|Гаврюшиной\s*Анны\s*Алексеевны)\s*,\s*действующ(?:его|ей)\s*на\s*основании\s*Устава/gi,
    `${buildMacroChipHtml("company.short_name")} в лице ${buildMacroChipHtml("company.signer_position_genitive")} ${buildMacroChipHtml("company.signer_fio_genitive")}, действующего на основании ${buildMacroChipHtml("company.acting_basis")}`
  );
  html = html.replace(
    /(?:<strong>\s*)?(?:“|"|&laquo;|&#x201C;)?RENTROP LIMITED(?:”|"|&raquo;|&#x201D;)?\s*(?:<\/strong>)?\s*represented\s*by\s*its\s*General\s*Director,\s*Ms\s*(?:<strong>)?\s*Rakhmankulova\s*Albina\s*(?:<\/strong>)?,\s*acting\s*pursuant\s*to\s*its\s*constitutional\s*documents/gi,
    `<strong>${buildMacroChipHtml("company.full_name")}</strong> represented by its ${buildMacroChipHtml("company.signer_position")}, ${buildMacroChipHtml("company.signer_fio")}, acting pursuant to its ${buildMacroChipHtml("company.acting_basis")}`
  );

  return sanitizeContractHtml(html);
}

export function macroizeImportedHeaderFooterHtml(rawHtml: string): string {
  let html = normalizeSplitMacroTokensInHtml(String(rawHtml || ""));
  html = replaceLegacyPlaceholdersWithMacros(html);
  html = wrapPlainMacroPlaceholdersWithChips(html);
  return sanitizeContractHtml(html);
}
