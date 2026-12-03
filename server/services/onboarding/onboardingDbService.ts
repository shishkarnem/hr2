import crypto from "crypto";
import { Request } from "express";
import { getProTalkDB } from "../../db";
import { executeProTalkQuery, queryAllPg, queryGetPg } from "../../db/protalkDb";
import { resolveEmployerByToken } from "../../routes/auth/helpers";
import { isAuthorizedAdminOrSysAdmin } from "../../routes/admin/authAndTelegram";
import { RENTROP_COMPANY_ID, RENTROP_ROP_PROJECT_ID } from "../contracts/rentRopContractsSeed";

export type OnboardingChecklistStageKey = "preparation" | "work_start" | "offboarding";
export type OnboardingAssigneeRole = "candidate" | "responsible" | "both";

export interface OnboardingChecklistItem {
  id: string;
  project_id: string;
  company_id: string;
  stage: OnboardingChecklistStageKey;
  title: string;
  description: string;
  assignee_role: OnboardingAssigneeRole;
  is_required: boolean;
  order_idx: number;
  created_by: string;
  created_at?: string;
  updated_at?: string;
}

export interface CandidateOnboardingProgressItem {
  id: string;
  project_id: string;
  candidate_id: string;
  checklist_item_id: string;
  stage: OnboardingChecklistStageKey;
  completed: boolean;
  completed_by_role: string;
  completed_by_id: string;
  completed_by_name: string;
  comment: string;
  completed_at?: string | null;
  updated_at?: string;
}

const VALID_STAGES: OnboardingChecklistStageKey[] = ["preparation", "work_start", "offboarding"];
const VALID_ROLES: OnboardingAssigneeRole[] = ["candidate", "responsible", "both"];

let ensureOnboardingPromise: Promise<void> | null = null;

