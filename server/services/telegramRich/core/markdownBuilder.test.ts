// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  aiMarkdownToRichHtml,
  formatAiMarkdownForRich,
  escRich,
  truncateProse,
  tgButtonUrl,
  tgButtonCopy,
  tgButtonRow,
  tgTable,
  tgDetails,
  tgCollage,
  fitRichMarkdownLimit,
} from "./markdownBuilder";
import {
  buildCompanyLandingUrl,
  buildVacancyLandingUrl,
  renderRichCompanyVacancyHeader,
} from "./landingLinks";
import {
  isStaleResumeErrorText,
  parseAntiAiFlag,
  resolveBlockAntiAiFlag,
  sanitizeCandidateFeedbackPayload,
  stripAiDetectionFromPromptText,
} from "../../../aiHelpers/common";
import {
  buildCertificateReadyBellMeta,
  buildCertificateReadyRichPayload,
} from "../templates/events/certificateReadyRich";
import { buildInterviewResultRichPayload } from "../templates/recruiting/interviewResultRich";
import { buildInterviewStageRichPayload } from "../templates/recruiting/interviewStageRich";
import { resolveDirectFileUrl } from "../media/storageResolver";
import { buildEmployerCrmUrl } from "../../telegram";
import type { LoadedCandidateSnapshot } from "../templates/recruiting/candidateDataLoader";

