import http from "http";
import express from "express";
import { describe, expect, it } from "vitest";
import { onboardingRouter } from "../onboardingRoutes";
import { DEFAULT_CHECKLIST_TEMPLATES } from "../../../services/onboarding/onboardingDbService";

describe("Onboarding System Checklists & Auth Guards", () => {
  it("provides default checklist items for preparation, work_start, and offboarding stages", () => {
    expect(DEFAULT_CHECKLIST_TEMPLATES.preparation.length).toBeGreaterThanOrEqual(3);
    expect(DEFAULT_CHECKLIST_TEMPLATES.work_start.length).toBeGreaterThanOrEqual(3);
    expect(DEFAULT_CHECKLIST_TEMPLATES.offboarding.length).toBeGreaterThanOrEqual(3);

    const hasResponsibleStep = DEFAULT_CHECKLIST_TEMPLATES.offboarding.some(
      (i) => i.assignee_role === "responsible"
    );
    const hasCandidateStep = DEFAULT_CHECKLIST_TEMPLATES.preparation.some(
      (i) => i.assignee_role === "candidate"
    );
    expect(hasResponsibleStep).toBe(true);
    expect(hasCandidateStep).toBe(true);
  });

  it("rejects unauthenticated access to employer and candidate onboarding endpoints", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api", onboardingRouter);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as any).port;

    try {
      const r1 = await fetch(`http://127.0.0.1:${port}/api/projects/non-existent-vac/onboarding`);
      expect([401, 404]).toContain(r1.status);

      const r2 = await fetch(`http://127.0.0.1:${port}/api/projects/non-existent-vac/onboarding/checklists`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage: "preparation", title: "Test" }),
      });
      expect([401, 404]).toContain(r2.status);

      const r3 = await fetch(`http://127.0.0.1:${port}/api/candidate/onboarding`);
      expect(r3.status).toBe(401);

      const r4 = await fetch(`http://127.0.0.1:${port}/api/candidate/onboarding/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checklist_item_id: "chk-1", completed: true }),
      });
      expect(r4.status).toBe(401);

      const r5 = await fetch(`http://127.0.0.1:${port}/api/onboarding/summary?projectIds=vac_1`);
      expect(r5.status).toBe(401);

      const r6 = await fetch(`http://127.0.0.1:${port}/api/projects/non-existent-vac/onboarding/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seedDefaults: true }),
      });
      expect([401, 404]).toContain(r6.status);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
