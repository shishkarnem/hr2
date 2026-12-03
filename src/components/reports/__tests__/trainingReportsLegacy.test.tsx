/**
 * Regression: legacy `training_employer_feedback` rows can be a plain string,
 * or have non-array fields (strengths as string, risks as object). The old
 * employer training reports called `.map` on those directly, which threw and
 * blew up CandidateDetailsModal into a white screen. After Pass A-4 the
 * renderers normalize every list, so these payloads must render without
 * throwing.
 */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import EmployerTrainingStageReport from "@/components/reports/EmployerTrainingStageReport";
import EmployerTrainingSummaryReport from "@/components/reports/EmployerTrainingSummaryReport";

describe("EmployerTrainingStageReport — legacy shapes", () => {
  it("renders when strengths/gaps are strings, risks are objects", () => {
    const summary: any = {
      summary: "ok",
      strengths: "знание продукта",
      gaps: { criterion: "опыт" },
      risks: { title: "low motivation", evidence: "" },
      red_flags: null,
      recommendation: 123,
    };
    expect(() =>
      render(
        <EmployerTrainingStageReport
          status="passed" score={80} max={100} passScore={70} summary={summary}
        />,
      ),
    ).not.toThrow();
  });

  it("renders when summary itself is null", () => {
    expect(() =>
      render(
        <EmployerTrainingStageReport
          status="in_progress" score={null} max={100} passScore={70} summary={null}
        />,
      ),
    ).not.toThrow();
  });
});

describe("EmployerTrainingSummaryReport — legacy shapes", () => {
  it("renders when report is a string (legacy text blob)", () => {
    expect(() =>
      render(<EmployerTrainingSummaryReport report={"legacy text" as any} />),
    ).not.toThrow();
  });

  it("renders when arrays are strings/objects/null", () => {
    const report: any = {
      score: "85", verdict: "ok", summary: 0,
      completed_stages: "professional",
      missing_stages: { stage: "product" },
      mastered_topics: null,
      weak_topics: ["loud voice", null, { name: "pacing" }],
      risks: "burnout",
      red_flags: { title: "lying", evidence: "x" },
      revision_plan: "повторить продукт",
    };
    expect(() => render(<EmployerTrainingSummaryReport report={report} />)).not.toThrow();
  });

  it("parses and renders a JSON-serialized string report cleanly", () => {
    const jsonReport = JSON.stringify({
      score: 94,
      data_completeness: 100,
      verdict: "Рекомендован к выходу",
      summary: "Кандидат успешно завершил обучение.",
      completed_stages: ["Профессия", "Продукт"],
      missing_stages: [],
      mastered_topics: ["Скрипт"],
      weak_topics: [],
    });
    const { getByTestId, getByText } = render(<EmployerTrainingSummaryReport report={jsonReport} />);
    expect(getByTestId("emp-training-summary")).toBeInTheDocument();
    expect(getByText(/Кандидат успешно завершил обучение/i)).toBeInTheDocument();
  });

  it("never renders [object Object] and renders interview + training stage breakdowns cleanly", () => {
    const brokenReport: any = {
      score: 96,
      data_completeness: 100,
      verdict: "Рекомендован к выходу на работу",
      summary: "[object Object]",
      interview_summary: { score: 73, verdict: "успешно", summary: "Сильный разбор воронки и кейсов." },
      stage_breakdown: [
        { key: "resume", category: "interview", title: "Скрининг резюме", score: 30, status: "требует уточнения", summary: "Опыт 1.5 года." },
        { key: "professional", category: "training", title: "Обучение: Профессия", score: 95, status: "пройден", summary: "Отличное знание модулей." },
      ],
      recommendation: "Уточнить управленческий стаж.",
    };
    const { container, getByText } = render(<EmployerTrainingSummaryReport report={brokenReport} />);
    expect(container.textContent).not.toContain("[object Object]");
    expect(getByText(/Анализ резюме и этапов собеседования/i)).toBeInTheDocument();
    expect(getByText(/Анализ этапов обучения/i)).toBeInTheDocument();
    expect(getByText(/Скрининг резюме/i)).toBeInTheDocument();
    expect(getByText(/Обучение: Профессия/i)).toBeInTheDocument();
  });
});