export async function ensureOnboardingSchema(): Promise<void> {
  if (ensureOnboardingPromise) return ensureOnboardingPromise;
  ensureOnboardingPromise = (async () => {
    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS vacancy_onboarding_systems (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL UNIQUE,
        company_id TEXT DEFAULT '',
        status TEXT DEFAULT 'active',
        created_by TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS vacancy_onboarding_checklists (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        company_id TEXT DEFAULT '',
        stage TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        assignee_role TEXT NOT NULL DEFAULT 'candidate',
        is_required BOOLEAN DEFAULT TRUE,
        order_idx INTEGER DEFAULT 0,
        created_by TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await executeProTalkQuery(`
      CREATE INDEX IF NOT EXISTS idx_voc_project_stage
      ON vacancy_onboarding_checklists (project_id, stage, order_idx);
    `);

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS candidate_onboarding_progress (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        candidate_id TEXT NOT NULL,
        checklist_item_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        completed BOOLEAN DEFAULT FALSE,
        completed_by_role TEXT DEFAULT 'employer',
        completed_by_id TEXT DEFAULT '',
        completed_by_name TEXT DEFAULT '',
        comment TEXT DEFAULT '',
        completed_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE (candidate_id, checklist_item_id)
      );
    `);
    await executeProTalkQuery(`
      CREATE INDEX IF NOT EXISTS idx_cop_project_candidate
      ON candidate_onboarding_progress (project_id, candidate_id);
    `);
  })().catch((err) => {
    ensureOnboardingPromise = null;
    throw err;
  });
  return ensureOnboardingPromise;
}

function mapBool(v: any, fallback = false): boolean {
  if (v === undefined || v === null) return fallback;
  return v === true || v === 1 || v === "1" || v === "true";
}

function mapChecklistItem(r: any): OnboardingChecklistItem {
  const rawStage = String(r.stage || "preparation") as OnboardingChecklistStageKey;
  const rawRole = String(r.assignee_role || "candidate") as OnboardingAssigneeRole;
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    company_id: String(r.company_id || ""),
    stage: VALID_STAGES.includes(rawStage) ? rawStage : "preparation",
    title: String(r.title || ""),
    description: String(r.description || ""),
    assignee_role: VALID_ROLES.includes(rawRole) ? rawRole : "candidate",
    is_required: mapBool(r.is_required, true),
    order_idx: Number(r.order_idx || 0),
    created_by: String(r.created_by || ""),
    created_at: r.created_at ? String(r.created_at) : undefined,
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  };
}

function mapProgressItem(r: any): CandidateOnboardingProgressItem {
  const rawStage = String(r.stage || "preparation") as OnboardingChecklistStageKey;
  return {
    id: String(r.id),
    project_id: String(r.project_id),
    candidate_id: String(r.candidate_id),
    checklist_item_id: String(r.checklist_item_id),
    stage: VALID_STAGES.includes(rawStage) ? rawStage : "preparation",
    completed: mapBool(r.completed, false),
    completed_by_role: String(r.completed_by_role || "employer"),
    completed_by_id: String(r.completed_by_id || ""),
    completed_by_name: String(r.completed_by_name || ""),
    comment: String(r.comment || ""),
    completed_at: r.completed_at ? String(r.completed_at) : null,
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  };
}

export async function resolveProjectByAnyId(projectIdParam: string): Promise<any | null> {
  const raw = String(projectIdParam || "").trim();
  if (!raw) return null;
  const cleanDigits = raw.replace(/^vac-?/i, "").trim();
  return queryGetPg(
    `SELECT * FROM projects
     WHERE id = ?
        OR CAST(public_id AS TEXT) = ?
        OR CAST(public_id AS TEXT) = ?
     LIMIT 1`,
    [raw, raw, cleanDigits]
  );
}

function collectEmployerIdentityKeys(employer: any): Set<string> {
  const empKeys = new Set<string>();
  [employer?.id, employer?.public_id, employer?.user_id].forEach((v) => {
    if (v !== undefined && v !== null && String(v).trim()) {
      const s = String(v).trim();
      empKeys.add(s);
      const clean = s.replace(/^emp-?/i, "");
      if (clean) {
        empKeys.add(clean);
        empKeys.add(`emp-${clean}`);
        empKeys.add(`emp${clean}`);
      }
    }
  });
  return empKeys;
}

export async function assertEmployerProjectAccess(
  req: Request,
  projectIdParam: string
): Promise<{ authorized: boolean; project: any | null; employer: any | null; status: number; error?: string }> {
  const project = await resolveProjectByAnyId(projectIdParam);
  if (!project) {
    return { authorized: false, project: null, employer: null, status: 404, error: "Вакансия не найдена" };
  }

  if (await isAuthorizedAdminOrSysAdmin(req)) {
    return { authorized: true, project, employer: { id: "admin", role: "admin", name: "Администратор" }, status: 200 };
  }

  const rawAuth = String(req.headers.authorization || "");
  const bearer = rawAuth.toLowerCase().startsWith("bearer ") ? rawAuth.slice(7).trim() : "";
  const token = String(req.headers["x-employer-token"] || bearer || "").trim();
  if (!token) {
    return { authorized: false, project, employer: null, status: 401, error: "Требуется авторизация работодателя" };
  }

  const db = await getProTalkDB();
  const employer = await resolveEmployerByToken(db, token);
  if (!employer) {
    return { authorized: false, project, employer: null, status: 401, error: "Сессия работодателя недействительна" };
  }

  const empKeys = collectEmployerIdentityKeys(employer);
  const directKeys = [project.employer_id, project.responsible_employer_id]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  if (Array.isArray(project.responsible_employer_ids)) {
    for (const idVal of project.responsible_employer_ids) {
      if (idVal) directKeys.push(String(idVal).trim());
    }
  } else if (typeof project.responsible_employer_ids === "string" && project.responsible_employer_ids.trim()) {
    try {
      const parsed = JSON.parse(project.responsible_employer_ids);
      if (Array.isArray(parsed)) {
        for (const idVal of parsed) {
          if (idVal) directKeys.push(String(idVal).trim());
        }
      }
    } catch {
      // ignore invalid json
    }
  }

  if (directKeys.some((k) => empKeys.has(k))) {
    return { authorized: true, project, employer, status: 200 };
  }

  const companyId = String(project.company_id || "").trim();
  if (companyId) {
    const company = await queryGetPg(`SELECT id, employer_id FROM companies WHERE id = ? LIMIT 1`, [companyId]);
    if (company && empKeys.has(String(company.employer_id || "").trim())) {
      return { authorized: true, project, employer, status: 200 };
    }
    try {
      const members = await queryAllPg(
        `SELECT employer_id, status FROM company_members WHERE company_id = ?`,
        [companyId]
      );
      const isMember = (members || []).some(
        (m: any) => String(m.status || "active") === "active" && empKeys.has(String(m.employer_id || "").trim())
      );
      if (isMember) {
        return { authorized: true, project, employer, status: 200 };
      }
    } catch {
      // ignore missing company_members rows
    }
  }

  return { authorized: false, project, employer, status: 403, error: "Нет доступа к этой вакансии" };
}

export async function getProjectOnboardingWorkspace(project: any) {
  await ensureOnboardingSchema();
  const pid = String(project.id);
  const cid = String(project.company_id || "").trim();

  const [companyRow, itemsRows, candidatesRows, progressRows, tplCountRow] = await Promise.all([
    cid
      ? queryGetPg(`SELECT id, public_id, name, slug, logo_url FROM companies WHERE id = ? LIMIT 1`, [cid])
      : Promise.resolve(null),
    queryAllPg(
      `SELECT * FROM vacancy_onboarding_checklists WHERE project_id = ? ORDER BY stage ASC, order_idx ASC, created_at ASC`,
      [pid]
    ),
    queryAllPg(
      `SELECT id, public_id, full_name, email, phone, stage, crm_stage, hire_decision, status, updated_at
       FROM candidates
       WHERE project_id = ?
       ORDER BY updated_at DESC NULLS LAST, created_at DESC`,
      [pid]
    ),
    queryAllPg(
      `SELECT * FROM candidate_onboarding_progress WHERE project_id = ? ORDER BY updated_at DESC`,
      [pid]
    ),
    cid
      ? queryGetPg<{ cnt: number | string }>(
          `SELECT COUNT(*)::int AS cnt FROM company_contract_templates WHERE company_id = ? AND project_id = ?`,
          [cid, pid]
        )
      : Promise.resolve({ cnt: 0 }),
  ]);

  const mappedItems = (itemsRows || []).map(mapChecklistItem);
  return {
    project: {
      id: pid,
      public_id: project.public_id,
      role_name: String(project.role_name || "Вакансия"),
      company_id: cid,
      company_name: String(project.company_name || companyRow?.name || ""),
      status: String(project.status || "active"),
      responsible_employer_id: String(project.responsible_employer_id || project.employer_id || ""),
    },
    company: companyRow || (cid ? { id: cid, name: project.company_name || "" } : null),
    contractsCount: Number(tplCountRow?.cnt || 0),
    stages: {
      preparation: mappedItems.filter((i) => i.stage === "preparation"),
      work_start: mappedItems.filter((i) => i.stage === "work_start"),
      offboarding: mappedItems.filter((i) => i.stage === "offboarding"),
    },
    candidates: (candidatesRows || []).map((c: any) => ({
      id: String(c.id),
      public_id: c.public_id ? String(c.public_id) : undefined,
      full_name: String(c.full_name || "Кандидат"),
      email: String(c.email || ""),
      phone: String(c.phone || ""),
      stage: String(c.stage || ""),
      crm_stage: String(c.crm_stage || ""),
      hire_decision: String(c.hire_decision || ""),
      status: String(c.status || ""),
    })),
    progress: (progressRows || []).map(mapProgressItem),
  };
}

export async function saveChecklistItem(
  projectId: string,
  companyId: string,
  body: any,
  itemId?: string,
  actorId = ""
): Promise<OnboardingChecklistItem> {
  await ensureOnboardingSchema();
  const stage = String(body.stage || "preparation") as OnboardingChecklistStageKey;
  if (!VALID_STAGES.includes(stage)) {
    throw new Error("Некорректный этап онбординга");
  }
  const title = String(body.title || "").trim().slice(0, 220);
  if (!title) {
    throw new Error("Укажите название пункта чек-листа");
  }
  const description = String(body.description || "").trim().slice(0, 1500);
  const role = String(body.assignee_role || "candidate") as OnboardingAssigneeRole;
  const assigneeRole: OnboardingAssigneeRole = VALID_ROLES.includes(role) ? role : "candidate";
  const isRequired = body.is_required === undefined ? true : Boolean(body.is_required);

  if (itemId) {
    const existing = await queryGetPg(
      `SELECT id, order_idx FROM vacancy_onboarding_checklists WHERE id = ? AND project_id = ? LIMIT 1`,
      [itemId, projectId]
    );
    if (!existing) throw new Error("Пункт чек-листа не найден");
    const orderIdx =
      body.order_idx !== undefined && body.order_idx !== null
        ? Number(body.order_idx) || 0
        : Number(existing.order_idx || 0);

    await executeProTalkQuery(
      `UPDATE vacancy_onboarding_checklists
       SET stage = ?, title = ?, description = ?, assignee_role = ?, is_required = ?, order_idx = ?, updated_at = NOW()
       WHERE id = ? AND project_id = ?`,
      [stage, title, description, assigneeRole, isRequired, orderIdx, itemId, projectId]
    );
    const updated = await queryGetPg(`SELECT * FROM vacancy_onboarding_checklists WHERE id = ? LIMIT 1`, [itemId]);
    return mapChecklistItem(updated);
  }

  const maxRow = await queryGetPg<{ max_idx: number | string | null }>(
    `SELECT COALESCE(MAX(order_idx), -1) AS max_idx FROM vacancy_onboarding_checklists WHERE project_id = ? AND stage = ?`,
    [projectId, stage]
  );
  const nextIdx = Number(maxRow?.max_idx ?? -1) + 1;
  const id = `chk-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  await executeProTalkQuery(
    `INSERT INTO vacancy_onboarding_checklists (
      id, project_id, company_id, stage, title, description, assignee_role, is_required, order_idx, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [id, projectId, companyId, stage, title, description, assigneeRole, isRequired, nextIdx, actorId.slice(0, 120)]
  );
  const created = await queryGetPg(`SELECT * FROM vacancy_onboarding_checklists WHERE id = ? LIMIT 1`, [id]);
  return mapChecklistItem(created);
}

export async function reorderChecklistItems(
  projectId: string,
  stage: OnboardingChecklistStageKey,
  orderedIds: string[]
): Promise<void> {
  await ensureOnboardingSchema();
  if (!VALID_STAGES.includes(stage)) {
    throw new Error("Некорректный этап онбординга");
  }
  const cleanIds = (orderedIds || []).map((x) => String(x || "").trim()).filter(Boolean);
  for (let i = 0; i < cleanIds.length; i++) {
    await executeProTalkQuery(
      `UPDATE vacancy_onboarding_checklists SET order_idx = ?, updated_at = NOW()
       WHERE id = ? AND project_id = ? AND stage = ?`,
      [i, cleanIds[i], projectId, stage]
    );
  }
}

export async function deleteChecklistItem(projectId: string, itemId: string): Promise<boolean> {
  await ensureOnboardingSchema();
  const existing = await queryGetPg(
    `SELECT id FROM vacancy_onboarding_checklists WHERE id = ? AND project_id = ? LIMIT 1`,
    [itemId, projectId]
  );
  if (!existing) return false;
  await executeProTalkQuery(
    `DELETE FROM candidate_onboarding_progress WHERE checklist_item_id = ? AND project_id = ?`,
    [itemId, projectId]
  );
  await executeProTalkQuery(
    `DELETE FROM vacancy_onboarding_checklists WHERE id = ? AND project_id = ?`,
    [itemId, projectId]
  );
  return true;
}

export const DEFAULT_CHECKLIST_TEMPLATES: Record<
  OnboardingChecklistStageKey,
  Array<{ title: string; description: string; assignee_role: OnboardingAssigneeRole; is_required: boolean }>
> = {
  preparation: [
    {
      title: "Заполнить анкету, реквизиты и загрузить сканы документов",
      description: "Проверить корректность ФИО, ИНН, паспортных данных и банковских реквизитов для договора.",
      assignee_role: "candidate",
      is_required: true,
    },
    {
      title: "Подписать договор и соглашение о конфиденциальности (NDA)",
      description: "Выбрать подходящий шаблон на вкладке «Договор», подписать и дождаться проверки руководителем.",
      assignee_role: "both",
      is_required: true,
    },
    {
      title: "Подготовить рабочие доступы (CRM, корпоративная почта, чаты)",
      description: "Выдать учётные данные в CRM, мессенджерах, IP-телефонии и базе знаний компании.",
      assignee_role: "responsible",
      is_required: true,
    },
    {
      title: "Изучить регламент работы и продукт компании",
      description: "Ознакомиться с материалами из шага обучения, прайсом, скриптами и графиком отчётности.",
      assignee_role: "candidate",
      is_required: true,
    },
  ],
  work_start: [
    {
      title: "Пройти вводный созвон с руководителем и командой",
      description: "Зафиксировать цели испытательного срока, KPI на первую неделю и формат ежедневных планёрок.",
      assignee_role: "both",
      is_required: true,
    },
    {
      title: "Проверить работу телефонии, CRM и календаря на тестовой заявке",
      description: "Убедиться, что входящие лиды и звонки корректно фиксируются и доходят уведомления.",
      assignee_role: "candidate",
      is_required: true,
    },
    {
      title: "Назначить наставника и провести первую проверку отчёта дня",
      description: "Закрепить куратора на период адаптации и разобрать итоги первых 3 рабочих дней.",
      assignee_role: "responsible",
      is_required: true,
    },
    {
      title: "Выполнить первый целевой план адаптационной недели",
      description: "Достичь стартовых нормативов активности и сдать контрольный разбор руководителю.",
      assignee_role: "candidate",
      is_required: false,
    },
  ],
  offboarding: [
    {
      title: "Передать активные сделки, клиентов и незавершённые задачи",
      description: "Внести актуальные статусы по всем клиентам в CRM и передать дела преемнику или руководителю.",
      assignee_role: "candidate",
      is_required: true,
    },
    {
      title: "Закрыть доступы к CRM, почте, телефонии и корпоративным чатам",
      description: "Отозвать токены, сменить общие пароли и исключить сотрудника из рабочих групп компании.",
      assignee_role: "responsible",
      is_required: true,
    },
    {
      title: "Вернуть оборудование, рабочие SIM-карты и материалы компании",
      description: "Подтвердить возврат корпоративной техники, ключей, баз и конфиденциальных документов.",
      assignee_role: "both",
      is_required: true,
    },
    {
      title: "Провести финальный расчёт, подписать акт и закрыть профиль в системе",
      description: "Сверить выплаты по выполненным задачам, оформить акт/соглашение о расторжении и перевести в архив.",
      assignee_role: "responsible",
      is_required: true,
    },
  ],
};

export async function seedDefaultStageChecklist(
  projectId: string,
  companyId: string,
  stage: OnboardingChecklistStageKey,
  actorId = "system"
): Promise<OnboardingChecklistItem[]> {
  await ensureOnboardingSchema();
  if (!VALID_STAGES.includes(stage)) {
    throw new Error("Некорректный этап онбординга");
  }
  const existing = await queryAllPg(
    `SELECT * FROM vacancy_onboarding_checklists WHERE project_id = ? AND stage = ? ORDER BY order_idx ASC`,
    [projectId, stage]
  );
  const existingTitles = new Set((existing || []).map((r: any) => String(r.title || "").trim().toLowerCase()));
  const defaults = DEFAULT_CHECKLIST_TEMPLATES[stage] || [];

  for (const tpl of defaults) {
    if (existingTitles.has(tpl.title.trim().toLowerCase())) continue;
    await saveChecklistItem(
      projectId,
      companyId,
      {
        stage,
        title: tpl.title,
        description: tpl.description,
        assignee_role: tpl.assignee_role,
        is_required: tpl.is_required,
      },
      undefined,
      actorId
    );
  }

  const rows = await queryAllPg(
    `SELECT * FROM vacancy_onboarding_checklists WHERE project_id = ? AND stage = ? ORDER BY order_idx ASC, created_at ASC`,
    [projectId, stage]
  );
  return (rows || []).map(mapChecklistItem);
}

export async function seedRentRopOnboardingChecklists(): Promise<void> {
  await ensureOnboardingSchema();
  for (const stage of VALID_STAGES) {
    const existing = await queryGetPg<{ cnt: number | string }>(
      `SELECT COUNT(*)::int AS cnt FROM vacancy_onboarding_checklists WHERE project_id = ? AND stage = ?`,
      [RENTROP_ROP_PROJECT_ID, stage]
    );
    if (Number(existing?.cnt || 0) === 0) {
      await seedDefaultStageChecklist(RENTROP_ROP_PROJECT_ID, RENTROP_COMPANY_ID, stage, "seed-rentrop");
    }
  }
}

export async function toggleCandidateChecklistProgress(params: {
  projectId: string;
  candidateId: string;
  checklistItemId: string;
  completed: boolean;
  actorRole: "employer" | "candidate" | "admin";
  actorId: string;
  actorName: string;
  comment?: string;
}): Promise<CandidateOnboardingProgressItem> {
  await ensureOnboardingSchema();

  const item = await queryGetPg<any>(
    `SELECT * FROM vacancy_onboarding_checklists WHERE id = ? AND project_id = ? LIMIT 1`,
    [params.checklistItemId, params.projectId]
  );
  if (!item) {
    throw new Error("Пункт чек-листа не найден для этой вакансии");
  }

  if (params.actorRole === "candidate" && String(item.assignee_role) === "responsible") {
    throw new Error("Этот пункт отмечает только ответственный за вакансию");
  }

  const cand = await queryGetPg<any>(
    `SELECT id, project_id FROM candidates WHERE id = ? LIMIT 1`,
    [params.candidateId]
  );
  if (!cand || String(cand.project_id || "") !== String(params.projectId)) {
    throw new Error("Кандидат не привязан к этой вакансии");
  }

  const existing = await queryGetPg<any>(
    `SELECT id FROM candidate_onboarding_progress WHERE candidate_id = ? AND checklist_item_id = ? LIMIT 1`,
    [params.candidateId, params.checklistItemId]
  );

  const id = existing?.id ? String(existing.id) : `pr-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const cleanComment = String(params.comment ?? "").trim().slice(0, 600);

  await executeProTalkQuery(
    `INSERT INTO candidate_onboarding_progress (
      id, project_id, candidate_id, checklist_item_id, stage, completed,
      completed_by_role, completed_by_id, completed_by_name, comment, completed_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${params.completed ? "NOW()" : "NULL"}, NOW())
    ON CONFLICT (candidate_id, checklist_item_id) DO UPDATE SET
      completed = EXCLUDED.completed,
      completed_by_role = EXCLUDED.completed_by_role,
      completed_by_id = EXCLUDED.completed_by_id,
      completed_by_name = EXCLUDED.completed_by_name,
      comment = CASE WHEN EXCLUDED.comment != '' THEN EXCLUDED.comment ELSE candidate_onboarding_progress.comment END,
      completed_at = CASE WHEN EXCLUDED.completed THEN NOW() ELSE NULL END,
      updated_at = NOW()`,
    [
      id,
      params.projectId,
      params.candidateId,
      params.checklistItemId,
      String(item.stage),
      Boolean(params.completed),
      params.actorRole,
      String(params.actorId || "").slice(0, 120),
      String(params.actorName || "").slice(0, 160),
      cleanComment,
    ]
  );

  const saved = await queryGetPg(
    `SELECT * FROM candidate_onboarding_progress WHERE candidate_id = ? AND checklist_item_id = ? LIMIT 1`,
    [params.candidateId, params.checklistItemId]
  );
  return mapProgressItem(saved);
}

export async function getCandidateOnboardingData(candidate: any) {
  await ensureOnboardingSchema();
  const projectId = String(candidate.project_id || "").trim();
  const candidateId = String(candidate.id || "").trim();
  if (!projectId || !candidateId) {
    return { project: null, stages: { preparation: [], work_start: [], offboarding: [] }, progress: [] };
  }

  const [projectRow, itemsRows, progressRows] = await Promise.all([
    queryGetPg(`SELECT id, public_id, role_name, company_id, company_name FROM projects WHERE id = ? LIMIT 1`, [
      projectId,
    ]),
    queryAllPg(
      `SELECT * FROM vacancy_onboarding_checklists WHERE project_id = ? ORDER BY stage ASC, order_idx ASC, created_at ASC`,
      [projectId]
    ),
    queryAllPg(
      `SELECT * FROM candidate_onboarding_progress WHERE project_id = ? AND candidate_id = ? ORDER BY updated_at DESC`,
      [projectId, candidateId]
    ),
  ]);

  const mappedItems = (itemsRows || []).map(mapChecklistItem);
  return {
    project: projectRow || { id: projectId },
    stages: {
      preparation: mappedItems.filter((i) => i.stage === "preparation"),
      work_start: mappedItems.filter((i) => i.stage === "work_start"),
      offboarding: mappedItems.filter((i) => i.stage === "offboarding"),
    },
    progress: (progressRows || []).map(mapProgressItem),
  };
}

export async function createVacancyOnboardingSystem(
  project: any,
  actorId = "",
  seedDefaults = true
) {
  await ensureOnboardingSchema();
  const pid = String(project.id);
  const cid = String(project.company_id || "").trim();
  const id = `obs-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

  await executeProTalkQuery(
    `INSERT INTO vacancy_onboarding_systems (id, project_id, company_id, status, created_by, created_at, updated_at)
     VALUES (?, ?, ?, 'active', ?, NOW(), NOW())
     ON CONFLICT (project_id) DO UPDATE SET
       company_id = EXCLUDED.company_id,
       status = 'active',
       updated_at = NOW()`,
    [id, pid, cid, String(actorId || "").slice(0, 120)]
  );

  if (seedDefaults) {
    for (const stage of VALID_STAGES) {
      const existing = await queryGetPg<{ cnt: number | string }>(
        `SELECT COUNT(*)::int AS cnt FROM vacancy_onboarding_checklists WHERE project_id = ? AND stage = ?`,
        [pid, stage]
      );
      if (Number(existing?.cnt || 0) === 0) {
        await seedDefaultStageChecklist(pid, cid, stage, actorId || "system");
      }
    }
  }

  const systemRow = await queryGetPg(`SELECT * FROM vacancy_onboarding_systems WHERE project_id = ? LIMIT 1`, [pid]);
  const workspace = await getProjectOnboardingWorkspace(project);
  return { system: systemRow, workspace };
}

export interface OnboardingSystemSummary {
  project_id: string;
  company_id: string;
  contracts_count: number;
  preparation_count: number;
  work_start_count: number;
  offboarding_count: number;
  candidates_count: number;
  initialized: boolean;
}

export async function getEmployerOnboardingSummaries(
  req: Request,
  rawProjectIds: string[]
): Promise<{ authorized: boolean; status: number; error?: string; data: OnboardingSystemSummary[] }> {
  await ensureOnboardingSchema();

  const isAdmin = await isAuthorizedAdminOrSysAdmin(req);
  let empKeys = new Set<string>();

  if (!isAdmin) {
    const rawAuth = String(req.headers.authorization || "");
    const bearer = rawAuth.toLowerCase().startsWith("bearer ") ? rawAuth.slice(7).trim() : "";
    const token = String(req.headers["x-employer-token"] || bearer || "").trim();
    if (!token) {
      return { authorized: false, status: 401, error: "Требуется авторизация работодателя", data: [] };
    }
    const db = await getProTalkDB();
    const employer = await resolveEmployerByToken(db, token);
    if (!employer) {
      return { authorized: false, status: 401, error: "Сессия работодателя недействительна", data: [] };
    }
    empKeys = collectEmployerIdentityKeys(employer);
  }

  const cleanIds = Array.from(new Set((rawProjectIds || []).map((x) => String(x || "").trim()).filter(Boolean))).slice(0, 200);
  if (cleanIds.length === 0) {
    return { authorized: true, status: 200, data: [] };
  }

  const placeholders = cleanIds.map(() => "?").join(",");
  const projectRows = await queryAllPg<any>(
    `SELECT id, company_id, employer_id, responsible_employer_id, responsible_employer_ids
     FROM projects WHERE id IN (${placeholders})`,
    cleanIds
  );

  let allowedProjects = projectRows || [];
  if (!isAdmin && allowedProjects.length > 0) {
    const compIds = Array.from(
      new Set(allowedProjects.map((p) => String(p.company_id || "").trim()).filter(Boolean))
    );
    const ownedCompanyIds = new Set<string>();
    const memberCompanyIds = new Set<string>();

    if (compIds.length > 0) {
      const cPlaceholders = compIds.map(() => "?").join(",");
      const comps = await queryAllPg<any>(
        `SELECT id, employer_id FROM companies WHERE id IN (${cPlaceholders})`,
        compIds
      );
      for (const c of comps || []) {
        if (empKeys.has(String(c.employer_id || "").trim())) {
          ownedCompanyIds.add(String(c.id));
        }
      }
      try {
        const members = await queryAllPg<any>(
          `SELECT company_id, employer_id, status FROM company_members WHERE company_id IN (${cPlaceholders})`,
          compIds
        );
        for (const m of members || []) {
          if (String(m.status || "active") === "active" && empKeys.has(String(m.employer_id || "").trim())) {
            memberCompanyIds.add(String(m.company_id));
          }
        }
      } catch {
        // ignore
      }
    }

    allowedProjects = allowedProjects.filter((p) => {
      const direct = [p.employer_id, p.responsible_employer_id].map((v) => String(v || "").trim()).filter(Boolean);
      if (Array.isArray(p.responsible_employer_ids)) {
        for (const idVal of p.responsible_employer_ids) {
          if (idVal) direct.push(String(idVal).trim());
        }
      } else if (typeof p.responsible_employer_ids === "string" && p.responsible_employer_ids.trim()) {
        try {
          const parsed = JSON.parse(p.responsible_employer_ids);
          if (Array.isArray(parsed)) {
            for (const idVal of parsed) if (idVal) direct.push(String(idVal).trim());
          }
        } catch {}
      }
      if (direct.some((k) => empKeys.has(k))) return true;
      const cid = String(p.company_id || "").trim();
      return cid && (ownedCompanyIds.has(cid) || memberCompanyIds.has(cid));
    });
  }

  if (allowedProjects.length === 0) {
    return { authorized: true, status: 200, data: [] };
  }

  const allowedIds = allowedProjects.map((p) => String(p.id));
  const aPlaceholders = allowedIds.map(() => "?").join(",");

  const [systemsRows, checklistCounts, contractCounts, candidateCounts] = await Promise.all([
    queryAllPg<any>(
      `SELECT project_id, company_id FROM vacancy_onboarding_systems WHERE project_id IN (${aPlaceholders})`,
      allowedIds
    ),
    queryAllPg<any>(
      `SELECT project_id, stage, COUNT(*)::int AS cnt
       FROM vacancy_onboarding_checklists
       WHERE project_id IN (${aPlaceholders})
       GROUP BY project_id, stage`,
      allowedIds
    ),
    queryAllPg<any>(
      `SELECT project_id, COUNT(*)::int AS cnt
       FROM company_contract_templates
       WHERE project_id IN (${aPlaceholders})
       GROUP BY project_id`,
      allowedIds
    ).catch(() => []),
    queryAllPg<any>(
      `SELECT project_id, COUNT(*)::int AS cnt
       FROM candidates
       WHERE project_id IN (${aPlaceholders})
       GROUP BY project_id`,
      allowedIds
    ),
  ]);

  const sysSet = new Set((systemsRows || []).map((r: any) => String(r.project_id)));
  const chkMap = new Map<string, { preparation: number; work_start: number; offboarding: number }>();
  for (const r of checklistCounts || []) {
    const pid = String(r.project_id);
    const cur = chkMap.get(pid) || { preparation: 0, work_start: 0, offboarding: 0 };
    const stg = String(r.stage) as OnboardingChecklistStageKey;
    if (stg === "preparation" || stg === "work_start" || stg === "offboarding") {
      cur[stg] = Number(r.cnt || 0);
    }
    chkMap.set(pid, cur);
  }
  const tplMap = new Map<string, number>();
  for (const r of contractCounts || []) {
    tplMap.set(String(r.project_id), Number(r.cnt || 0));
  }
  const candMap = new Map<string, number>();
  for (const r of candidateCounts || []) {
    candMap.set(String(r.project_id), Number(r.cnt || 0));
  }

  const summaries: OnboardingSystemSummary[] = [];
  for (const p of allowedProjects) {
    const pid = String(p.id);
    const contracts_count = tplMap.get(pid) || 0;
    const chks = chkMap.get(pid) || { preparation: 0, work_start: 0, offboarding: 0 };
    const hasData =
      sysSet.has(pid) ||
      contracts_count > 0 ||
      chks.preparation > 0 ||
      chks.work_start > 0 ||
      chks.offboarding > 0;
    if (!hasData) continue;

    summaries.push({
      project_id: pid,
      company_id: String(p.company_id || ""),
      contracts_count,
      preparation_count: chks.preparation,
      work_start_count: chks.work_start,
      offboarding_count: chks.offboarding,
      candidates_count: candMap.get(pid) || 0,
      initialized: true,
    });
  }

  return { authorized: true, status: 200, data: summaries };
}
