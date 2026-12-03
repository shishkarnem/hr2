export interface DaDataPartySuggestion {
  title: string;
  country_code: string;
  country_name: string;
  legal_form: string;
  full_name: string;
  short_name: string;
  inn: string;
  kpp: string;
  ogrn: string;
  legal_address: string;
  actual_address: string;
  signer_fio: string;
  signer_position: string;
  authority_type: string;
  acting_basis: string;
  phone: string;
  email: string;
  website: string;
  status: string;
}

export interface DaDataBankSuggestion {
  bank_name: string;
  bik: string;
  swift: string;
  corr_account: string;
  address: string;
}

export interface DaDataAddressSuggestion {
  value: string;
  unrestricted_value: string;
  postal_code: string;
}

const DADATA_BASE = "https://suggestions.dadata.ru/suggestions/api/4_1/rs";

function getDaDataHeaders(): Record<string, string> {
  const apiKey = String(process.env.DADATA_API_KEY || "").trim();
  const secretKey = String(process.env.DADATA_SECRET_KEY || "").trim();
  if (!apiKey) {
    throw new Error("Ключ DaData (DADATA_API_KEY) не настроен на сервере");
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Token ${apiKey}`,
  };
  if (secretKey) {
    headers["X-Secret"] = secretKey;
  }
  return headers;
}

async function postDaData(path: string, payload: Record<string, unknown>): Promise<any> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`${DADATA_BASE}/${path}`, {
      method: "POST",
      headers: getDaDataHeaders(),
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Ошибка сервиса DaData (${res.status}): ${text.slice(0, 160)}`);
    }
    return await res.json();
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error("Превышено время ожидания ответа от DaData");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeLegalFormFromRuParty(data: any): string {
  const opfShort = String(data?.opf?.short || "").trim();
  const type = String(data?.type || "").toUpperCase();
  if (type === "INDIVIDUAL") return "ИП";
  if (opfShort) return opfShort;
  return "ООО";
}

function normalizeManagementPost(raw: string): string {
  const s = String(raw || "").trim();
  if (!s) return "Генеральный директор";
  // Convert ALL CAPS DaData strings like "ГЕНЕРАЛЬНЫЙ ДИРЕКТОР" to readable case
  const lettersOnly = s.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, "");
  const isAllCaps = lettersOnly.length >= 3 && lettersOnly === lettersOnly.toUpperCase();
  if (!isAllCaps) return s;

  const acronyms = new Set(["ВРИО", "ИО", "И.О.", "ФГУП", "МУП", "ГБУ", "АНО", "НКО", "ПАО", "ОАО", "ЗАО", "АО", "ООО", "ИП", "ТОО", "КХ"]);
  const words = s.split(/\s+/);
  return words
    .map((w, idx) => {
      const upper = w.toUpperCase();
      if (acronyms.has(upper)) return upper;
      const lower = w.toLowerCase();
      if (idx === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
      return lower;
    })
    .join(" ");
}

function normalizeWebsiteUrl(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(s)) return `https://${s}`;
  return "";
}

function mapRuPartySuggestion(item: any): DaDataPartySuggestion {
  const data = item?.data || {};
  const isIp = String(data.type || "").toUpperCase() === "INDIVIDUAL";
  const legalForm = normalizeLegalFormFromRuParty(data);
  const fullName =
    String(data?.name?.full_with_opf || data?.name?.full || item?.unrestricted_value || item?.value || "").trim();
  const shortName =
    String(data?.name?.short_with_opf || item?.value || fullName).trim();

  const fioObj = data?.fio;
  const ipFio = fioObj
    ? [fioObj.surname, fioObj.name, fioObj.patronymic].filter(Boolean).join(" ").trim()
    : "";
  const mgmtName = String(data?.management?.name || ipFio || "").trim();
  const mgmtPost = isIp
    ? "Индивидуальный предприниматель"
    : normalizeManagementPost(String(data?.management?.post || "Генеральный директор"));

  const authorityType = isIp ? "egrip" : "charter";
  const actingBasis = isIp ? "Лист записи ЕГРИП" : "Устав";

  const firstPhone = Array.isArray(data?.phones) && data.phones[0]
    ? String(data.phones[0]?.value || data.phones[0] || "").trim()
    : "";
  const firstEmail = Array.isArray(data?.emails) && data.emails[0]
    ? String(data.emails[0]?.value || data.emails[0] || "").trim()
    : "";
  const firstSite = Array.isArray(data?.sites) && data.sites[0]
    ? normalizeWebsiteUrl(data.sites[0]?.value || data.sites[0])
    : "";
  const addr = String(data?.address?.unrestricted_value || data?.address?.value || "").trim();

  return {
    title: shortName || fullName,
    country_code: "RU",
    country_name: "Россия",
    legal_form: legalForm,
    full_name: fullName || shortName,
    short_name: shortName || fullName,
    inn: String(data?.inn || "").trim(),
    kpp: isIp ? "" : String(data?.kpp || "").trim(),
    ogrn: String(data?.ogrn || "").trim(),
    legal_address: addr,
    actual_address: addr,
    signer_fio: mgmtName,
    signer_position: mgmtPost,
    authority_type: authorityType,
    acting_basis: actingBasis,
    phone: firstPhone,
    email: firstEmail,
    website: firstSite,
    status: String(data?.state?.status || "").trim(),
  };
}

