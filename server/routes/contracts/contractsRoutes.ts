import crypto from "crypto";
import { Router, Request, Response } from "express";
import { getProTalkDB } from "../../db";
import { executeProTalkQuery, queryAllPg, queryGetPg } from "../../db/protalkDb";
import { candidateSessions } from "../auth/helpers";
import {
  assertEmployerCompanyAccess,
  createCompanySignatureAsset,
  deleteCompanyRequisite,
  deleteCompanySignatureAsset,
  deleteContractTemplate,
  ensureContractsSchema,
  getCandidateAvailableContracts,
  getCompanyContractsWorkspace,
  resolveCompanyByAnyId,
  saveCompanyRequisite,
  saveContractTemplate,
} from "../../services/contracts/contractsDbService";
import {
  importContractBufferToHtml,
  importContractFromGoogleDocsUrl,
} from "../../services/contracts/contractImportService";
import { resolveContractMacrosInHtml } from "../../../src/lib/contracts/contractMacros";
import { isSafeContractMediaUrl, sanitizeContractHtml } from "../../../src/lib/contracts/contractSanitizer";
import { contractsCollabRouter } from "./contractsCollabRoutes";
import { dadataRouter } from "./dadataRoutes";

export const contractsRouter = Router();
contractsRouter.use(contractsCollabRouter);
contractsRouter.use(dadataRouter);

async function resolveAuthenticatedCandidate(req: Request): Promise<any | null> {
  const candToken = String(req.headers["x-candidate-token"] || req.query.candidate_token || "").trim();
  const rawCandId = String(
    req.headers["x-candidate-id"] || req.query.candidate_id || req.body?.candidate_id || ""
  )
    .replace(/^candidate/i, "")
    .replace(/^cand/i, "")
    .trim();

  if (!candToken && !rawCandId) {
    return null;
  }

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

// 1. Рабочее пространство договоров компании (только для владельца / команды / админа)
contractsRouter.get("/companies/:companyId/contracts/workspace", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
  }
  try {
    const projectId = String(req.query.projectId || "").trim() || undefined;
    const workspace = await getCompanyContractsWorkspace(access.company, projectId);
    return res.json(workspace);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка загрузки договоров компании" });
  }
});

// 2. Реквизиты компании CRUD
contractsRouter.post("/companies/:companyId/contracts/requisites", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const item = await saveCompanyRequisite(String(access.company.id), req.body || {});
    return res.json({ success: true, requisite: item });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось сохранить реквизиты" });
  }
});

contractsRouter.put("/companies/:companyId/contracts/requisites/:reqId", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const item = await saveCompanyRequisite(String(access.company.id), req.body || {}, String(req.params.reqId));
    return res.json({ success: true, requisite: item });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось обновить реквизиты" });
  }
});

contractsRouter.delete("/companies/:companyId/contracts/requisites/:reqId", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const ok = await deleteCompanyRequisite(String(access.company.id), String(req.params.reqId));
    if (!ok) return res.status(404).json({ error: "Реквизиты не найдены" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка удаления реквизитов" });
  }
});

// 3. Библиотека подписей и печатей компании (PNG с альфа-прозрачностью)
contractsRouter.post("/companies/:companyId/contracts/signatures", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const asset = await createCompanySignatureAsset(String(access.company.id), req.body || {});
    return res.json({ success: true, signature: asset });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось сохранить подпись/печать" });
  }
});

contractsRouter.delete("/companies/:companyId/contracts/signatures/:sigId", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const ok = await deleteCompanySignatureAsset(String(access.company.id), String(req.params.sigId));
    if (!ok) return res.status(404).json({ error: "Элемент не найден" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка удаления" });
  }
});

// 4. Шаблоны договоров CRUD
contractsRouter.post("/companies/:companyId/contracts/templates", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const template = await saveContractTemplate(String(access.company.id), req.body || {});
    return res.json({ success: true, template });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось создать шаблон договора" });
  }
});

