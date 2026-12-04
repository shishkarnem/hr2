import type { CandidateCustomFieldDef, CandidateStandardFieldDef } from "../candidateFields";

export const CUSTOM_FIELD_PRESET_SUGGESTIONS: CandidateCustomFieldDef[] = [
  {
    id: "preset_linkedin",
    key: "linkedin",
    label: "Профиль LinkedIn",
    type: "text",
    placeholder: "https://linkedin.com/in/...",
  },
  {
    id: "preset_youtube",
    key: "youtube",
    label: "YouTube / Видеовизитка",
    type: "text",
    placeholder: "Ссылка на YouTube или видеопрезентацию",
  },
  {
    id: "preset_portfolio",
    key: "portfolio",
    label: "Портфолио / Кейсы",
    type: "text",
    placeholder: "Ссылка на портфолио, Behance, Google Drive или сайт",
  },
  {
    id: "preset_former_employers",
    key: "former_employers_contacts",
    label: "Контакты бывших работодателей (рекомендации)",
    type: "text",
    placeholder: "ФИО, должность, телефон или Telegram рекомендателя",
  },
  {
    id: "preset_relatives_contacts",
    key: "relatives_contacts",
    label: "Контакты близких (экстренный контакт)",
    type: "text",
    placeholder: "ФИО, кем приходится, телефон",
  },
  {
    id: "preset_other_links",
    key: "other_links",
    label: "Прочие ссылки",
    type: "text",
    placeholder: "Ссылки на публикации, блоги, проекты",
  },
];

export function buildDefaultVacancyCustomFields(roleName: string = ""): CandidateCustomFieldDef[] {
  const roleLower = String(roleName || "").toLowerCase();
  if (roleLower.includes("продаж") || roleLower.includes("менеджер") || roleLower.includes("роп") || roleLower.includes("аккаунт")) {
    return [
      {
        id: "cf_crm_systems",
        key: "crm_systems",
        label: "Опыт работы в CRM-системах",
        type: "multiselect",
        options: ["amoCRM", "Битрикс24", "RetailCRM", "1С:CRM", "HubSpot", "Мегаплан"],
        placeholder: "Выберите CRM",
      },
      {
        id: "cf_sales_segment",
        key: "sales_segment",
        label: "Сегмент продаж и средний чек",
        type: "multiselect",
        options: ["B2B", "B2C", "B2G", "Enterprise", "SMB (малый и средний бизнес)"],
        placeholder: "Сегмент продаж",
      },
      {
        id: "cf_cold_calls_exp",
        key: "cold_calls_exp",
        label: "Опыт холодных звонков и лидогенерации",
        type: "multiselect",
        options: ["Холодные звонки", "Тёплая база", "Входящие заявки", "Личные встречи", "Тендеры"],
        placeholder: "Форматы работы с базой",
      },
      {
        id: "cf_best_achievement",
        key: "best_achievement",
        label: "Ключевое достижение в цифрах (выполнение плана / выручка)",
        type: "text",
        placeholder: "Например: выполнение плана 135% 6 месяцев подряд",
      },
      {
        id: "cf_former_employers_contacts",
        key: "former_employers_contacts",
        label: "Контакты бывших работодателей (рекомендации)",
        type: "text",
        placeholder: "ФИО, должность и контакт для рекомендаций",
      },
    ];
  }
  if (roleLower.includes("разработ") || roleLower.includes("it") || roleLower.includes("програм") || roleLower.includes("тестир") || roleLower.includes("аналитик")) {
    return [
      {
        id: "cf_tech_stack",
        key: "tech_stack",
        label: "Основной стек технологий и фреймворков",
        type: "multiselect",
        options: ["TypeScript", "JavaScript", "React", "Node.js", "Python", "SQL / PostgreSQL", "Docker", "Git"],
        placeholder: "Выберите технологии",
      },
      {
        id: "cf_portfolio",
        key: "portfolio",
        label: "Портфолио / Ссылки на проекты и репозитории",
        type: "text",
        placeholder: "Ссылки на GitHub, Pet-проекты или продакшн-кейсы",
      },
      {
        id: "cf_linkedin",
        key: "linkedin",
        label: "Профиль LinkedIn / Habr Career",
        type: "text",
        placeholder: "https://linkedin.com/in/...",
      },
      {
        id: "cf_team_methodology",
        key: "team_methodology",
        label: "Методологии командной работы и трекеры",
        type: "multiselect",
        options: ["Scrum", "Kanban", "Jira", "YouTrack", "GitLab CI/CD", "Code Review"],
        placeholder: "Методологии и инструменты",
      },
      {
        id: "cf_architecture_exp",
        key: "architecture_exp",
        label: "Самый сложный технический проект в опыте",
        type: "text",
        placeholder: "Краткое описание архитектуры и вашей роли",
      },
    ];
  }
  return [
    {
      id: "cf_portfolio",
      key: "portfolio",
      label: "Портфолио / Примеры работ и кейсы",
      type: "text",
      placeholder: "Ссылка на портфолио или описание ключевых проектов",
    },
    {
      id: "cf_prof_tools",
      key: "prof_tools",
      label: "Профессиональные программы и сервисы",
      type: "multiselect",
      options: ["Excel / Google Таблицы", "1С", "Битрикс24", "amoCRM", "Figma", "Notion", "Telegram"],
      placeholder: "Рабочие инструменты",
    },
    {
      id: "cf_key_achievements",
      key: "key_achievements",
      label: "Главные профессиональные достижения",
      type: "text",
      placeholder: "Опишите измеримые результаты на прошлых местах работы",
    },
    {
      id: "cf_former_employers_contacts",
      key: "former_employers_contacts",
      label: "Контакты бывших работодателей (рекомендации)",
      type: "text",
      placeholder: "ФИО, компания, должность и телефон рекомендателя",
    },
    {
      id: "cf_other_links",
      key: "other_links",
      label: "Дополнительные ссылки (LinkedIn, YouTube, блог)",
      type: "text",
      placeholder: "https://...",
    },
  ];
}