describe("telegramRich/core/markdownBuilder", () => {
  it("escapes HTML safely and strips [object Object] and literal null artifacts", () => {
    expect(escRich("[object Object]")).toBe("");
    expect(escRich("null")).toBe("");
    expect(escRich("NULL")).toBe("");
    expect(escRich("undefined")).toBe("");
    expect(escRich("Итог: [object Object] сильный <кандидат> & ROI \"96%\"")).toBe(
      "Итог:  сильный &lt;кандидат&gt; &amp; ROI &quot;96%&quot;"
    );
  });

  it("truncates prose cleanly and strips literal null/undefined while keeping long AI text by default", () => {
    expect(truncateProse("null", 200)).toBe("");
    expect(truncateProse("undefined", 200)).toBe("");
    const long = "Первый абзац оценки.\n\n\n\nВторой очень подробный абзац про опыт управления продажами.";
    const res = truncateProse(long, 50);
    expect(res.endsWith("…")).toBe(true);
    expect(res).not.toContain("\n\n\n");

    const veryLong = `${"Развернутый вывод по опыту кандидата. ".repeat(100)}`;
    expect(truncateProse(veryLong)).toBe(veryLong.trim());
  });

  it("converts AI markdown headings, bold spans, and compressed inline bullets into Rich HTML with double newlines", () => {
    const raw =
      "## Оценка соответствия - **Опыт управления продажами — подтверждено.** Руководитель отдела. - **CRM и KPI — подтверждено.** Битрикс24 <amo> & 100%.";
    const html = aiMarkdownToRichHtml(raw);
    expect(html).not.toContain("## ");
    expect(html).not.toContain("**");
    expect(html).toContain(
      "<b>Оценка соответствия</b>\n\n• <b>Опыт управления продажами — подтверждено.</b> Руководитель отдела.\n\n• <b>CRM и KPI — подтверждено.</b> Битрикс24 &lt;amo&gt; &amp; 100%."
    );
    expect(aiMarkdownToRichHtml("null")).toBe("");
  });

  it("emits valid <tg-button type=\"url\"> without style=\"link\"", () => {
    const btn = tgButtonUrl("Открыть CRM", "/emp10/crm", "primary");
    expect(btn).toContain(`<tg-button type="url"`);
    expect(btn).toContain(`style="primary"`);
    expect(btn).not.toContain(`style="link"`);
    expect(btn).toContain(">Открыть CRM</tg-button>");

    const plainBtn = tgButtonUrl("РентРОП", "https://hr-rr.ru/comrentrop");
    expect(plainBtn).toBe(
      `<tg-button type="url" url="https://hr-rr.ru/comrentrop">РентРОП</tg-button>`
    );
  });

  it("emits <tg-button type=\"copy_text\"> and compact <table bordered striped compact>", () => {
    const copyBtn = tgButtonCopy("Скопировать", "+79990001122");
    expect(copyBtn).toBe(
      `<tg-button type="copy_text" text="+79990001122">Скопировать</tg-button>`
    );

    const table = tgTable(["Этап", "Балл"], [["Резюме", "90/100"]]);
    expect(table).toContain(`<table bordered striped compact>`);
    expect(table).toContain(`<th>Этап</th><th>Балл</th>`);
    expect(table).toContain(`<td>Резюме</td><td>90/100</td>`);
  });

  it("formats <details>, <tg-collage>, <tg-button-row>, keeps 30KB intact, and closes tags when over limit", () => {
    const collapsedDetails = tgDetails("Контакты", "Тело");
    expect(collapsedDetails).toContain(`<details>\n<summary>Контакты</summary>\n\nТело\n\n</details>`);
    expect(collapsedDetails).not.toContain(`<details open>`);

    const details = tgDetails("Разбор", "<p>Текст</p>", true);
    expect(details).toContain(`<details open>`);
    expect(details).toContain(`<summary>Разбор</summary>`);

    const collage = tgCollage([
      { mediaId: "badge", type: "photo" },
      { mediaId: "avatar", type: "photo" },
    ]);
    expect(collage).toContain("<tg-collage>");
    expect(collage).toContain(`tg://photo?id=badge`);
    expect(collage).toContain(`tg://photo?id=avatar`);

    const singleCollage = tgCollage([{ mediaId: "only", type: "photo" }]);
    expect(singleCollage).not.toContain("<tg-collage>");
    expect(singleCollage).toContain("tg://photo?id=only");

    const row = tgButtonRow([tgButtonUrl("A", "https://hr-rr.ru")], "center");
    expect(row).toContain(`<tg-button-row align="center">`);

    const largeUnder31k = "A".repeat(30000);
    expect(fitRichMarkdownLimit(largeUnder31k)).toBe(largeUnder31k);

    const hugeNested = `<details><summary>Отчет</summary>\n\n<blockquote expandable>${"А".repeat(35000)}</blockquote></details>`;
    const trimmed = fitRichMarkdownLimit(hugeNested, 10000);
    expect(Buffer.byteLength(trimmed, "utf8")).toBeLessThanOrEqual(10000);
    expect(trimmed).toContain("</blockquote>");
    expect(trimmed).toContain("</details>");
    expect(trimmed).toContain("текст сокращён");
  });

  it("builds direct Company and Vacancy landing URLs without com/vac prefixes for named slugs", () => {
    const compUrl = buildCompanyLandingUrl({ slug: "comrentrop", legacy_slug: "rentrop", public_id: 100 });
    expect(compUrl).toMatch(/\/rentrop$/);
    expect(compUrl).not.toContain("/comrentrop");

    const vacUrl = buildVacancyLandingUrl(
      { slug: "rentrop", public_id: 100 },
      { slug: "vacrukovoditel-otdela-prodazh-rop", public_id: 400055 }
    );
    expect(vacUrl).toMatch(/\/rentrop\/rukovoditel-otdela-prodazh-rop$/);
    expect(vacUrl).not.toContain("/comrentrop");
    expect(vacUrl).not.toContain("/vac");

    const header = renderRichCompanyVacancyHeader({
      companyName: "РентРОП",
      companyUrl: compUrl,
      vacancyName: "РОП",
      vacancyUrl: vacUrl,
    });
    expect(header).toContain(`🏢 <b>Компания:</b> <tg-button type="url"`);
    expect(header).toContain(`💼 <b>Вакансия:</b> <tg-button type="url"`);
    expect(header).toContain(`\n\n💼 <b>Вакансия:</b>`);
  });

  it("detects stale score-0 URL/unavailable resume errors and builds clean certificate Bell meta", () => {
    expect(
      isStaleResumeErrorText(
        "Оценить кандидата по предоставленным материалам невозможно: доступен только URL резюме, его содержимое в диалоге отсутствует. Оценка 0 отражает отсутствие данных для проверки."
      )
    ).toBe(true);
    expect(isStaleResumeErrorText("Опыт управления продажами подтверждён, кандидат готов к обучению.")).toBe(false);

    const meta = buildCertificateReadyBellMeta(
      {
        candRow: {},
        scoreRow: null,
        projRow: null,
        links: {
          companyId: "comp-1",
          companyName: "РентРОП",
          companyUrl: "https://hr-rr.ru/rentrop",
          companyLogoUrl: null,
          vacancyId: "vac-1",
          vacancyName: "РОП",
          vacancyUrl: "https://hr-rr.ru/rentrop/rop",
        },
        candId: "c-1",
        candPub: "200909",
        fullName: "Вострикова Ольга Сергеевна",
        contacts: { phone: "+79222303520", email: "info-center74@yandex.ru", telegram: "flowertolover" },
        resumeScore: 66,
        checklistScore: 93,
        situationsScore: 70,
        overallScore: 76,
        passScore: 70,
        resumeFeedback: { summary: "Подтверждён опыт.", strengths: [], gaps: [] },
        checklistFeedback: { summary: "", strengths: [], gaps: [] },
        situationsFeedback: { summary: "", strengths: [], gaps: [] },
        overallVerdict: "",
        overallRecommendation: "",
        trainingStages: {
          professional: { stage: "professional", title: "Профессия", bestScore: 95, lastScore: 95, passed: true, summary: "Отлично" },
          product: { stage: "product", title: "Продукт", bestScore: 89, lastScore: 89, passed: true, summary: "Хорошо" },
          systems: { stage: "systems", title: "Системы", bestScore: 77, lastScore: 77, passed: true, summary: "Пройден" },
        },
        trainingSummaryText: "",
        trainingRecommendation: "",
        trainingLearnedTopics: [],
        trainingPracticeReadiness: "",
        avatarPublicUrl: null,
        resumePublicUrl: null,
        resumeFilename: null,
        resumeIsExternal: false,
        audioPublicUrl: null,
        avatarMedia: null,
        resumeMedia: null,
        audioMedia: null,
      },
      { professional: 95, product: 89, systems: 77 },
      "/emp1/crm"
    );

    expect(meta.verdict).toBe("Кандидат успешно прошёл ИИ-интервью и все 3 этапа обучения и готов к выходу.");
    expect(meta.sections?.[0]?.title).toBe("Подробное саммари этапов интервью");
    expect(meta.sections?.[0]?.expanded).toBe(false);
    expect(meta.sections?.[1]?.title).toBe("Разбор этапов обучения");
    expect(meta.sections?.[1]?.expanded).toBe(false);
    expect(meta.sections?.[1]?.items?.length).toBe(3);
  });

  it("resolves host-prefixed ais-dev /files/:id URLs to real CDN URLs, preserves origin_domain in CRM links, and strips employer-only flags from candidate payloads", async () => {
    const fakeDb: any = {
      get: async (sql: string, params: any[]) => {
        if (String(sql).includes("file_storage") && Number(params?.[0]) === 472) {
          return {
            id: 472,
            original_url: "https://file.pro-talk.ru/tgf/real-avatar-472.png",
            url: "/files/472/foto-vostrikova-olga-sergeevna.png",
            name: "foto-vostrikova-olga-sergeevna.png",
          };
        }
        return null;
      },
    };

    const cdnUrl = await resolveDirectFileUrl(
      fakeDb,
      "https://ais-dev-lsquyh6am3vpgriryqvvhy-233173754538.us-east1.run.app/files/472/foto-vostrikova-olga-sergeevna.png"
    );
    expect(cdnUrl).toBe("https://file.pro-talk.ru/tgf/real-avatar-472.png");

    const crmUrl = buildEmployerCrmUrl("10075510586", "200909", "https://custom-hr.example.com/some/page");
    expect(crmUrl).toBe("https://custom-hr.example.com/emp10075510586/crm?candidate=200909");

    const cleaned = sanitizeCandidateFeedbackPayload({
      summary: "Хорошие ответы",
      strengths: ["Коммуникация"],
      green_flags: [{ title: "Опыт в B2B", evidence: "5 лет" }],
      red_flags: [{ title: "Риск текучести", evidence: "Частая смена" }],
      risks: [{ title: "Риск", severity: "high" }],
      verdict: "не рекомендован",
    });
    expect(cleaned.summary).toBe("Хорошие ответы");
    expect(cleaned.strengths).toEqual(["Коммуникация"]);
    expect(cleaned.green_flags).toBeUndefined();
    expect(cleaned.red_flags).toBeUndefined();
    expect(cleaned.risks).toBeUndefined();
    expect(cleaned.verdict).toBeUndefined();
  });

  it("preserves AI markdown syntax with formatAiMarkdownForRich while escaping bare HTML outside inline code", () => {
    const raw = "## Оценка\n- **Сильный опыт** & `sql < 10`\n1. Первый шаг <tag>";
    const formatted = formatAiMarkdownForRich(raw);
    expect(formatted).toContain("## Оценка");
    expect(formatted).toContain("**Сильный опыт**");
    expect(formatted).toContain("&amp;");
    expect(formatted).toContain("`sql < 10`");
    expect(formatted).toContain("1. Первый шаг &lt;tag>");
  });

  it("orders interview summary before training summary on certificate_ready, preserves unclipped recommendation, and appends profile fields", async () => {
    const longRec = `### Итоговая рекомендация руководителю\n\n${"Развёрнутая рекомендация по выходу кандидата в отдел продаж. ".repeat(45)}`;
    const mockSnap: LoadedCandidateSnapshot = {
      candRow: {
        city: "Екатеринбург",
        region: "Свердловская область",
        work_experience: "Руководитель отдела продаж 7 лет",
        education: "УрФУ, менеджмент",
        social_whatsapp: "+79001112233",
        custom_fields_json: JSON.stringify({ "Готовность к командировкам": "Да" }),
      },
      scoreRow: null,
      projRow: null,
      links: {
        companyId: "comp-1",
        companyName: "РентРОП",
        companyUrl: "https://hr-rr.ru/rentrop",
        companyLogoUrl: null,
        vacancyId: "vac-1",
        vacancyName: "РОП",
        vacancyUrl: "https://hr-rr.ru/rentrop/rop",
      },
      candId: "c-1",
      candPub: "200909",
      fullName: "Вострикова Ольга Сергеевна",
      contacts: { phone: "+79222303520", email: "info@example.com", telegram: "flowertolover" },
      resumeScore: 86,
      checklistScore: 93,
      situationsScore: 78,
      overallScore: 84,
      passScore: 70,
      resumeFeedback: { summary: "## Резюме\n- **Управленческий опыт подтверждён.**", strengths: [], gaps: [] },
      checklistFeedback: { summary: "Теория продаж освоена уверенно.", strengths: [], gaps: [] },
      situationsFeedback: { summary: "Уверенно разбирает кейсы конверсии.", strengths: [], gaps: [] },
      overallVerdict: "Рекомендована к следующему этапу.",
      overallRecommendation: "",
      trainingStages: {
        professional: { stage: "professional", title: "Профессия", bestScore: 95, lastScore: 95, passed: true, summary: "Отличное понимание роли РОП." },
        product: { stage: "product", title: "Продукт", bestScore: 89, lastScore: 89, passed: true, summary: "Понимает продуктовую матрицу и ROI." },
        systems: { stage: "systems", title: "Системы", bestScore: 77, lastScore: 77, passed: true, summary: "Знает регламенты CRM." },
      },
      trainingSummaryText: "Кандидат успешно завершил все 3 модуля обучения.",
      trainingRecommendation: longRec,
      trainingLearnedTopics: ["Воронка продаж", "Управление KPI"],
      trainingPracticeReadiness: "Готова к выходу на проект.",
      avatarPublicUrl: "https://file.pro-talk.ru/tgf/avatar.png",
      resumePublicUrl: null,
      resumeFilename: null,
      resumeIsExternal: false,
      audioPublicUrl: null,
      avatarMedia: { id: "avatar_c1", type: "photo", pathOrUrl: "https://file.pro-talk.ru/tgf/avatar.png" },
      resumeMedia: null,
      audioMedia: null,
    };

    const fakeDb: any = { get: async () => null, all: async () => [], run: async () => ({}) };
    const certPayload = await buildCertificateReadyRichPayload(
      fakeDb,
      mockSnap,
      { professional: 95, product: 89, systems: 77 },
      "https://hr-rr.ru/emp10/crm?candidate=200909"
    );

    const idxInterview = certPayload.markdown.indexOf("<summary>Подробное саммари этапов интервью</summary>");
    const idxTraining = certPayload.markdown.indexOf("<summary>Подробный отчёт обучения, темы и файлы кандидата</summary>");
    const idxProfile = certPayload.markdown.indexOf("<summary>Анкета и дополнительные контакты кандидата</summary>");
    const idxRec = certPayload.markdown.indexOf("<summary>💬 Рекомендация руководителю</summary>");

    expect(idxInterview).toBeGreaterThan(-1);
    expect(idxTraining).toBeGreaterThan(idxInterview);
    expect(idxProfile).toBeGreaterThan(idxTraining);
    expect(idxRec).toBeGreaterThan(idxProfile);
    expect(certPayload.markdown).not.toContain("<blockquote expandable>");
    expect(certPayload.markdown).toContain("## Резюме");
    expect(certPayload.markdown).toContain("**Управленческий опыт подтверждён.**");
    expect(certPayload.markdown).toContain("### Итоговая рекомендация руководителю");
    expect(certPayload.markdown).toContain("Екатеринбург");
    expect(certPayload.markdown).toContain("WhatsApp");
    expect(certPayload.markdown).toContain("Готовность к командировкам");
    expect(certPayload.markdown).toContain("Руководитель отдела продаж 7 лет");
    expect(certPayload.media.some((m) => m.id === "avatar_c1")).toBe(true);

    // Avatar & compact profile policy on interview_success vs interview_reject vs intermediate stage
    const successPayload = buildInterviewResultRichPayload(mockSnap, true, 84, 70, "https://hr-rr.ru/emp10/crm");
    expect(successPayload.media.some((m) => m.id === "avatar_c1")).toBe(true);
    expect(successPayload.markdown).toContain("tg://photo?id=avatar_c1");
    expect(successPayload.markdown).toContain("<summary>Анкета и дополнительные контакты кандидата</summary>");
    expect(successPayload.markdown).toContain("Екатеринбург");
    expect(successPayload.markdown).toContain("WhatsApp");
    expect(successPayload.markdown).not.toContain("Руководитель отдела продаж 7 лет");
    expect(successPayload.markdown).not.toContain("УрФУ, менеджмент");

    const rejectPayload = buildInterviewResultRichPayload(mockSnap, false, 52, 70, "https://hr-rr.ru/emp10/crm");
    expect(rejectPayload.media.some((m) => m.id === "avatar_c1")).toBe(false);
    expect(rejectPayload.markdown).not.toContain("tg://photo?id=avatar_c1");
    expect(rejectPayload.markdown).not.toContain("Анкета и дополнительные контакты кандидата");

    const stagePayload = buildInterviewStageRichPayload(mockSnap, "Чек-лист", 93, "https://hr-rr.ru/emp10/crm");
    expect(stagePayload.media.some((m) => m.id === "avatar_c1")).toBe(false);
    expect(stagePayload.markdown).not.toContain("tg://photo?id=avatar_c1");
  });

  it("parses PG bigint anti_ai_enabled ('0'/'1') reliably and strips AI detection instructions when disabled", () => {
    expect(parseAntiAiFlag("0")).toBe(false);
    expect(parseAntiAiFlag(0)).toBe(false);
    expect(parseAntiAiFlag("1")).toBe(true);
    expect(parseAntiAiFlag(true)).toBe(true);
    expect(
      resolveBlockAntiAiFlag({
        row: { anti_ai_enabled: "0" },
        parsedPayload: { anti_ai_enabled: true },
        wishes: "[Защита от нейросетей: проверять]",
      })
    ).toBe(false);

    const prompt = [
      "Оцени ответы кандидата по критериям.",
      "7. Защита от нейросетей: проверяй признаки генерации текста ИИ и снижай балл в 2 раза.",
      'Формат JSON: {"score": 80, "raw_score": 80, "ai_detected": false, "summary": "Итог"}',
    ].join("\n");
    const stripped = stripAiDetectionFromPromptText(prompt);
    expect(stripped).not.toContain("ai_detected");
    expect(stripped).not.toContain("raw_score");
    expect(stripped).not.toContain("Защита от нейросетей");
    expect(stripped).toContain("Оцени ответы кандидата по критериям.");
  });
});
