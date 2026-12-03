import { Router, Request, Response } from "express";
import { queryAllPg, queryGetPg } from "../../db/protalkDb";
import {
  assertEmployerCompanyAccess,
  createContractComment,
  createContractVersionSnapshot,
  deleteContractComment,
  listContractComments,
  listContractVersions,
  saveContractTemplate,
  updateContractCommentStatus,
} from "../../services/contracts/contractsDbService";
import { getRoomOnlineUsers } from "../../services/contracts/contractCollabWs";

export const contractsCollabRouter = Router();

// 1. История версий договора и откат
contractsCollabRouter.get(
  "/companies/:companyId/contracts/templates/:tplId/versions",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const versions = await listContractVersions(String(access.company.id), String(req.params.tplId));
      return res.json({ versions: versions || [] });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка загрузки истории версий" });
    }
  }
);

contractsCollabRouter.post(
  "/companies/:companyId/contracts/templates/:tplId/versions",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const tpl = await queryGetPg<any>(
        `SELECT * FROM company_contract_templates WHERE id = ? AND company_id = ? LIMIT 1`,
        [String(req.params.tplId), String(access.company.id)]
      );
      if (!tpl) return res.status(404).json({ error: "Шаблон не найден" });
      const authorName =
        String(
          access.employer?.contact_name ||
            access.employer?.name ||
            access.employer?.company_name ||
            "Работодатель"
        ).trim();
      const snapshot = await createContractVersionSnapshot({
        companyId: String(access.company.id),
        templateId: String(tpl.id),
        version: Number(tpl.version || 1),
        authorId: String(access.employer?.id || ""),
        authorName,
        note: String(req.body?.note || "Ручной снимок версии"),
        contentHtml: String(req.body?.content_html || tpl.content_html || ""),
        canvasJson: String(req.body?.canvas_json || "[]"),
        headerHtml: String(req.body?.header_html ?? tpl.header_html ?? ""),
        footerHtml: String(req.body?.footer_html ?? tpl.footer_html ?? ""),
      });
      return res.json({ success: true, version: snapshot });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка создания снимка версии" });
    }
  }
);

contractsCollabRouter.post(
  "/companies/:companyId/contracts/templates/:tplId/versions/:verId/restore",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const ver = await queryGetPg<any>(
        `SELECT * FROM contract_versions WHERE id = ? AND company_id = ? AND template_id = ? LIMIT 1`,
        [String(req.params.verId), String(access.company.id), String(req.params.tplId)]
      );
      if (!ver) return res.status(404).json({ error: "Версия не найдена" });
      const tpl = await queryGetPg<any>(
        `SELECT * FROM company_contract_templates WHERE id = ? AND company_id = ? LIMIT 1`,
        [String(req.params.tplId), String(access.company.id)]
      );
      if (!tpl) return res.status(404).json({ error: "Шаблон не найден" });
      const authorName =
        String(
          access.employer?.contact_name ||
            access.employer?.name ||
            access.employer?.company_name ||
            "Работодатель"
        ).trim();

      const updated = await saveContractTemplate(
        String(access.company.id),
        {
          title: tpl.title,
          contract_type: tpl.contract_type,
          requisite_id: tpl.requisite_id,
          description: tpl.description,
          content_json: "",
          content_html: ver.content_html,
          header_html: ver.header_html,
          footer_html: ver.footer_html,
          page_settings_json: tpl.page_settings_json,
          available_for_candidates: tpl.available_for_candidates,
          require_on_certificate: tpl.require_on_certificate,
          status: tpl.status,
          author_id: String(access.employer?.id || ""),
          author_name: authorName,
          version_note: `Восстановлено из версии v${ver.version}`,
          canvas_json: ver.canvas_json || "[]",
        },
        String(tpl.id)
      );
      return res.json({ success: true, template: updated, restoredVersion: ver });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка восстановления версии" });
    }
  }
);

