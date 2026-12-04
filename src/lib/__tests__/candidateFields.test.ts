import { describe, it, expect } from "vitest";
import {
  parseVacancyCandidateFieldsConfig,
  normalizeSelectValue,
  mergeExtractedCandidateFields,
  buildResumeExtractionPromptSegment,
  buildGenerateMoreCustomFieldsPromptSegment,
  type CandidateCustomFieldDef,
} from "@/lib/candidateFields";
import {
  parseVacancyCustomFieldsConfig,
  normalizeSelectOption,
} from "@/constants/candidateFields";

describe("candidateFields: hints, select type, normalization, and prompts", () => {
  it("preserves both hint and description across UI and server config parsers", () => {
    const savedFromModal = {
      customFields: [
        {
          id: "cf_route",
          key: "marshrut_opyt",
          label: "Маршрут, опыт",
          type: "multiselect",
          options: ["Запуск с нуля", "Аудит"],
          description: "Определи по резюме фактический опыт кандидата",
        },
        {
          id: "cf_grade",
          key: "grade_level",
          label: "Уровень позиции",
          type: "select",
          options: ["Junior", "Middle", "Senior"],
          hint: "Выбери строго один текущий грейд",
        },
      ],
    };

    const serverParsed = parseVacancyCandidateFieldsConfig(JSON.stringify(savedFromModal));
    expect(serverParsed.customFields).toHaveLength(2);
    expect(serverParsed.customFields[0].hint).toBe("Определи по резюме фактический опыт кандидата");
    expect(serverParsed.customFields[0].description).toBe("Определи по резюме фактический опыт кандидата");
    expect(serverParsed.customFields[1].hint).toBe("Выбери строго один текущий грейд");
    expect(serverParsed.customFields[1].description).toBe("Выбери строго один текущий грейд");

    // Roundtrip back through UI parser (simulating GET /api/projects -> reopen modal)
    const uiRoundtrip = parseVacancyCustomFieldsConfig(JSON.stringify(serverParsed));
    expect(uiRoundtrip.customFields[0].description).toBe("Определи по резюме фактический опыт кандидата");
    expect(uiRoundtrip.customFields[0].hint).toBe("Определи по резюме фактический опыт кандидата");
    expect(uiRoundtrip.customFields[1].description).toBe("Выбери строго один текущий грейд");
    expect(uiRoundtrip.customFields[1].hint).toBe("Выбери строго один текущий грейд");
  });

  it("preserves select type and aliases without collapsing into multiselect", () => {
    const raw = {
      customFields: [
        { key: "f_select", label: "Формат", type: "select", options: ["Офис", "Удаленка"] },
        { key: "f_choice", label: "Готовность", type: "choice", options: ["Да", "Нет"] },
        { key: "f_single", label: "Английский", type: "single_choice", options: ["B1", "B2", "C1"] },
        { key: "f_radio", label: "Авто", type: "radio", options: ["Есть", "Нет"] },
        { key: "f_multi", label: "Стек", type: "multiselect", options: ["TS", "React"] },
      ],
    };

    const libParsed = parseVacancyCandidateFieldsConfig(raw);
    expect(libParsed.customFields.map((f) => f.type)).toEqual([
      "select",
      "select",
      "select",
      "select",
      "multiselect",
    ]);
    expect(libParsed.customFields[0].options).toEqual(["Офис", "Удаленка"]);

    const uiParsed = parseVacancyCustomFieldsConfig(raw);
    expect(uiParsed.customFields.map((f) => f.type)).toEqual([
      "select",
      "select",
      "select",
      "select",
      "multiselect",
    ]);
    expect(uiParsed.customFields[2].options).toEqual(["B1", "B2", "C1"]);
  });

  it("normalizes select values to strictly a single option string", () => {
    const opts = ["Офис", "Гибрид", "Удаленная работа"];

    expect(normalizeSelectValue(["удаленная работа", "Офис"], opts)).toBe("Удаленная работа");
    expect(normalizeSelectValue('["Гибрид", "Офис"]', opts)).toBe("Гибрид");
    expect(normalizeSelectValue("офис, гибрид", opts)).toBe("Офис");
    expect(normalizeSelectValue("", opts)).toBe("");

    expect(normalizeSelectOption(["гибрид", "Офис"], opts)).toBe("Гибрид");
    expect(normalizeSelectOption('["Офис", "Гибрид"]', opts)).toBe("Офис");
    expect(normalizeSelectOption("удаленная, офис", opts)).toBe("Удаленная работа");
    expect(normalizeSelectOption(null, opts)).toBe("");
  });

  it("merges extracted AI custom fields respecting select scalar vs multiselect array", () => {
    const customDefs: CandidateCustomFieldDef[] = [
      {
        id: "1",
        key: "work_mode",
        label: "Формат работы",
        type: "select",
        options: ["Офис", "Гибрид", "Удаленка"],
      },
      {
        id: "2",
        key: "tools",
        label: "Инструменты",
        type: "multiselect",
        options: ["amoCRM", "Битрикс24", "1С"],
      },
      {
        id: "3",
        key: "notes",
        label: "Примечание",
        type: "text",
      },
    ];

    const merged = mergeExtractedCandidateFields(
      {},
      {},
      {},
      {
        work_mode: ["гибрид", "Офис"],
        tools: "amoCRM, Битрикс24",
      },
      customDefs
    );

    expect(merged.custom_fields.work_mode).toBe("Гибрид");
    expect(typeof merged.custom_fields.work_mode).toBe("string");
    expect(merged.custom_fields.tools).toEqual(["amoCRM", "Битрикс24"]);
    expect(merged.custom_fields.notes).toBe("");
  });

  it("includes custom field hint and select instructions in resume extraction prompt", () => {
    const defs: CandidateCustomFieldDef[] = [
      {
        id: "1",
        key: "team_size",
        label: "Размер команды",
        type: "select",
        options: ["До 5 человек", "5-15 человек", "Более 15"],
        hint: "Оцени максимальное число прямых подчиненных",
      },
      {
        id: "2",
        key: "portfolio",
        label: "Портфолио",
        type: "text",
        description: "Ссылки на кейсы Behance или GitHub",
      },
    ];

    const prompt = buildResumeExtractionPromptSegment(defs);
    expect(prompt).toContain('тип "select"');
    expect(prompt).toContain("строго ОДНА строка");
    expect(prompt).toContain("подсказка для нейросети: Оцени максимальное число прямых подчиненных");
    expect(prompt).toContain("подсказка для нейросети: Ссылки на кейсы Behance или GitHub");
  });

  it("includes text, select, and multiselect types in generate-more-custom-fields prompt", () => {
    const prompt = buildGenerateMoreCustomFieldsPromptSegment(
      "Коммерческий директор",
      "РентРОП",
      "Управление продажами",
      [],
      5
    );
    expect(prompt).toContain('"text"');
    expect(prompt).toContain('"select"');
    expect(prompt).toContain('"multiselect"');
    expect(prompt).toContain("один из списка");
  });
});