contractsRouter.put("/companies/:companyId/contracts/templates/:tplId", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const template = await saveContractTemplate(
      String(access.company.id),
      req.body || {},
      String(req.params.tplId)
    );
    return res.json({ success: true, template });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Не удалось сохранить шаблон договора" });
  }
});

contractsRouter.delete("/companies/:companyId/contracts/templates/:tplId", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const ok = await deleteContractTemplate(String(access.company.id), String(req.params.tplId));
    if (!ok) return res.status(404).json({ error: "Шаблон не найден" });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка удаления шаблона" });
  }
});

async function registerExtractedSignatures(companyId: string, assets?: any[]) {
  if (!Array.isArray(assets) || assets.length === 0) return [];
  const existing = await queryAllPg<{ image_url: string }>(
    `SELECT image_url FROM company_contract_signatures WHERE company_id = ?`,
    [companyId]
  ).catch(() => []);
  const seen = new Set((existing || []).map((r) => String(r.image_url || "").trim()));
  const saved: any[] = [];
  for (const a of assets) {
    if (!a?.url || seen.has(a.url)) continue;
    try {
      const sig = await createCompanySignatureAsset(companyId, {
        kind: a.kind || "logo",
        title: a.title || "Графика из файла",
        image_url: a.url,
      });
      seen.add(a.url);
      saved.push(sig);
    } catch {
      // ignore non-critical asset error
    }
  }
  return saved;
}

// 5. Импорт .doc / .docx / .txt и Google Docs по ссылке
contractsRouter.post("/companies/:companyId/contracts/import-file", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const { base64, filename } = req.body || {};
    if (!base64 || !filename) {
      return res.status(400).json({ error: "Передайте содержимое файла и его имя" });
    }
    const cleanB64 = String(base64).includes(",") ? String(base64).split(",")[1] : String(base64);
    const buffer = Buffer.from(cleanB64, "base64");
    const ownerId = String(access.employer?.public_id || access.employer?.id || "");
    const result = await importContractBufferToHtml(buffer, String(filename), { ownerId });
    const savedSignatures = await registerExtractedSignatures(String(access.company.id), result.extractedAssets);
    return res.json({ success: true, ...result, savedSignatures });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Ошибка импорта файла" });
  }
});

contractsRouter.post("/companies/:companyId/contracts/import-gdocs", async (req: Request, res: Response) => {
  const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
  if (!access.authorized || !access.company) {
    return res.status(access.status).json({ error: access.error });
  }
  try {
    const { url } = req.body || {};
    const ownerId = String(access.employer?.public_id || access.employer?.id || "");
    const result = await importContractFromGoogleDocsUrl(String(url || ""), { ownerId });
    const savedSignatures = await registerExtractedSignatures(String(access.company.id), result.extractedAssets);
    return res.json({ success: true, ...result, savedSignatures });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Ошибка импорта из Google Документов" });
  }
});

// 6. Обновление статуса подписанного договора кандидата в CRM
contractsRouter.put(
  "/companies/:companyId/contracts/signed/:contractId/status",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      await ensureContractsSchema();
      const status = ["pending", "signed_by_candidate", "verified", "needs_revision"].includes(
        String(req.body?.status)
      )
        ? String(req.body.status)
        : "verified";
      const comment = String(req.body?.employer_comment || "").trim().slice(0, 500);
      await executeProTalkQuery(
        `UPDATE candidate_contracts SET status = ?, employer_comment = ?, updated_at = NOW() WHERE id = ? AND company_id = ?`,
        [status, comment, String(req.params.contractId), String(access.company.id)]
      );
      const updated = await queryGetPg(`SELECT * FROM candidate_contracts WHERE id = ? LIMIT 1`, [
        String(req.params.contractId),
      ]);
      return res.json({ success: true, contract: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка обновления статуса договора" });
    }
  }
);