export function buildResumeExtractionPromptSegmentWithStd(
  standardFields: CandidateStandardFieldDef[],
  customDefs: CandidateCustomFieldDef[] = []
): string {
  const stdLines = standardFields
    .map(
      (f) =>
        `- "${f.key}" (${f.label}): тип "${f.type}"${
          f.type === "multiselect"
            ? " (массив строк string[])"
            : f.type === "select"
            ? ` (строго ОДНА строка string из вариантов: ${(f.options || []).join(", ")})`
            : " (строка string)"
        }`
    )
    .join("\n");

  const customLines =
    customDefs.length > 0
      ? customDefs
          .map((c) => {
            const hintText = String(c.hint || c.description || "").trim();
            const typeDesc =
              c.type === "multiselect"
                ? ` (массив строк string[]; можно несколько вариантов из: ${(c.options || []).join(", ")})`
                : c.type === "select"
                ? ` (строго ОДНА строка string — только ОДИН вариант из списка: ${(c.options || []).join(", ")})`
                : " (строка string)";
            const hintSuffix = hintText ? ` — подсказка для нейросети: ${hintText}` : "";
            return `- "${c.key}" (${c.label}): тип "${c.type}"${typeDesc}${hintSuffix}`;
          })
          .join("\n")
      : "- (нет дополнительных полей)";

  return `Дополнительная обязательная задача — извлечение структурированных полей кандидата из текста резюме:
Извлеки все найденные в резюме значения для 26 стандартных полей в объект "standard_fields" и для дополнительных полей вакансии в объект "custom_fields".
Для полей типа "select" (один из списка) верни строго одну строку — наиболее подходящий вариант из указанных; для типа "multiselect" — массив строк string[]; для типа "text" — строку string.
Если точных данных для какого-то поля в резюме нет, верни пустую строку "" (для типов "text" и "select") или пустой массив [] (для типа "multiselect"). Не выдумывай несуществующие контакты.

Список 26 стандартных полей ("standard_fields"):
${stdLines}

Список дополнительных полей вакансии ("custom_fields"):
${customLines}`;
}

export function buildVacancyCustomFieldsGenerationPromptSegmentWithStd(
  standardFields: CandidateStandardFieldDef[]
): string {
  const stdLabels = standardFields.map((f) => `${f.label} (${f.key})`).join(", ");
  return `Дополнительно сгенерируй поле "candidate_fields_config": объект вида {"customFields": [{"key": string, "label": string, "type": "text" | "select" | "multiselect", "options": string[], "placeholder": string, "hint": string}]}, содержащий ровно 5 дополнительных кастомных полей анкеты кандидата, специфичных именно для этой должности и компании (например: владение профильным ПО, уровень компетенции, ссылки на портфолио/GitHub/LinkedIn, контакты рекомендателей, отраслевая специализация, профильные сертификаты и т.д.).
Важно: дополнительные поля НЕ должны дублировать 26 стандартных полей (${stdLabels}). Для полей с типом "select" (один из списка) и "multiselect" (мультисписок) обязательно укажи массив "options" из 4-7 релевантных вариантов выбора.`;
}

export function buildGenerateMoreCustomFieldsPromptSegmentWithStd(
  standardFields: CandidateStandardFieldDef[],
  roleName: string,
  companyName: string,
  vacancyContext: string,
  existingCustomFields: CandidateCustomFieldDef[] = [],
  count: number = 5
): string {
  const stdLabels = standardFields.map((f) => `${f.label} (${f.key})`).join(", ");
  const existingLabels =
    existingCustomFields.length > 0
      ? existingCustomFields.map((f) => `${f.label} (${f.key})`).join(", ")
      : "нет";

  return `Ты — эксперт по HR-автоматизации и подбору персонала.
Твоя задача — сгенерировать ровно ${count} НОВЫХ дополнительных полей анкеты кандидата для вакансии «${roleName || "Специалист"}»${companyName ? ` в компании «${companyName}»` : ""}.

Контекст вакансии:
${String(vacancyContext || "").slice(0, 3500)}

26 стандартных полей (их запрещено повторять или перефразировать):
${stdLabels}

Уже существующие дополнительные поля в этой вакансии (их тоже запрещено повторять):
${existingLabels}

Требования:
1. Каждое новое поле должно быть максимально полезным для оценки резюме и квалификации кандидата на должность «${roleName || "Специалист"}» (например: профильные инструменты, специфический опыт, портфолио, ссылки на проекты, рекомендации бывших руководителей, отраслевые стандарты и т.д.).
2. Поддерживаются 3 типа полей:
   - "text" — текстовое поле (строка)
   - "select" — один из списка (строго 1 вариант; обязательно укажи массив "options" из 3–7 взаимоисключающих вариантов)
   - "multiselect" — поле с мультивыбором тегов (обязательно укажи массив "options" из 4–8 подходящих вариантов).
3. Не используй капслок в названиях полей и вариантах ответа.
4. Верни строго JSON без markdown-обертки:
{"customFields": [{"key": "snake_case_key", "label": "Название поля", "type": "text" | "select" | "multiselect", "options": ["Вариант 1", "Вариант 2"], "placeholder": "Подсказка для заполнения", "hint": "Подсказка для нейросети, что именно искать в резюме"}]}`;
}