// 2. Командные комментарии к договору
contractsCollabRouter.get(
  "/companies/:companyId/contracts/templates/:tplId/comments",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const comments = await listContractComments(String(access.company.id), String(req.params.tplId));
      return res.json({ comments: comments || [] });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка загрузки комментариев" });
    }
  }
);

contractsCollabRouter.post(
  "/companies/:companyId/contracts/templates/:tplId/comments",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const text = String(req.body?.text || "").trim();
      if (!text) return res.status(400).json({ error: "Введите текст комментария" });
      const authorName =
        String(
          access.employer?.contact_name ||
            access.employer?.name ||
            access.employer?.company_name ||
            "Участник команды"
        ).trim();
      const comment = await createContractComment({
        companyId: String(access.company.id),
        templateId: String(req.params.tplId),
        authorId: String(access.employer?.id || ""),
        authorName,
        quote: String(req.body?.quote || ""),
        text,
        anchorX: Number(req.body?.anchor_x || 0),
        anchorY: Number(req.body?.anchor_y || 0),
      });
      return res.json({ success: true, comment });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка создания комментария" });
    }
  }
);

contractsCollabRouter.patch(
  "/companies/:companyId/contracts/comments/:commentId",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const status = req.body?.status === "resolved" ? "resolved" : "open";
      const updated = await updateContractCommentStatus(
        String(access.company.id),
        String(req.params.commentId),
        status
      );
      return res.json({ success: true, comment: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка обновления комментария" });
    }
  }
);

contractsCollabRouter.delete(
  "/companies/:companyId/contracts/comments/:commentId",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      await deleteContractComment(String(access.company.id), String(req.params.commentId));
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка удаления комментария" });
    }
  }
);

// 3. Команда компании + статус онлайн в текущем договоре
contractsCollabRouter.get(
  "/companies/:companyId/contracts/team-presence",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error });
    }
    try {
      const cid = String(access.company.id);
      const templateId = String(req.query.templateId || "new");
      const ownerId = access.company.owner_employer_id || access.company.employer_id || "";
      const online = getRoomOnlineUsers(cid, templateId);
      const onlineIds = new Set(online.map((u) => String(u.employerId)));

      const members =
        (await queryAllPg<any>(
          `SELECT cm.id, cm.employer_id, cm.role, cm.status, cm.permissions_json,
                  e.name, e.contact_name, e.company_name, COALESCE(e.avatar_url, '') AS avatar_url,
                  e.public_id AS employer_public_id
           FROM company_members cm
           LEFT JOIN employers e ON (cm.employer_id = e.id OR cm.employer_id = CAST(e.public_id AS TEXT))
           WHERE cm.company_id = ? AND cm.status != 'revoked'
           ORDER BY cm.created_at ASC`,
          [cid]
        )) || [];

      const ownerRow = ownerId
        ? await queryGetPg<any>(
            `SELECT id, public_id, name, contact_name, company_name, COALESCE(avatar_url, '') AS avatar_url
             FROM employers WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
            [String(ownerId), String(ownerId)]
          )
        : null;

      const team: any[] = [];
      if (ownerRow) {
        team.push({
          employerId: String(ownerRow.id),
          name: ownerRow.contact_name || ownerRow.name || ownerRow.company_name || "Владелец компании",
          role: "owner",
          avatarUrl: ownerRow.avatar_url || "",
          online: onlineIds.has(String(ownerRow.id)),
        });
      }
      for (const m of members) {
        const eid = String(m.employer_id || "");
        if (!eid || team.some((t) => t.employerId === eid)) continue;
        team.push({
          employerId: eid,
          name: m.contact_name || m.name || m.company_name || "Сотрудник",
          role: m.role || "member",
          avatarUrl: m.avatar_url || "",
          online: onlineIds.has(eid),
        });
      }

      return res.json({ team, online });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Ошибка загрузки команды компании" });
    }
  }
);
