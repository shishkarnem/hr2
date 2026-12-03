export interface ParsedRequisiteText {
  short_name?: string;
  full_name?: string;
  inn?: string;
  kpp?: string;
  ogrn?: string;
  bik?: string;
  bank_name?: string;
  checking_account?: string;
  corr_account?: string;
  bank_swift?: string;
  bank_iban?: string;
  legal_address?: string;
  actual_address?: string;
  phone?: string;
  email?: string;
  website?: string;
  signer_fio?: string;
  signer_position?: string;
  okpo?: string;
  okato?: string;
  okved?: string;
}

function cleanLineVal(raw: string): string {
  return raw
    .replace(/^[\s:–—-]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitInlineLabels(raw: string): string {
  const labelRe =
    /\s+(?=(?:Полное\s+наименование(?:\s+организации)?|Краткое\s+наименование|Юридический\s+адрес|Юр\.?\s*адрес|Фактический\s+адрес|Факт\.?\s*адрес|Почтовый\s+адрес|Адрес\s+для\s+корреспонденции|Legal(?:\s*\/\s*Postal)?\s+address|Actual\s+address|ИНН|КПП|БИК|Р\/С|Р\.С\.|Расч[её]тный\s+сч[её]т|К\/С|К\.С\.|Корреспондентский\s+сч[её]т|ОКПО|ОКАТО|ОКТМО|ОКВЭД|ОГРН(?:ИП)?|БИН|УНП|SWIFT|IBAN|Генеральный\s+директор|(?<!Генеральный\s)Директор|Руководитель|Электронная\s+почта|E-?mail|Телефон|Тел\.|Сайт|Веб-?сайт)(?=$|[\s:–—.,(]))/gi;
  return raw.replace(labelRe, "\n");
}

export function parseRequisiteCardText(rawText: string): ParsedRequisiteText {
  const baseText = String(rawText || "").replace(/\r/g, "");
  if (!baseText.trim()) return {};

  const text = splitInlineLabels(baseText);
  const result: ParsedRequisiteText = {};
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    const low = line.toLowerCase();

    if (!result.full_name && /^полное\s+наименование(?:\s+организации)?(?=$|[\s:–—.,])/i.test(low)) {
      const val = cleanLineVal(line.replace(/^полное\s+наименование(?:\s+организации)?(?=$|[\s:–—.,])/i, ""));
      if (val) result.full_name = val;
    }

    if (!result.short_name && /^краткое\s+наименование(?:\s+организации)?(?=$|[\s:–—.,])/i.test(low)) {
      const val = cleanLineVal(line.replace(/^краткое\s+наименование(?:\s+организации)?(?=$|[\s:–—.,])/i, ""));
      if (val) result.short_name = val;
    }

    if (!result.legal_address && /(?:юр\.?\s*адрес|юридический\s+адрес|адрес\s+регистрации|место\s+нахождения|legal(?:\s*\/\s*postal)?\s+address)/i.test(low)) {
      const val = cleanLineVal(line.replace(/^.*?(?:юр\.?\s*адрес|юридический\s+адрес|адрес\s+регистрации|место\s+нахождения|legal(?:\s*\/\s*postal)?\s+address)(?=$|[\s:–—.,])/i, ""));
      if (val) result.legal_address = val;
    } else if (!result.actual_address && /(?:факт\.?\s*адрес|фактический\s+адрес|почтовый\s+адрес|адрес\s+для\s+корреспонденции|actual\s+address|postal\s+address)/i.test(low)) {
      const val = cleanLineVal(line.replace(/^.*?(?:факт\.?\s*адрес|фактический\s+адрес|почтовый\s+адрес|адрес\s+для\s+корреспонденции|actual\s+address|postal\s+address)(?=$|[\s:–—.,])/i, ""));
      if (val) result.actual_address = val;
    }

    if (!result.bank_name && /^(?:банк|в\s+банке|наименование\s+банка|bank|at\s+the\s+bank)(?=$|[\s:–—.,])/i.test(low)) {
      const val = cleanLineVal(line.replace(/^(?:банк|в\s+банке|наименование\s+банка|bank|at\s+the\s+bank)(?=$|[\s:–—.,])/i, ""));
      if (val && !/^\d{9,}$/.test(val)) result.bank_name = val;
    }

    if (!result.bank_name && /^(?:р\/с|р\.с\.|расч[её]тный\s+сч[её]т)/i.test(low)) {
      const inBankMatch = line.match(/\d{20}\s+в\s+(.+)$/i);
      if (inBankMatch?.[1]) result.bank_name = cleanLineVal(inBankMatch[1]);
    }

    if (!result.signer_fio && /^(генеральный\s+директор|директор|руководитель|general\s+director)(?=$|[\s:–—.,])/i.test(low)) {
      const m = line.match(/^(генеральный\s+директор|директор|руководитель|general\s+director)\s*[:–—-]?\s*(.+)$/i);
      if (m) {
        result.signer_position = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
        result.signer_fio = cleanLineVal(m[2]);
      }
    }

    if (!result.website && /(?:сайт|веб-?сайт|web|site|url)(?=$|[\s:–—.,])/i.test(low)) {
      const m = line.match(/(?:https?:\/\/|www\.)[^\s,;<>]+|[a-z0-9][a-z0-9-]{1,61}\.(?:ru|рф|com|kz|by|org|net|io|ai|online|tech)(?=$|[\s/;?,<>])[^\s,;<>]*/i);
      if (m && !line.includes(`@${m[0]}`)) {
        result.website = /^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`;
      }
    }
  }

  const innMatch =
    text.match(/(?:ИНН|БИН|УНП|TIN)\s*[:№]?\s*(\d{9,12})/i) ||
    text.match(/\b(\d{10}|\d{12})\b/);
  if (innMatch) result.inn = innMatch[1];

  const kppMatch = text.match(/(?:КПП|KPP)\s*[:№]?\s*(\d{9})/i);
  if (kppMatch) result.kpp = kppMatch[1];

  const ogrnMatch =
    text.match(/(?:ОГРН(?:ИП)?|OGRN)\s*[:№]?\s*(\d{13,15})/i) ||
    text.match(/\b(\d{13}|\d{15})\b/);
  if (ogrnMatch) result.ogrn = ogrnMatch[1];

  const okpoMatch = text.match(/ОКПО\s*[:№]?\s*(\d{8,10})/i);
  if (okpoMatch) result.okpo = okpoMatch[1];

  const okatoMatch = text.match(/ОКАТО\s*[:№]?\s*(\d{8,11})/i);
  if (okatoMatch) result.okato = okatoMatch[1];

  const okvedMatch = text.match(/ОКВЭД(?:\s*\([^)]*\))?\s*[:№]?\s*([0-9.]{2,12})/i);
  if (okvedMatch) result.okved = okvedMatch[1];

  const bikMatch =
    text.match(/(?:БИК|BIK|BIC)\s*[:№]?\s*(\d{9})/i) ||
    text.match(/\b(04\d{7})\b/);
  if (bikMatch) result.bik = bikMatch[1];

  const corrMatch =
    text.match(/(?:к\/с|к\.с\.|корр\.?\s*сч[её]т|корреспондентский\s+сч[её]т)\s*[:№]?\s*(\d{20})/i) ||
    text.match(/\b(30101\d{15})\b/);
  if (corrMatch) result.corr_account = corrMatch[1];

  const rsLabeled = text.match(/(?:р\/с|р\.с\.|расч\.?\s*сч[её]т|расч[её]тный\s+сч[её]т|иик|сч[её]т\s*№?)\s*[:№]?\s*(\d{20})/i);
  if (rsLabeled) {
    result.checking_account = rsLabeled[1];
  } else {
    const all20 = Array.from(text.matchAll(/\b(\d{20})\b/g)).map((m) => m[1]);
    const rsCandidate = all20.find((acc) => acc !== result.corr_account && !acc.startsWith("30101"));
    if (rsCandidate) result.checking_account = rsCandidate;
  }

  const ibanMatch = text.match(/\b([A-Z]{2}\d{2}[A-Z0-9]{12,30})\b/);
  if (ibanMatch) {
    result.bank_iban = ibanMatch[1];
    if (!result.checking_account) result.checking_account = ibanMatch[1];
  }

  const swiftMatch = text.match(/(?:SWIFT|СВИФТ)\s*[:/]?\s*([A-Z0-9]{8,11})\b/i);
  if (swiftMatch) result.bank_swift = swiftMatch[1].toUpperCase();

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) result.email = emailMatch[0];

  const phoneLabeled = text.match(/(?:телефон|тел\.?|phone|моб\.?)\s*[:№]?\s*(\+?\d[\d\s()-]{8,19}\d)/i);
  const phoneUnlabeled = text.match(/(?:^|[\s:;,(])((?:\+\d{1,3}|8)[\s(-]+\d{3}[\s)-]+\d{3}[\s-]?\d{2}[\s-]?\d{2})(?=$|[\s;,.])/m);
  if (phoneLabeled) result.phone = phoneLabeled[1].trim();
  else if (phoneUnlabeled) result.phone = phoneUnlabeled[1].trim();

  if (!result.website) {
    const urlMatch = text.match(/https?:\/\/[^\s,;<>"]+/i);
    if (urlMatch) result.website = urlMatch[0];
  }

  const opfMatch = text.match(/(?:^|[\s:;,.(])((?:ООО|ПАО|ОАО|ЗАО|АО|ФГУП|ТОО|ИП)\s+[«"][^»"\n]{2,120}[»"])/);
  if (opfMatch && !result.short_name) result.short_name = opfMatch[1];

  if (!result.short_name && result.full_name) {
    result.short_name = result.full_name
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

  return result;
}
