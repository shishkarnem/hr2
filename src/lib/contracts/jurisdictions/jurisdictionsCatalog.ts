export interface JurisdictionFieldConfig {
  taxIdLabel: string;
  taxIdPlaceholder: string;
  kppLabel: string;
  kppPlaceholder: string;
  showKpp: boolean;
  regIdLabel: string;
  regIdPlaceholder: string;
  bankCodeLabel: string;
  bankCodePlaceholder: string;
  accountLabel: string;
  accountPlaceholder: string;
  corrLabel: string;
  corrPlaceholder: string;
  defaultCurrency: string;
  showInternationalBankByDefault: boolean;
}

export interface JurisdictionSpec {
  code: string;
  name: string;
  region: "РФ" | "СНГ и ЕАЭС" | "Весь мир";
  supportsDaDataParty: boolean;
  supportsDaDataBank: boolean;
  legalForms: Array<{ value: string; label: string; hideKpp?: boolean; defaultPosition?: string; defaultAuthority?: AuthorityTypeKey }>;
  fields: JurisdictionFieldConfig;
}

export type AuthorityTypeKey =
  | "charter"
  | "egrip"
  | "self_employed"
  | "poa"
  | "order"
  | "constitutional"
  | "custom";

export const AUTHORITY_TYPE_OPTIONS: Array<{
  value: AuthorityTypeKey;
  label: string;
  basisTemplate: string;
}> = [
  { value: "charter", label: "Устав (руководитель организации)", basisTemplate: "Устав" },
  { value: "poa", label: "Доверенность (представитель с № и датой)", basisTemplate: "Доверенность" },
  { value: "egrip", label: "Лист записи ЕГРИП / Свидетельство ИП", basisTemplate: "Лист записи ЕГРИП" },
  { value: "self_employed", label: "Справка НПД / Лично (без доверенности)", basisTemplate: "Справка о постановке на учёт (НПД)" },
  { value: "order", label: "Положение о филиале / Приказ", basisTemplate: "Положение о филиале" },
  { value: "constitutional", label: "Constitutional documents (Международная)", basisTemplate: "Constitutional documents" },
  { value: "custom", label: "Иное основание (ввести вручную)", basisTemplate: "" },
];

export const CURRENCY_OPTIONS = [
  { value: "RUB", label: "RUB (Российский рубль)" },
  { value: "KZT", label: "KZT (Казахстанский тенге)" },
  { value: "USD", label: "USD (Доллар США)" },
  { value: "EUR", label: "EUR (Евро)" },
  { value: "BYN", label: "BYN (Белорусский рубль)" },
  { value: "UZS", label: "UZS (Узбекский сум)" },
  { value: "AMD", label: "AMD (Армянский драм)" },
  { value: "KGS", label: "KGS (Киргизский сом)" },
  { value: "GEL", label: "GEL (Грузинский лари)" },
  { value: "AED", label: "AED (Дирхам ОАЭ)" },
  { value: "GBP", label: "GBP (Фунт стерлингов)" },
  { value: "TRY", label: "TRY (Турецкая лира)" },
  { value: "HKD", label: "HKD (Гонконгский доллар)" },
  { value: "CNY", label: "CNY (Китайский юань)" },
];