// 7. Кандидат: доступные договоры для компании на этапе «Сертификат готов»
contractsRouter.get("/candidate/contracts/available", async (req: Request, res: Response) => {
  try {
    const cand = await resolveAuthenticatedCandidate(req);
    if (!cand) {
      return res.status(401).json({ error: "Требуется авторизация кандидата" });
    }

    const requestedCompanyId = String(req.query.companyId || "").trim();
    let company = requestedCompanyId ? await resolveCompanyByAnyId(requestedCompanyId) : null;

    if (!company && cand.project_id) {
      const proj = await queryGetPg<any>(
        `SELECT company_id FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [String(cand.project_id), String(cand.project_id)]
      );
      if (proj?.company_id) company = await resolveCompanyByAnyId(String(proj.company_id));
    }

    if (!company) {
      return res.json({ templates: [], requisites: [], signedContracts: [] });
    }

    const projectId = String(cand.project_id || req.query.projectId || "").trim() || undefined;
    const data = await getCandidateAvailableContracts(String(company.id), String(cand.id), projectId);
    return res.json({
      company: {
        id: company.id,
        name: company.name,
        logo_url: company.logo_url,
      },
      ...data,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка загрузки договоров кандидата" });
  }
});

// 8. Кандидат: подписание выбранного договора на этапе «Сертификат готов»
contractsRouter.post("/candidate/contracts/sign", async (req: Request, res: Response) => {
  try {
    const cand = await resolveAuthenticatedCandidate(req);
    if (!cand) {
      return res.status(401).json({ error: "Требуется авторизация кандидата" });
    }
    await ensureContractsSchema();

    const { template_id, filled_fields, candidate_signature_url, pdf_url, rendered_html } = req.body || {};
    if (!template_id) {
      return res.status(400).json({ error: "Не выбран тип договора" });
    }

    const tpl = await queryGetPg<any>(
      `SELECT * FROM company_contract_templates WHERE id = ? AND status = 'active' AND available_for_candidates = TRUE LIMIT 1`,
      [String(template_id)]
    );
    if (!tpl) {
      return res.status(404).json({ error: "Выбранный шаблон договора не найден или недоступен" });
    }

    const company = await resolveCompanyByAnyId(String(tpl.company_id));
    if (!company) {
      return res.status(404).json({ error: "Компания договора не найдена" });
    }

    // Проверяем, что кандидат относится к проекту этой компании
    if (cand.project_id) {
      const proj = await queryGetPg<any>(
        `SELECT * FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [String(cand.project_id), String(cand.project_id)]
      );
      if (proj && String(proj.company_id || "") !== String(company.id)) {
        const projCo = await resolveCompanyByAnyId(String(proj.company_id || ""));
        if (!projCo || String(projCo.id) !== String(company.id)) {
          return res.status(403).json({ error: "Договор не относится к вашей компании" });
        }
      }
    }

    const sigUrl = String(candidate_signature_url || "").trim();
    if (!isSafeContractMediaUrl(sigUrl)) {
      return res.status(400).json({ error: "Добавьте графическую подпись в формате PNG" });
    }

    const cleanPdfUrl = isSafeContractMediaUrl(pdf_url) ? String(pdf_url).trim() : "";
    const requisite = tpl.requisite_id
      ? await queryGetPg<any>(`SELECT * FROM company_requisites WHERE id = ? LIMIT 1`, [String(tpl.requisite_id)])
      : await queryGetPg<any>(
          `SELECT * FROM company_requisites WHERE company_id = ? ORDER BY is_default DESC, created_at ASC LIMIT 1`,
          [String(company.id)]
        );

    const project = cand.project_id
      ? await queryGetPg<any>(`SELECT * FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`, [
          String(cand.project_id),
          String(cand.project_id),
        ])
      : null;

    const cleanFields: Record<string, string> = {};
    if (filled_fields && typeof filled_fields === "object") {
      for (const [k, v] of Object.entries(filled_fields)) {
        if (/^[a-z0-9_]{1,50}$/i.test(k)) {
          cleanFields[k] = String(v ?? "").trim().slice(0, 500);
        }
      }
    }

    const existingCountRow = await queryGetPg<{ cnt: string | number }>(
      `SELECT COUNT(*)::int AS cnt FROM candidate_contracts WHERE company_id = ?`,
      [String(company.id)]
    );
    const seq = Number(existingCountRow?.cnt || 0) + 1;
    const contractNumber = `ДОГ-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;

    const serverRenderedHtml = sanitizeContractHtml(
      resolveContractMacrosInHtml(String(tpl.content_html || rendered_html || ""), {
        requisite,
        company,
        candidate: cand,
        candidateExtra: cleanFields,
        vacancy: project,
        contractNumber,
        candidateSignatureUrl: sigUrl,
        useSampleFallback: false,
      })
    );

    const docHash = crypto.createHash("sha256").update(serverRenderedHtml + sigUrl).digest("hex");
    const signMeta = {
      signedAtIso: new Date().toISOString(),
      candidatePublicId: cand.public_id || null,
      ip: req.headers["x-forwarded-for"] || req.socket.remoteAddress || "",
      userAgent: String(req.headers["user-agent"] || "").slice(0, 200),
      docSha256: docHash,
    };

    const id = `cc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    await executeProTalkQuery(
      `INSERT INTO candidate_contracts (
        id, contract_number, company_id, project_id, candidate_id, template_id,
        template_version, contract_type, template_title, filled_fields_json,
        rendered_html, candidate_signature_url, pdf_url, status, signed_at, sign_meta_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'signed_by_candidate', NOW(), ?, NOW(), NOW())`,
      [
        id,
        contractNumber,
        String(company.id),
        cand.project_id ? String(cand.project_id) : null,
        String(cand.id),
        String(tpl.id),
        Number(tpl.version || 1),
        String(tpl.contract_type || "gph"),
        String(tpl.title || "Договор"),
        JSON.stringify(cleanFields),
        serverRenderedHtml,
        sigUrl,
        cleanPdfUrl,
        JSON.stringify(signMeta),
      ]
    );

    const created = await queryGetPg(`SELECT * FROM candidate_contracts WHERE id = ? LIMIT 1`, [id]);
    return res.json({ success: true, contract: created });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка при подписании договора" });
  }
});

