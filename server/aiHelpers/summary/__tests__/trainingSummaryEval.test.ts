import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  resolveSummaryLauncherEmployerPublicId,
  normalizeTrainingSummaryResponse,
  extractProseText,
} from "../trainingSummaryEval";
import { formatEmployerChatId } from "../../../services/chatIdHelpers";

const mockResolveEmployerByToken = vi.fn();
const mockEnsureEmployerPublicId = vi.fn();

vi.mock("../../../routes/auth/helpers", () => ({
  resolveEmployerByToken: (...args: any[]) => mockResolveEmployerByToken(...args),
  ensureEmployerPublicId: (...args: any[]) => mockEnsureEmployerPublicId(...args),
}));

describe("trainingSummaryEval", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves logged-in employer public_id (100007 or arbitrary employer) and builds <employerPublicId>_RRreview chat_id", async () => {
    const db = {
      get: vi.fn().mockResolvedValue(null),
    } as any;

    mockResolveEmployerByToken.mockResolvedValueOnce({ id: "emp-100007", public_id: "100007" });
    const req100007 = { headers: { authorization: "Bearer valid-tok-100007" } } as any;
    const pid1 = await resolveSummaryLauncherEmployerPublicId(
      db,
      req100007,
      {},
      { id: "cand-200894", public_id: 200894, project_id: "proj-1", company_id: "comp-1" },
      { company_id: "comp-1" }
    );
    expect(pid1).toBe("100007");
    expect(formatEmployerChatId(pid1, "RRreview")).toBe("100007_RRreview");

    mockResolveEmployerByToken.mockResolvedValueOnce(null);
    db.get.mockResolvedValueOnce({ id: "emp-xyz", public_id: 10075510586 });
    const reqOther = { headers: { authorization: "Bearer emp_token_emp-xyz" } } as any;
    const pid2 = await resolveSummaryLauncherEmployerPublicId(
      db,
      reqOther,
      {},
      { id: "cand-200894", public_id: 200894, project_id: "proj-1", company_id: "comp-1" },
      { company_id: "comp-1" }
    );
    expect(pid2).toBe("10075510586");
    expect(formatEmployerChatId(pid2, "RRreview")).toBe("10075510586_RRreview");
    expect(formatEmployerChatId(pid2, "RRreview")).not.toContain("200894");
    expect(formatEmployerChatId(pid2, "RRreview")).not.toContain("RRschool");

    mockResolveEmployerByToken.mockResolvedValueOnce(null);
    db.get.mockResolvedValueOnce(null);
    const reqHeader = { headers: { "x-employer-id": "100007" } } as any;
    const pid3 = await resolveSummaryLauncherEmployerPublicId(
      db,
      reqHeader,
      {},
      { id: "cand-200894", public_id: 200894, project_id: "proj-1" },
      null
    );
    expect(pid3).toBe("100007");
    expect(formatEmployerChatId(pid3, "RRreview")).toBe("100007_RRreview");
  });

  it("extracts prose from nested objects without ever producing [object Object] and builds 6-stage breakdown", () => {
    expect(
      extractProseText({
        "средний балл": 73,
        заключение: "успешно",
        оценка: "Кандидат показала сильные знания в анализе воронки.",
      })
    ).toBe("Кандидат показала сильные знания в анализе воронки.");

    const rawRussianObjResponse = JSON.stringify({
      кандидат: "Измайлова Арина Алексеевна",
      должность: "руководитель отдела продаж",
      "итог интервью": {
        "средний балл": 73,
        заключение: "успешно",
        оценка: "Кандидат показала сильные знания в анализе воронки и решении управленческих ситуаций.",
      },
      "сильные стороны": ["Уверенно анализирует воронку и конверсии."],
      "зоны для уточнения": ["Подтвердить управленческий опыт с командой от 5 человек."],
      "результаты обучения": {
        профессия: "пройдено, 95 из 100",
        продукт: "пройдено, 99 из 100",
        система: "пройдено, 94 из 100",
      },
      рекомендация: "Продолжить рассмотрение и уточнить управленческий стаж.",
    });

    const normalized = normalizeTrainingSummaryResponse(rawRussianObjResponse, {
      candName: "Измайлова Арина Алексеевна",
      ovrScore: 73,
      resScore: 30,
      chkScore: 97,
      sitScore: 92,
      resumeEv: {
        summary: "Опыт продаж 1.5 года при требовании 2 года.",
        strengths: ["Рост выручки до 200 тыс. ₽"],
        gaps: ["Не описано управление менеджерами"],
        fullText: "",
      },
      checklistEv: {
        summary: "Сильный аналитический разбор воронки.",
        strengths: ["Корректные метрики"],
        gaps: [],
        fullText: "",
      },
      situationsEv: {
        summary: "Уверенное решение клиентских и командных кейсов.",
        strengths: ["Аргументация"],
        gaps: [],
        fullText: "",
      },
      stageMap: {
        professional: { label: "Профессия", passed: true, score: 95, summary: "Выполнено 19 из 20 заданий.", strengths: ["Контроль CRM"], gaps: [] },
        product: { label: "Продукт", passed: true, score: 99, summary: "Выполнено 20 из 20 заданий.", strengths: ["Знание тарифов"], gaps: [] },
        system: { label: "Система", passed: true, score: 94, summary: "Выполнено 18 из 19 заданий.", strengths: ["Регламенты"], gaps: [] },
      },
    });

    expect(normalized.structuredReport.summary).not.toContain("[object Object]");
    expect(normalized.structuredReport.summary).toContain("Кандидат показала сильные знания");
    expect(normalized.structuredReport.weak_topics).toEqual([
      "Подтвердить управленческий опыт с командой от 5 человек.",
    ]);
    expect(normalized.structuredReport.interview_summary.score).toBe(73);
    expect(normalized.structuredReport.stage_breakdown).toHaveLength(6);
    expect(normalized.structuredReport.stage_breakdown.map((s) => s.key)).toEqual([
      "resume",
      "checklist",
      "situations",
      "professional",
      "product",
      "system",
    ]);
    expect(normalized.structuredReport.stage_breakdown[0].score).toBe(30);
    expect(normalized.structuredReport.stage_breakdown[3].summary).toContain("пройдено, 95 из 100");
  });

  it("persists complete training summary report to candidate_scores and verifies readback from DB", async () => {
    vi.resetModules();

    const storedRows: Record<string, any> = {
      "200949": {
        id: "score-row-legacy",
        candidate_id: "200949",
        resume_score: 85,
        checklist_score: 90,
        situations_score: 88,
        overall_score: 88,
      },
    };

    const fakeDb = {
      get: vi.fn(async (sql: string, params: any[]) => {
        if (sql.includes("FROM candidates")) {
          return {
            id: "uuid-200949",
            public_id: 200949,
            full_name: "Тестовый Кандидат",
            project_id: "proj-1",
            company_id: "comp-1",
            crm_stage: "certified",
          };
        }
        if (sql.includes("FROM projects")) {
          return { id: "proj-1", role_name: "Менеджер", company_real_name: "Компания Тест" };
        }
        if (sql.includes("FROM candidate_scores")) {
          for (const p of params || []) {
            if (p && storedRows[String(p)]) return storedRows[String(p)];
          }
          return null;
        }
        return null;
      }),
      all: vi.fn(async () => []),
      run: vi.fn(async (sql: string, params: any[]) => {
        if (sql.includes("UPDATE candidate_scores SET candidate_id = ? WHERE id = ?")) {
          const [newCid, rowId] = params;
          for (const [k, v] of Object.entries(storedRows)) {
            if (v.id === rowId) {
              delete storedRows[k];
              storedRows[newCid] = { ...v, candidate_id: newCid };
            }
          }
        } else if (sql.includes("INSERT INTO candidate_scores")) {
          const [cid, empFb, candFb, score, genAt, hash, updAt] = params;
          storedRows[cid] = {
            ...(storedRows[cid] || { id: "score-row-canonical" }),
            candidate_id: cid,
            training_employer_feedback: empFb,
            training_candidate_feedback: candFb,
            training_summary_score: score,
            training_summary_generated_at: genAt,
            training_summary_source_hash: hash,
            updated_at: updAt,
          };
        }
        return { changes: 1 };
      }),
    };

    vi.doMock("../../../db", () => ({
      getProTalkDB: async () => fakeDb,
    }));
    vi.doMock("../../../services/protalkAi", () => ({
      getProTalkPrompt: async () => ({ bot: { user_prefix: "{id}_RRreview" } }),
      callProTalkLLM: async () =>
        JSON.stringify({
          score: 91,
          data_completeness: 100,
          verdict: "Рекомендован к выходу на работу",
          summary: "Кандидат успешно прошёл все этапы интервью и обучения.",
          interview_summary: { score: 88, verdict: "успешно", summary: "Высокий результат по резюме и кейсам." },
          stage_breakdown: [
            { key: "resume", title: "Скрининг резюме", score: 85, status: "оценка", summary: "Релевантный опыт." },
          ],
          completed_stages: ["Резюме", "Чек-лист", "Ситуации", "Профессия", "Продукт", "Система"],
          mastered_topics: ["Воронка продаж"],
          weak_topics: [],
          revision_plan: [],
          readiness: "Готов к работе.",
          recommendation: "Рекомендован к найму.",
        }),
    }));

    mockResolveEmployerByToken.mockResolvedValueOnce({ id: "emp-100007", public_id: "100007" });

    const { handleEvaluateTrainingSummaryV2: handler } = await import("../trainingSummaryEval");
    const req: any = {
      headers: { authorization: "Bearer tok-100007" },
      body: { candidate_id: "200949" },
    };
    let statusCode = 200;
    let jsonPayload: any = null;
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        jsonPayload = payload;
        return this;
      },
    };

    await handler(req, res);

    expect(statusCode).toBe(200);
    expect(jsonPayload?.ok).toBe(true);
    expect(jsonPayload?.persisted_in_db).toBe(true);
    expect(jsonPayload?.chat_id).toBe("100007_RRreview");
    expect(jsonPayload?.training_summary_score).toBe(91);
    expect(jsonPayload?.training_employer_feedback?.summary).toContain("успешно прошёл все этапы");
    expect(storedRows["200949"]).toBeUndefined();
    expect(storedRows["uuid-200949"]?.training_summary_score).toBe("91");
    expect(JSON.parse(storedRows["uuid-200949"]?.training_employer_feedback).stage_breakdown.length).toBe(6);
  });
});
