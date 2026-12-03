import { Router, Request, Response } from "express";
import { getProTalkDB } from "../../db";
import { candidateSessions } from "../auth/helpers";
import {
  OnboardingChecklistStageKey,
  assertEmployerProjectAccess,
  createVacancyOnboardingSystem,
  deleteChecklistItem,
  getCandidateOnboardingData,
  getEmployerOnboardingSummaries,
  getProjectOnboardingWorkspace,
  reorderChecklistItems,
  saveChecklistItem,
  seedDefaultStageChecklist,
  toggleCandidateChecklistProgress,
} from "../../services/onboarding/onboardingDbService";

export const onboardingRouter = Router();

async function resolveAuthenticatedCandidate(req: Request): Promise<any | null> {
  const candToken = String(req.headers["x-candidate-token"] || req.query.candidate_token || "").trim();
  const rawCandId = String(
    req.headers["x-candidate-id"] || req.query.candidate_id || req.body?.candidate_id || ""
  )
    .replace(/^candidate/i, "")
    .replace(/^cand/i, "")
    .trim();

  const db = await getProTalkDB();

  if (candToken && candidateSessions[candToken]) {
    const sess = candidateSessions[candToken];
    const sid = String(sess.id || sess.candidate_id || "").trim();
    const pid = String(sess.public_id || "").trim();
    const cand = await db
      .get(
        `SELECT * FROM candidates WHERE id = ? OR (CAST(public_id AS TEXT) = ? AND ? != '') LIMIT 1`,
        [sid, pid, pid]
      )
      .catch(() => null);
    if (cand) return cand;
  }

  if (rawCandId) {
    const cand = await db
      .get(
        `SELECT * FROM candidates WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(legacy_public_id AS TEXT) = ? LIMIT 1`,
        [rawCandId, rawCandId, rawCandId]
      )
      .catch(() => null);
    if (cand) return cand;
  }

  return null;
}

function getActorInfo(employer: any): { actorId: string; actorName: string; actorRole: "employer" | "admin" } {
  const role = String(employer?.role || "").toLowerCase() === "admin" ? "admin" : "employer";
  const actorId = String(employer?.public_id || employer?.id || "employer").trim();
  const actorName = String(
    employer?.contact_name || employer?.name || employer?.company_name || "Руководитель"
  ).trim();
  return { actorId, actorName, actorRole: role };
}

// 0. Получить сводку созданных систем онбординга для списка вакансий работодателя
onboardingRouter.get("/onboarding/summary", async (req: Request, res: Response) => {
  try {
    const rawIds = String(req.query.projectIds || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const result = await getEmployerOnboardingSummaries(req, rawIds);
    if (!result.authorized) {
      return res.status(result.status).json({ error: result.error || "Доступ запрещён" });
    }
    return res.json({ data: result.data });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Не удалось загрузить список систем онбординга" });
  }
});

// 0.1. Создать / инициализировать систему онбординга для выбранной вакансии
onboardingRouter.post("/projects/:projectId/onboarding/create", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const { actorId } = getActorInfo(access.employer);
    const seedDefaults = req.body?.seedDefaults === undefined ? true : Boolean(req.body.seedDefaults);
    const result = await createVacancyOnboardingSystem(access.project, actorId, seedDefaults);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось создать систему онбординга" });
  }
});

// 1. Получить полное рабочее пространство онбординга по вакансии
onboardingRouter.get("/projects/:projectId/onboarding", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const workspace = await getProjectOnboardingWorkspace(access.project);
    return res.json(workspace);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Не удалось загрузить данные онбординга" });
  }
});

// 2. Создать пункт чек-листа
onboardingRouter.post("/projects/:projectId/onboarding/checklists", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const { actorId } = getActorInfo(access.employer);
    const item = await saveChecklistItem(
      String(access.project.id),
      String(access.project.company_id || ""),
      req.body || {},
      undefined,
      actorId
    );
    return res.json({ success: true, item });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось добавить пункт чек-листа" });
  }
});