// 9. CRM: список договоров конкретного кандидата (для работодателя / самого кандидата)
contractsRouter.get("/candidate/:candidateId/contracts", async (req: Request, res: Response) => {
  try {
    await ensureContractsSchema();
    const rawId = String(req.params.candidateId || "").trim();
    const cand = await queryGetPg<any>(
      `SELECT * FROM candidates WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
      [rawId, rawId]
    );
    if (!cand) {
      return res.status(404).json({ error: "Кандидат не найден" });
    }

    let companyId = "";
    if (cand.project_id) {
      const proj = await queryGetPg<any>(
        `SELECT company_id FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [String(cand.project_id), String(cand.project_id)]
      );
      if (proj?.company_id) {
        const co = await resolveCompanyByAnyId(String(proj.company_id));
        if (co) companyId = String(co.id);
      }
    }

    // Проверка доступа: либо работодатель компании, либо сам кандидат
    let hasAccess = false;
    if (companyId) {
      const empCheck = await assertEmployerCompanyAccess(req, companyId);
      if (empCheck.authorized) hasAccess = true;
    }
    if (!hasAccess) {
      const selfCand = await resolveAuthenticatedCandidate(req);
      if (selfCand && String(selfCand.id) === String(cand.id)) {
        hasAccess = true;
      }
    }
    if (!hasAccess) {
      return res.status(401).json({ error: "Нет доступа к договорам кандидата" });
    }

    const rows = await queryAllPg(
      `SELECT * FROM candidate_contracts WHERE candidate_id = ? ORDER BY signed_at DESC NULLS LAST, created_at DESC`,
      [String(cand.id)]
    );
    return res.json({ contracts: rows || [] });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Ошибка загрузки договоров кандидата" });
  }
});