function mapKzPartySuggestion(item: any): DaDataPartySuggestion {
  const data = item?.data || {};
  const nameRu = String(data?.name_ru || item?.value || "").trim();
  const opfGuess = /^ТОО\b/i.test(nameRu)
    ? "ТОО"
    : /^АО\b/i.test(nameRu)
    ? "АО"
    : /^ИП\b/i.test(nameRu)
    ? "ИП"
    : "ТОО";
  const bin = String(data?.bin || "").trim();
  const addr = String(data?.address_ru || data?.address_kz || "").trim();
  const fio = String(data?.fio || "").trim();
  const isIp = opfGuess === "ИП";

  return {
    title: nameRu || `БИН ${bin}`,
    country_code: "KZ",
    country_name: "Казахстан",
    legal_form: opfGuess,
    full_name: nameRu,
    short_name: nameRu,
    inn: bin,
    kpp: "",
    ogrn: bin,
    legal_address: addr,
    actual_address: addr,
    signer_fio: fio,
    signer_position: isIp ? "Индивидуальный предприниматель" : "Директор",
    authority_type: isIp ? "egrip" : "charter",
    acting_basis: isIp ? "Уведомление о регистрации ИП" : "Устав",
    phone: "",
    email: "",
    website: "",
    status: String(data?.status || "").trim(),
  };
}

function mapByPartySuggestion(item: any): DaDataPartySuggestion {
  const data = item?.data || {};
  const fullName = String(data?.full_name_ru || item?.value || "").trim();
  const shortName = String(data?.short_name_ru || fullName).trim();
  const unp = String(data?.unp || "").trim();
  const addr = String(data?.address || "").trim();
  const isIp = /^ИП\b/i.test(shortName);

  return {
    title: shortName || `УНП ${unp}`,
    country_code: "BY",
    country_name: "Беларусь",
    legal_form: isIp ? "ИП" : "ООО",
    full_name: fullName,
    short_name: shortName,
    inn: unp,
    kpp: "",
    ogrn: unp,
    legal_address: addr,
    actual_address: addr,
    signer_fio: "",
    signer_position: isIp ? "Индивидуальный предприниматель" : "Директор",
    authority_type: isIp ? "egrip" : "charter",
    acting_basis: isIp ? "Свидетельство о государственной регистрации" : "Устав",
    phone: "",
    email: "",
    website: "",
    status: String(data?.status || "").trim(),
  };
}

export async function lookupOrSuggestParty(params: {
  query: string;
  countryCode?: string;
}): Promise<DaDataPartySuggestion[]> {
  const query = String(params.query || "").trim().slice(0, 200);
  if (query.length < 2) return [];
  const cc = String(params.countryCode || "RU").toUpperCase();

  if (cc === "KZ") {
    const isExactBin = /^\d{12}$/.test(query);
    const json = await postDaData(isExactBin ? "findById/party_kz" : "suggest/party_kz", {
      query,
      count: 8,
    });
    return Array.isArray(json?.suggestions) ? json.suggestions.map(mapKzPartySuggestion) : [];
  }

  if (cc === "BY") {
    const isExactUnp = /^\d{9}$/.test(query);
    const json = await postDaData(isExactUnp ? "findById/party_by" : "suggest/party_by", {
      query,
      count: 8,
    });
    return Array.isArray(json?.suggestions) ? json.suggestions.map(mapByPartySuggestion) : [];
  }

  const isExactRuId = /^\d{10}$|^\d{12}$|^\d{13}$|^\d{15}$/.test(query);
  const json = await postDaData(isExactRuId ? "findById/party" : "suggest/party", {
    query,
    count: 8,
  });
  return Array.isArray(json?.suggestions) ? json.suggestions.map(mapRuPartySuggestion) : [];
}

export async function lookupOrSuggestBank(params: {
  query: string;
}): Promise<DaDataBankSuggestion[]> {
  const query = String(params.query || "").trim().slice(0, 140);
  if (query.length < 2) return [];

  const isExactBicOrSwift = /^\d{9}$/.test(query) || /^[A-Z0-9]{8,11}$/.test(query.toUpperCase());
  const json = await postDaData(isExactBicOrSwift ? "findById/bank" : "suggest/bank", {
    query,
    count: 8,
  });

  const list = Array.isArray(json?.suggestions) ? json.suggestions : [];
  return list.map((item: any) => {
    const d = item?.data || {};
    return {
      bank_name: String(d?.name?.payment || d?.name?.short || item?.value || "").trim(),
      bik: String(d?.bic || "").trim(),
      swift: String(d?.swift || "").trim(),
      corr_account: String(d?.correspondent_account || "").trim(),
      address: String(d?.address?.unrestricted_value || d?.address?.value || "").trim(),
    };
  });
}

export async function suggestAddress(params: {
  query: string;
}): Promise<DaDataAddressSuggestion[]> {
  const query = String(params.query || "").trim().slice(0, 200);
  if (query.length < 3) return [];

  const json = await postDaData("suggest/address", { query, count: 6 });
  const list = Array.isArray(json?.suggestions) ? json.suggestions : [];
  return list.map((item: any) => ({
    value: String(item?.value || "").trim(),
    unrestricted_value: String(item?.unrestricted_value || item?.value || "").trim(),
    postal_code: String(item?.data?.postal_code || "").trim(),
  }));
}