export const JURISDICTIONS_CATALOG: JurisdictionSpec[] = [
  {
    code: "RU",
    name: "Россия",
    region: "РФ",
    supportsDaDataParty: true,
    supportsDaDataBank: true,
    legalForms: [
      { value: "ООО", label: "ООО (Общество с ограниченной ответственностью)", defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (Индивидуальный предприниматель)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "Самозанятый", label: "Самозанятый (плательщик НПД)", hideKpp: true, defaultPosition: "Плательщик НПД", defaultAuthority: "self_employed" },
      { value: "АО", label: "АО (Акционерное общество)", defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "ПАО", label: "ПАО (Публичное акционерное общество)", defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "НАО", label: "НАО (Непубличное акционерное общество)", defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "ФГУП", label: "ФГУП (Федеральное государственное унитарное предприятие)", defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "МУП", label: "МУП (Муниципальное унитарное предприятие)", defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "НКО", label: "НКО (Некоммерческая организация)", defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "АНО", label: "АНО (Автономная некоммерческая организация)", defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "Товарищество", label: "Товарищество / Кооператив", defaultPosition: "Председатель", defaultAuthority: "charter" },
      { value: "Филиал", label: "Филиал / Представительство (по доверенности)", defaultPosition: "Руководитель филиала", defaultAuthority: "poa" },
      { value: "Физлицо", label: "Физическое лицо (ГПХ)", hideKpp: true, defaultPosition: "Физическое лицо", defaultAuthority: "custom" },
      { value: "Другое", label: "Другая форма (РФ)", defaultPosition: "Руководитель", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "ИНН",
      taxIdPlaceholder: "10 или 12 цифр",
      kppLabel: "КПП",
      kppPlaceholder: "9 цифр (только для юрлиц)",
      showKpp: true,
      regIdLabel: "ОГРН / ОГРНИП",
      regIdPlaceholder: "13 или 15 цифр",
      bankCodeLabel: "БИК банка",
      bankCodePlaceholder: "9 цифр",
      accountLabel: "Расчётный счёт (Р/с)",
      accountPlaceholder: "20 цифр",
      corrLabel: "Корр. счёт (К/с)",
      corrPlaceholder: "20 цифр",
      defaultCurrency: "RUB",
      showInternationalBankByDefault: false,
    },
  },
  {
    code: "KZ",
    name: "Казахстан",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: true,
    supportsDaDataBank: true,
    legalForms: [
      { value: "ТОО", label: "ТОО (Товарищество с ограниченной ответственностью)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (Индивидуальный предприниматель)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "АО", label: "АО (Акционерное общество)", hideKpp: true, defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "Самозанятый", label: "Самозанятый / ЕСП / ГПХ", hideKpp: true, defaultPosition: "Исполнитель", defaultAuthority: "self_employed" },
      { value: "НКО", label: "НКО / Общественное объединение", hideKpp: true, defaultPosition: "Руководитель", defaultAuthority: "charter" },
      { value: "КХ", label: "КХ / ФХ (Крестьянское / Фермерское хозяйство)", hideKpp: true, defaultPosition: "Глава КХ", defaultAuthority: "egrip" },
      { value: "Филиал", label: "Филиал / Представительство в РК", hideKpp: true, defaultPosition: "Директор филиала", defaultAuthority: "poa" },
      { value: "Другое", label: "Другая форма (Казахстан)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "БИН / ИИН",
      taxIdPlaceholder: "12 цифр",
      kppLabel: "КБе",
      kppPlaceholder: "Например: 17 или 19",
      showKpp: false,
      regIdLabel: "Рег. номер / Справка РК",
      regIdPlaceholder: "БИН или № справки о регистрации",
      bankCodeLabel: "БИК (SWIFT) банка",
      bankCodePlaceholder: "Например: KCJBKZKX",
      accountLabel: "ИИК (IBAN)",
      accountPlaceholder: "KZ...",
      corrLabel: "Корр. счёт (для РФ/валютных платежей)",
      corrPlaceholder: "30101...",
      defaultCurrency: "KZT",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "BY",
    name: "Беларусь",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: true,
    supportsDaDataBank: true,
    legalForms: [
      { value: "ООО", label: "ООО", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ОДО", label: "ОДО", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ЗАО", label: "ЗАО", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ОАО", label: "ОАО", hideKpp: true, defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "ЧУП", label: "ЧУП (Частное унитарное предприятие)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (Индивидуальный предприниматель)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "Самозанятый", label: "Самозанятый / Плательщик НПД РБ", hideKpp: true, defaultPosition: "Плательщик НПД", defaultAuthority: "self_employed" },
      { value: "Другое", label: "Другая форма (Беларусь)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "УНП",
      taxIdPlaceholder: "9 цифр",
      kppLabel: "ОКПО",
      kppPlaceholder: "Код ОКПО",
      showKpp: false,
      regIdLabel: "Рег. номер ЕГР",
      regIdPlaceholder: "Номер в ЕГР РБ",
      bankCodeLabel: "БИК (BIC)",
      bankCodePlaceholder: "Например: ALFABY2X",
      accountLabel: "IBAN (Расчётный счёт)",
      accountPlaceholder: "BY...",
      corrLabel: "Корр. счёт",
      corrPlaceholder: "Корреспондентский счёт",
      defaultCurrency: "BYN",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "UZ",
    name: "Узбекистан",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "ООО", label: "ООО (MCHJ)", hideKpp: false, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (YaTT)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "АО", label: "АО (AJ)", hideKpp: false, defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "ЧП", label: "ЧП (Xususiy korxona)", hideKpp: false, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "Самозанятый", label: "Самозанятый (O'zini o'zi band qilgan)", hideKpp: true, defaultPosition: "Самозанятый", defaultAuthority: "self_employed" },
      { value: "Другое", label: "Другая форма (Узбекистан)", defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "ИНН (STIR) / ПИНФЛ",
      taxIdPlaceholder: "9 или 14 цифр",
      kppLabel: "ОКЭД",
      kppPlaceholder: "Код вида деятельности",
      showKpp: true,
      regIdLabel: "Регистрационный номер",
      regIdPlaceholder: "Номер свидетельства",
      bankCodeLabel: "МФО / SWIFT",
      bankCodePlaceholder: "5 цифр МФО или SWIFT",
      accountLabel: "Расчётный счёт (20 цифр)",
      accountPlaceholder: "20208...",
      corrLabel: "Корр. счёт",
      corrPlaceholder: "Счёт банка",
      defaultCurrency: "UZS",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "AM",
    name: "Армения",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "ООО", label: "ООО (ՍՊԸ / LLC)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (ԱՁ / IE)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "ЗАО", label: "ЗАО (ՓԲԸ / CJSC)", hideKpp: true, defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "Самозанятый", label: "Самозанятый / Микробизнес", hideKpp: true, defaultPosition: "Исполнитель", defaultAuthority: "self_employed" },
      { value: "Другое", label: "Другая форма (Армения)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "УНН (ՀՎՀՀ / TIN)",
      taxIdPlaceholder: "8 цифр",
      kppLabel: "Код",
      kppPlaceholder: "",
      showKpp: false,
      regIdLabel: "Рег. номер Госрегистра",
      regIdPlaceholder: "Номер регистрации",
      bankCodeLabel: "SWIFT / Код банка",
      bankCodePlaceholder: "Например: ARJSAM22",
      accountLabel: "Номер счёта / IBAN",
      accountPlaceholder: "Номер счёта в банке РА",
      corrLabel: "Банк-корреспондент",
      corrPlaceholder: "SWIFT/Счёт",
      defaultCurrency: "AMD",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "KG",
    name: "Кыргызстан",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "ОсОО", label: "ОсОО (Общество с ограниченной ответственностью)", hideKpp: false, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (Индивидуальный предприниматель)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "ЗАО", label: "ЗАО / ОАО", hideKpp: false, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "Самозанятый", label: "Самозанятый / Патент", hideKpp: true, defaultPosition: "Исполнитель", defaultAuthority: "self_employed" },
      { value: "Другое", label: "Другая форма (Кыргызстан)", defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "ИНН",
      taxIdPlaceholder: "14 цифр",
      kppLabel: "ОКПО",
      kppPlaceholder: "Код ОКПО",
      showKpp: true,
      regIdLabel: "Рег. номер Минюста",
      regIdPlaceholder: "Номер свидетельства",
      bankCodeLabel: "БИК / SWIFT",
      bankCodePlaceholder: "БИК 6 цифр или SWIFT",
      accountLabel: "Расчётный счёт",
      accountPlaceholder: "16 цифр",
      corrLabel: "Корр. счёт",
      corrPlaceholder: "Корреспондентский счёт",
      defaultCurrency: "KGS",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "GE",
    name: "Грузия",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "LLC", label: "LLC (შპს / ООО)", hideKpp: true, defaultPosition: "Director", defaultAuthority: "charter" },
      { value: "IE", label: "IE (Индивидуальный предприниматель / 1% Small Business)", hideKpp: true, defaultPosition: "Individual Entrepreneur", defaultAuthority: "egrip" },
      { value: "JSC", label: "JSC (АО)", hideKpp: true, defaultPosition: "Director", defaultAuthority: "charter" },
      { value: "Другое", label: "Другая форма (Грузия)", hideKpp: true, defaultPosition: "Director", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "Tax / Identification ID",
      taxIdPlaceholder: "9 или 11 цифр",
      kppLabel: "VAT ID",
      kppPlaceholder: "",
      showKpp: false,
      regIdLabel: "Registration No.",
      regIdPlaceholder: "ID в Реестре Грузии",
      bankCodeLabel: "SWIFT / Bank Code",
      bankCodePlaceholder: "TBCBGE22 / BAGAGE22",
      accountLabel: "IBAN",
      accountPlaceholder: "GE...",
      corrLabel: "Intermediary Bank",
      corrPlaceholder: "SWIFT / Name",
      defaultCurrency: "GEL",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "AZ",
    name: "Азербайджан",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "MMC", label: "MMC (ООО)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (Fərdi sahibkar)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "ASC", label: "ASC / QSC (АО)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "Другое", label: "Другая форма (Азербайджан)", hideKpp: true, defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "VÖEN (ИНН)",
      taxIdPlaceholder: "10 цифр",
      kppLabel: "Код",
      kppPlaceholder: "",
      showKpp: false,
      regIdLabel: "Рег. номер",
      regIdPlaceholder: "Номер регистрации",
      bankCodeLabel: "Код банка / SWIFT",
      bankCodePlaceholder: "SWIFT",
      accountLabel: "IBAN",
      accountPlaceholder: "AZ...",
      corrLabel: "Корр. счёт",
      corrPlaceholder: "Корреспондентский счёт",
      defaultCurrency: "AZN",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "MD",
    name: "Молдова",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "SRL", label: "SRL (ООО)", hideKpp: true, defaultPosition: "Director", defaultAuthority: "charter" },
      { value: "ИП", label: "ÎI (ИП)", hideKpp: true, defaultPosition: "Administrator", defaultAuthority: "egrip" },
      { value: "SA", label: "SA (АО)", hideKpp: true, defaultPosition: "Director", defaultAuthority: "charter" },
      { value: "Другое", label: "Другая форма", hideKpp: true, defaultPosition: "Director", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "IDNO / Fiscal Code",
      taxIdPlaceholder: "13 цифр",
      kppLabel: "TVA (НДС)",
      kppPlaceholder: "",
      showKpp: false,
      regIdLabel: "IDNO",
      regIdPlaceholder: "13 цифр",
      bankCodeLabel: "BIC / SWIFT",
      bankCodePlaceholder: "SWIFT",
      accountLabel: "IBAN",
      accountPlaceholder: "MD...",
      corrLabel: "Корр. счёт",
      corrPlaceholder: "",
      defaultCurrency: "MDL",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "TJ",
    name: "Таджикистан",
    region: "СНГ и ЕАЭС",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "ООО", label: "ООО (ҶДММ)", hideKpp: false, defaultPosition: "Директор", defaultAuthority: "charter" },
      { value: "ИП", label: "ИП (Соҳибкори инфиродӣ)", hideKpp: true, defaultPosition: "Индивидуальный предприниматель", defaultAuthority: "egrip" },
      { value: "ОАО", label: "ОАО / ЗАО", hideKpp: false, defaultPosition: "Генеральный директор", defaultAuthority: "charter" },
      { value: "Другое", label: "Другая форма", defaultPosition: "Директор", defaultAuthority: "charter" },
    ],
    fields: {
      taxIdLabel: "ИНН (РМА)",
      taxIdPlaceholder: "9 цифр",
      kppLabel: "ЕИН",
      kppPlaceholder: "Код ЕИН",
      showKpp: true,
      regIdLabel: "Рег. номер",
      regIdPlaceholder: "Номер регистрации",
      bankCodeLabel: "БИК / SWIFT",
      bankCodePlaceholder: "БИК",
      accountLabel: "Расчётный счёт",
      accountPlaceholder: "20 цифр",
      corrLabel: "Корр. счёт",
      corrPlaceholder: "Корр. счёт",
      defaultCurrency: "TJS",
      showInternationalBankByDefault: false,
    },
  },
  {
    code: "AE",
    name: "ОАЭ (UAE)",
    region: "Весь мир",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "FZCO", label: "Freezone LLC (FZCO / FZE)", hideKpp: true, defaultPosition: "General Manager", defaultAuthority: "constitutional" },
      { value: "LLC", label: "Mainland LLC", hideKpp: true, defaultPosition: "Managing Director", defaultAuthority: "constitutional" },
      { value: "Sole Establishment", label: "Sole Establishment / Freelance Permit", hideKpp: true, defaultPosition: "Owner", defaultAuthority: "constitutional" },
      { value: "Branch", label: "Foreign Branch", hideKpp: true, defaultPosition: "Branch Manager", defaultAuthority: "poa" },
      { value: "Другое", label: "Other UAE Entity", hideKpp: true, defaultPosition: "Director", defaultAuthority: "constitutional" },
    ],
    fields: {
      taxIdLabel: "TRN (Tax Registration No.)",
      taxIdPlaceholder: "15 цифр (если плательщик VAT)",
      kppLabel: "Authority",
      kppPlaceholder: "DMCC / IFZA / DED",
      showKpp: true,
      regIdLabel: "Trade License No.",
      regIdPlaceholder: "Номер лицензии",
      bankCodeLabel: "SWIFT / BIC",
      bankCodePlaceholder: "Например: EBILAEAD",
      accountLabel: "IBAN",
      accountPlaceholder: "AE...",
      corrLabel: "Routing / Correspondent",
      corrPlaceholder: "Intermediary Bank",
      defaultCurrency: "AED",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "US",
    name: "США (USA)",
    region: "Весь мир",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "LLC", label: "LLC (Limited Liability Company)", hideKpp: true, defaultPosition: "Managing Member", defaultAuthority: "constitutional" },
      { value: "C-Corp", label: "C-Corporation (Inc.)", hideKpp: true, defaultPosition: "CEO", defaultAuthority: "constitutional" },
      { value: "S-Corp", label: "S-Corporation", hideKpp: true, defaultPosition: "President", defaultAuthority: "constitutional" },
      { value: "Sole Proprietor", label: "Sole Proprietor", hideKpp: true, defaultPosition: "Owner", defaultAuthority: "custom" },
      { value: "LLP", label: "LP / LLP", hideKpp: true, defaultPosition: "Partner", defaultAuthority: "constitutional" },
      { value: "Другое", label: "Other US Entity", hideKpp: true, defaultPosition: "Director", defaultAuthority: "constitutional" },
    ],
    fields: {
      taxIdLabel: "EIN / TIN / SSN",
      taxIdPlaceholder: "XX-XXXXXXX",
      kppLabel: "State of Reg",
      kppPlaceholder: "Delaware / Wyoming / NY",
      showKpp: true,
      regIdLabel: "State File No.",
      regIdPlaceholder: "Рег. номер в штате",
      bankCodeLabel: "Routing (ABA) / SWIFT",
      bankCodePlaceholder: "9 цифр ABA или SWIFT",
      accountLabel: "Account Number",
      accountPlaceholder: "Номер счёта",
      corrLabel: "Intermediary Bank",
      corrPlaceholder: "SWIFT / Address",
      defaultCurrency: "USD",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "EU",
    name: "ЕС и Великобритания (EU / UK)",
    region: "Весь мир",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "Ltd", label: "Ltd / Limited (UK, Cyprus, Ireland)", hideKpp: false, defaultPosition: "Director", defaultAuthority: "constitutional" },
      { value: "GmbH", label: "GmbH / UG (Germany, Austria, Switzerland)", hideKpp: false, defaultPosition: "Geschäftsführer / Director", defaultAuthority: "constitutional" },
      { value: "SAS", label: "SAS / SARL (France)", hideKpp: false, defaultPosition: "President", defaultAuthority: "constitutional" },
      { value: "SRL", label: "SRL / SL (Italy, Spain, Romania)", hideKpp: false, defaultPosition: "Administrator", defaultAuthority: "constitutional" },
      { value: "OÜ", label: "OÜ (Estonia)", hideKpp: false, defaultPosition: "Member of Management Board", defaultAuthority: "constitutional" },
      { value: "Sp. z o.o.", label: "Sp. z o.o. (Poland)", hideKpp: false, defaultPosition: "President of the Board", defaultAuthority: "constitutional" },
      { value: "BV", label: "BV (Netherlands)", hideKpp: false, defaultPosition: "Director", defaultAuthority: "constitutional" },
      { value: "Sole Trader", label: "Sole Trader / Self-Employed", hideKpp: true, defaultPosition: "Sole Trader", defaultAuthority: "custom" },
      { value: "Другое", label: "Other EU/UK Entity", hideKpp: false, defaultPosition: "Director", defaultAuthority: "constitutional" },
    ],
    fields: {
      taxIdLabel: "VAT ID / Tax No.",
      taxIdPlaceholder: "Например: DE..., CY..., GB...",
      kppLabel: "Tax / EORI Code",
      kppPlaceholder: "Если применимо",
      showKpp: true,
      regIdLabel: "Company Reg. No.",
      regIdPlaceholder: "Регистрационный номер",
      bankCodeLabel: "BIC / SWIFT",
      bankCodePlaceholder: "8 или 11 символов",
      accountLabel: "IBAN",
      accountPlaceholder: "Международный IBAN",
      corrLabel: "Sort Code / Bank Address",
      corrPlaceholder: "Доп. код банка",
      defaultCurrency: "EUR",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "TR",
    name: "Турция (Turkey)",
    region: "Весь мир",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "Ltd. Şti.", label: "Limited Şirket (Ltd. Şti.)", hideKpp: false, defaultPosition: "Müdür (Director)", defaultAuthority: "constitutional" },
      { value: "A.Ş.", label: "Anonim Şirket (A.Ş.)", hideKpp: false, defaultPosition: "General Manager", defaultAuthority: "constitutional" },
      { value: "Şahıs Şirketi", label: "Şahıs Şirketi (ИП)", hideKpp: false, defaultPosition: "Owner", defaultAuthority: "egrip" },
      { value: "Другое", label: "Other TR Entity", hideKpp: false, defaultPosition: "Director", defaultAuthority: "constitutional" },
    ],
    fields: {
      taxIdLabel: "VKN / TCKN (Tax ID)",
      taxIdPlaceholder: "10 или 11 цифр",
      kppLabel: "Vergi Dairesi (Tax Office)",
      kppPlaceholder: "Налоговая инспекция",
      showKpp: true,
      regIdLabel: "MERSİS / Ticaret Sicil No",
      regIdPlaceholder: "Регистрационный номер",
      bankCodeLabel: "SWIFT / BIC",
      bankCodePlaceholder: "Например: TGBATRIS",
      accountLabel: "IBAN",
      accountPlaceholder: "TR...",
      corrLabel: "Correspondent Bank",
      corrPlaceholder: "",
      defaultCurrency: "TRY",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "HK",
    name: "Гонконг / Азия (HK / SG / CN)",
    region: "Весь мир",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "Limited", label: "Private Company Limited (Hong Kong)", hideKpp: true, defaultPosition: "General Director", defaultAuthority: "constitutional" },
      { value: "Pte. Ltd.", label: "Pte. Ltd. (Singapore)", hideKpp: true, defaultPosition: "Director", defaultAuthority: "constitutional" },
      { value: "WFOE", label: "WFOE / Co., Ltd. (China)", hideKpp: true, defaultPosition: "Legal Representative", defaultAuthority: "constitutional" },
      { value: "Sole Proprietorship", label: "Sole Proprietorship", hideKpp: true, defaultPosition: "Proprietor", defaultAuthority: "custom" },
      { value: "Другое", label: "Other Asia Entity", hideKpp: true, defaultPosition: "Director", defaultAuthority: "constitutional" },
    ],
    fields: {
      taxIdLabel: "BR No. / Tax ID",
      taxIdPlaceholder: "Business Registration / USCI",
      kppLabel: "Branch / Code",
      kppPlaceholder: "",
      showKpp: false,
      regIdLabel: "CR No. / Reg. No.",
      regIdPlaceholder: "Certificate of Incorporation No.",
      bankCodeLabel: "SWIFT / BIC / Bank Code",
      bankCodePlaceholder: "Например: HSBCHKHHHKH",
      accountLabel: "Bank Account / IBAN",
      accountPlaceholder: "Номер счёта / мультивалютный",
      corrLabel: "Intermediary Bank",
      corrPlaceholder: "Correspondent Bank",
      defaultCurrency: "USD",
      showInternationalBankByDefault: true,
    },
  },
  {
    code: "INTL",
    name: "Другая страна / Весь мир",
    region: "Весь мир",
    supportsDaDataParty: false,
    supportsDaDataBank: false,
    legalForms: [
      { value: "Company", label: "Company / Corp. / Ltd.", hideKpp: false, defaultPosition: "Director", defaultAuthority: "constitutional" },
      { value: "LLC", label: "LLC", hideKpp: false, defaultPosition: "Managing Director", defaultAuthority: "constitutional" },
      { value: "Individual Entrepreneur", label: "Individual Entrepreneur (ИП)", hideKpp: true, defaultPosition: "Individual Entrepreneur", defaultAuthority: "egrip" },
      { value: "Self-Employed", label: "Self-Employed / Freelancer", hideKpp: true, defaultPosition: "Contractor", defaultAuthority: "custom" },
      { value: "Branch", label: "Representative Office / Branch", hideKpp: false, defaultPosition: "Head of Branch", defaultAuthority: "poa" },
      { value: "Другое", label: "Другая организационная форма", hideKpp: false, defaultPosition: "Director", defaultAuthority: "constitutional" },
    ],
    fields: {
      taxIdLabel: "Tax ID / VAT / TIN",
      taxIdPlaceholder: "Налоговый идентификатор",
      kppLabel: "Additional Tax Code",
      kppPlaceholder: "При наличии",
      showKpp: true,
      regIdLabel: "Company Registration No.",
      regIdPlaceholder: "Регистрационный номер",
      bankCodeLabel: "SWIFT / BIC",
      bankCodePlaceholder: "SWIFT код банка",
      accountLabel: "IBAN / Account Number",
      accountPlaceholder: "Международный номер счёта",
      corrLabel: "Correspondent Bank",
      corrPlaceholder: "Банк-корреспондент",
      defaultCurrency: "USD",
      showInternationalBankByDefault: true,
    },
  },
];

export function getJurisdictionSpec(countryCode?: string): JurisdictionSpec {
  const code = String(countryCode || "RU").trim().toUpperCase();
  return JURISDICTIONS_CATALOG.find((c) => c.code === code) || JURISDICTIONS_CATALOG[0];
}

export function composeActingBasis(params: {
  authorityType?: string;
  poaNumber?: string;
  poaDate?: string;
  customBasis?: string;
}): string {
  const auth = String(params.authorityType || "charter").trim();
  const poaNum = String(params.poaNumber || "").trim();
  const poaDate = String(params.poaDate || "").trim();
  const custom = String(params.customBasis || "").trim();

  if (auth === "charter") return "Устав";
  if (auth === "egrip") return "Лист записи ЕГРИП";
  if (auth === "self_employed") return "Справка о постановке на учёт (НПД)";
  if (auth === "order") return custom || "Положение о филиале";
  if (auth === "constitutional") return "Constitutional documents";
  if (auth === "poa") {
    const parts = ["Доверенность"];
    if (poaNum) parts.push(`№ ${poaNum.replace(/^№\s*/i, "")}`);
    if (poaDate) parts.push(`от ${poaDate}`);
    return parts.join(" ");
  }
  return custom || "Устав";
}