// 3. Изменить порядок пунктов чек-листа
onboardingRouter.put("/projects/:projectId/onboarding/checklists/reorder", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const stage = String(req.body?.stage || "") as OnboardingChecklistStageKey;
    const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
    await reorderChecklistItems(String(access.project.id), stage, orderedIds);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось изменить порядок пунктов" });
  }
});

// 4. Обновить пункт чек-листа
onboardingRouter.put("/projects/:projectId/onboarding/checklists/:itemId", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const item = await saveChecklistItem(
      String(access.project.id),
      String(access.project.company_id || ""),
      req.body || {},
      String(req.params.itemId)
    );
    return res.json({ success: true, item });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось обновить пункт чек-листа" });
  }
});

// 5. Удалить пункт чек-листа
onboardingRouter.delete("/projects/:projectId/onboarding/checklists/:itemId", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const ok = await deleteChecklistItem(String(access.project.id), String(req.params.itemId));
    if (!ok) return res.status(404).json({ error: "Пункт чек-листа не найден" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка удаления пункта" });
  }
});

// 6. Заполнить типовыми пунктами для выбранного этапа
onboardingRouter.post("/projects/:projectId/onboarding/checklists/seed-defaults", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const stage = String(req.body?.stage || "preparation") as OnboardingChecklistStageKey;
    const { actorId } = getActorInfo(access.employer);
    const items = await seedDefaultStageChecklist(
      String(access.project.id),
      String(access.project.company_id || ""),
      stage,
      actorId
    );
    return res.json({ success: true, items });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось добавить типовой чек-лист" });
  }
});

// 7. Отметить выполнение пункта кандидатом или ответственным
onboardingRouter.put("/projects/:projectId/onboarding/progress", async (req: Request, res: Response) => {
  const access = await assertEmployerProjectAccess(req, String(req.params.projectId));
  if (!access.authorized || !access.project) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const candidateId = String(req.body?.candidate_id || "").trim();
    const checklistItemId = String(req.body?.checklist_item_id || "").trim();
    if (!candidateId || !checklistItemId) {
      return res.status(400).json({ error: "Укажите candidate_id и checklist_item_id" });
    }
    const { actorId, actorName, actorRole } = getActorInfo(access.employer);
    const progress = await toggleCandidateChecklistProgress({
      projectId: String(access.project.id),
      candidateId,
      checklistItemId,
      completed: Boolean(req.body?.completed),
      actorRole,
      actorId,
      actorName,
      comment: req.body?.comment,
    });
    return res.json({ success: true, progress });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось обновить статус выполнения" });
  }
});

// 8. API кандидата: получить чек-листы своей вакансии и свой прогресс
onboardingRouter.get("/candidate/onboarding", async (req: Request, res: Response) => {
  const cand = await resolveAuthenticatedCandidate(req);
  if (!cand) {
    return res.status(401).json({ error: "Требуется авторизация кандидата" });
  }
  try {
    const data = await getCandidateOnboardingData(cand);
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка загрузки чек-листа онбординга" });
  }
});

// 9. API кандидата: отметить свой пункт чек-листа (только если assignee_role in ('candidate', 'both'))
onboardingRouter.put("/candidate/onboarding/progress", async (req: Request, res: Response) => {
  const cand = await resolveAuthenticatedCandidate(req);
  if (!cand) {
    return res.status(401).json({ error: "Требуется авторизация кандидата" });
  }
  try {
    const checklistItemId = String(req.body?.checklist_item_id || "").trim();
    if (!checklistItemId) {
      return res.status(400).json({ error: "Укажите checklist_item_id" });
    }
    const progress = await toggleCandidateChecklistProgress({
      projectId: String(cand.project_id || ""),
      candidateId: String(cand.id),
      checklistItemId,
      completed: Boolean(req.body?.completed),
      actorRole: "candidate",
      actorId: String(cand.public_id || cand.id),
      actorName: String(cand.full_name || "Кандидат"),
      comment: req.body?.comment,
    });
    return res.json({ success: true, progress });
  } catch (err: any) {
    const msg = err?.message || "Не удалось обновить статус пункта";
    const status = msg.includes("ответственный") ? 403 : 400;
    return res.status(status).json({ error: msg });
  }
});
