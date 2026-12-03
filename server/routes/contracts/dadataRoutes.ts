import { Router, Request, Response } from "express";
import { getProTalkDB } from "../../db";
import { formatEmployerChatId, resolveEmployerPublicId } from "../../common";
import { storeFailedAiJob } from "../../aiHelpers/common";
import { assertEmployerCompanyAccess } from "../../services/contracts/contractsDbService";
import {
  lookupOrSuggestBank,
  lookupOrSuggestParty,
  suggestAddress,
} from "../../services/dadata/dadataClient";
import { extractCompanyRequisitesWithAI } from "../../services/dadata/requisitesAiExtractor";

export const dadataRouter = Router();

const ALLOWED_PARTY_COUNTRIES = new Set(["RU", "KZ", "BY"]);

dadataRouter.post(
  "/companies/:companyId/contracts/dadata/party",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
    }
    try {
      const query = String(req.body?.query || "").trim().slice(0, 200);
      const rawCc = String(req.body?.countryCode || "RU").trim().toUpperCase();
      const countryCode = ALLOWED_PARTY_COUNTRIES.has(rawCc) ? rawCc : "RU";
      if (query.length < 2) {
        return res.json({ suggestions: [] });
      }
      const suggestions = await lookupOrSuggestParty({ query, countryCode });
      return res.json({ suggestions });
    } catch (err: any) {
      return res.status(502).json({
        error: err?.message || "Не удалось выполнить поиск реквизитов через DaData",
      });
    }
  }
);

dadataRouter.post(
  "/companies/:companyId/contracts/dadata/bank",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
    }
    try {
      const query = String(req.body?.query || "").trim().slice(0, 140);
      if (query.length < 2) {
        return res.json({ suggestions: [] });
      }
      const suggestions = await lookupOrSuggestBank({ query });
      return res.json({ suggestions });
    } catch (err: any) {
      return res.status(502).json({
        error: err?.message || "Не удалось выполнить поиск банка через DaData",
      });
    }
  }
);

dadataRouter.post(
  "/companies/:companyId/contracts/dadata/address",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
    }
    try {
      const query = String(req.body?.query || "").trim().slice(0, 200);
      if (query.length < 3) {
        return res.json({ suggestions: [] });
      }
      const suggestions = await suggestAddress({ query });
      return res.json({ suggestions });
    } catch (err: any) {
      return res.status(502).json({
        error: err?.message || "Не удалось выполнить подсказку адреса через DaData",
      });
    }
  }
);

dadataRouter.post(
  "/companies/:companyId/contracts/requisites/parse-ai",
  async (req: Request, res: Response) => {
    const access = await assertEmployerCompanyAccess(req, String(req.params.companyId));
    if (!access.authorized || !access.company) {
      return res.status(access.status).json({ error: access.error || "Доступ запрещён" });
    }
    try {
      const rawText = String(req.body?.raw_text || "").trim().slice(0, 12000);
      if (rawText.length < 6) {
        return res.status(400).json({ ok: false, error: "Вставьте текст с реквизитами компании" });
      }

      const db = await getProTalkDB();
      const resolvedEmpId = await resolveEmployerPublicId(db, {
        employerId: req.body?.employer_id || access.employer?.id || access.company.owner_employer_id || access.company.employer_id,
        employerPublicId: req.body?.employer_public_id || access.employer?.public_id,
        companyId: String(access.company.id),
      });

      const reqChatId = String(req.body?.chat_id || "").trim();
      const chatId = /^(?:demo)?\d{5,15}_RR[a-zA-Z0-9_-]+$/i.test(reqChatId)
        ? reqChatId
        : formatEmployerChatId(resolvedEmpId, "RRcompany");

      const isProMax = Boolean(req.body?.use_promax || req.body?.useProMax);
      const result = await extractCompanyRequisitesWithAI({
        rawText,
        chatId,
        employerPublicId: resolvedEmpId,
        countryCodeHint: req.body?.country_code_hint,
        useProMax: isProMax,
      });

      return res.json({
        ok: true,
        chat_id: chatId,
        requisite: result.requisite,
      });
    } catch (err: any) {
      const failedJobId = storeFailedAiJob(err, "requisites_parse_ai", req.body);
      return res.status(502).json({
        ok: false,
        job_id: failedJobId,
        error: err?.message || "Не удалось разобрать реквизиты через нейросеть. Попробуйте RR ProMax.",
        retryable: true,
      });
    }
  }
);
