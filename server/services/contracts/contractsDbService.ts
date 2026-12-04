import crypto from "crypto";
import { Request } from "express";
import { getProTalkDB } from "../../db";
import { executeProTalkQuery, queryAllPg, queryGetPg } from "../../db/protalkDb";
import { resolveEmployerByToken } from "../../routes/auth/helpers";
import { isAuthorizedAdminOrSysAdmin } from "../../routes/admin/authAndTelegram";
import {
  CompanyRequisite,
  ContractSignatureAsset,
  ContractTemplate,
  ContractTypeKey,
  DEFAULT_CONTRACT_PAGE_SETTINGS,
} from "../../../src/lib/contracts/contractMacros";
import { isSafeContractMediaUrl, sanitizeContractHtml } from "../../../src/lib/contracts/contractSanitizer";

let ensurePromise: Promise<void> | null = null;

export async function ensureContractsSchema(): Promise<void> {
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS company_requisites (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        title TEXT NOT NULL,
        country_code TEXT DEFAULT 'RU',
        country_name TEXT DEFAULT 'Россия',
        legal_form TEXT DEFAULT 'ООО',
        full_name TEXT DEFAULT '',
        short_name TEXT DEFAULT '',
        inn TEXT DEFAULT '',
        kpp TEXT DEFAULT '',
        ogrn TEXT DEFAULT '',
        tax_id_label TEXT DEFAULT '',
        reg_id_label TEXT DEFAULT '',
        kpp_label TEXT DEFAULT '',
        legal_address TEXT DEFAULT '',
        actual_address TEXT DEFAULT '',
        bank_name TEXT DEFAULT '',
        bik TEXT DEFAULT '',
        bank_swift TEXT DEFAULT '',
        bank_iban TEXT DEFAULT '',
        corr_account TEXT DEFAULT '',
        checking_account TEXT DEFAULT '',
        currency TEXT DEFAULT 'RUB',
        signer_fio TEXT DEFAULT '',
        signer_position TEXT DEFAULT 'Генеральный директор',
        authority_type TEXT DEFAULT 'charter',
        poa_number TEXT DEFAULT '',
        poa_date TEXT DEFAULT '',
        acting_basis TEXT DEFAULT 'Устав',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        website TEXT DEFAULT '',
        seal_url TEXT DEFAULT '',
        signature_url TEXT DEFAULT '',
        logo_url TEXT DEFAULT '',
        extra_requisites_json TEXT DEFAULT '{}',
        is_default BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    const reqAlterCols = [
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS country_code TEXT DEFAULT 'RU'`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS country_name TEXT DEFAULT 'Россия'`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS tax_id_label TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS reg_id_label TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS kpp_label TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS bank_swift TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS bank_iban TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'RUB'`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS authority_type TEXT DEFAULT 'charter'`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS poa_number TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS poa_date TEXT DEFAULT ''`,
      `ALTER TABLE company_requisites ADD COLUMN IF NOT EXISTS extra_requisites_json TEXT DEFAULT '{}'`,
    ];
    for (const alterSql of reqAlterCols) {
      await executeProTalkQuery(alterSql);
    }

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS company_contract_signatures (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'signature',
        title TEXT NOT NULL,
        image_url TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS company_contract_templates (
        id TEXT PRIMARY KEY,
        public_id TEXT NOT NULL,
        company_id TEXT NOT NULL,
        project_id TEXT DEFAULT NULL,
        requisite_id TEXT,
        contract_type TEXT NOT NULL DEFAULT 'gph',
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        content_json TEXT DEFAULT '',
        content_html TEXT DEFAULT '',
        header_html TEXT DEFAULT '',
        footer_html TEXT DEFAULT '',
        page_settings_json TEXT DEFAULT '',
        available_for_candidates BOOLEAN DEFAULT TRUE,
        require_on_certificate BOOLEAN DEFAULT FALSE,
        status TEXT DEFAULT 'active',
        version INTEGER DEFAULT 1,
        last_pdf_url TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await executeProTalkQuery(
      `ALTER TABLE company_contract_templates ADD COLUMN IF NOT EXISTS project_id TEXT DEFAULT NULL`
    );

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS candidate_contracts (
        id TEXT PRIMARY KEY,
        contract_number TEXT NOT NULL,
        company_id TEXT NOT NULL,
        project_id TEXT,
        candidate_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        template_version INTEGER DEFAULT 1,
        contract_type TEXT NOT NULL DEFAULT 'gph',
        template_title TEXT DEFAULT '',
        filled_fields_json TEXT DEFAULT '{}',
        rendered_html TEXT DEFAULT '',
        candidate_signature_url TEXT DEFAULT '',
        pdf_url TEXT DEFAULT '',
        status TEXT DEFAULT 'signed_by_candidate',
        employer_comment TEXT DEFAULT '',
        signed_at TIMESTAMPTZ DEFAULT NOW(),
        sign_meta_json TEXT DEFAULT '{}',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS contract_collab_state (
        room_key TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        yjs_update_b64 TEXT DEFAULT '',
        canvas_json TEXT DEFAULT '[]',
        updated_by TEXT DEFAULT '',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS contract_versions (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        author_id TEXT DEFAULT '',
        author_name TEXT DEFAULT '',
        note TEXT DEFAULT '',
        content_html TEXT DEFAULT '',
        canvas_json TEXT DEFAULT '[]',
        header_html TEXT DEFAULT '',
        footer_html TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await executeProTalkQuery(`
      CREATE TABLE IF NOT EXISTS contract_comments (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        author_id TEXT DEFAULT '',
        author_name TEXT DEFAULT '',
        quote TEXT DEFAULT '',
        text TEXT NOT NULL,
        anchor_x REAL DEFAULT 0,
        anchor_y REAL DEFAULT 0,
        status TEXT DEFAULT 'open',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
  })().catch((err) => {
    ensurePromise = null;
    throw err;
  });
  return ensurePromise;
}

export async function resolveCompanyByAnyId(companyIdParam: string): Promise<any | null> {
  const raw = String(companyIdParam || "").trim();
  if (!raw) return null;
  const cleanDigits = raw.replace(/^com-?/i, "").trim();
  return queryGetPg(
    `SELECT * FROM companies
     WHERE id = ?
        OR CAST(public_id AS TEXT) = ?
        OR CAST(public_id AS TEXT) = ?
        OR slug = ?
     LIMIT 1`,
    [raw, raw, cleanDigits, raw]
  );
}

export async function assertEmployerCompanyAccess(
  req: Request,
  companyIdParam: string
): Promise<{ authorized: boolean; company: any | null; employer: any | null; status: number; error?: string }> {
  const rawAuth = String(req.headers.authorization || "");
  const bearer = rawAuth.toLowerCase().startsWith("bearer ") ? rawAuth.slice(7).trim() : "";
  const token = String(req.headers["x-employer-token"] || bearer || "").trim();
  const hasAdminPwd = Boolean(req.headers["x-admin-password"] || req.query.pwd);

  if (!token && !hasAdminPwd) {
    return { authorized: false, company: null, employer: null, status: 401, error: "Требуется авторизация работодателя" };
  }

  const company = await resolveCompanyByAnyId(companyIdParam);
  if (!company) {
    return { authorized: false, company: null, employer: null, status: 404, error: "Компания не найдена" };
  }

  if (await isAuthorizedAdminOrSysAdmin(req)) {
    return { authorized: true, company, employer: { id: "admin", role: "admin" }, status: 200 };
  }

  if (!token) {
    return { authorized: false, company, employer: null, status: 401, error: "Требуется авторизация работодателя" };
  }

  const db = await getProTalkDB();
  const employer = await resolveEmployerByToken(db, token);
  if (!employer) {
    return { authorized: false, company, employer: null, status: 401, error: "Сессия работодателя недействительна" };
  }

  const empKeys = new Set<string>();
  [employer.id, employer.public_id, employer.user_id].forEach((v) => {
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

  const compOwnerKeys = [company.employer_id, company.owner_employer_id]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  if (compOwnerKeys.some((k) => empKeys.has(k))) {
    return { authorized: true, company, employer, status: 200 };
  }

  try {
    const members = await queryAllPg(
      `SELECT employer_id, status FROM company_members WHERE company_id = ?`,
      [String(company.id)]
    );
    const isMember = (members || []).some(
      (m: any) =>
        String(m.status || "active") === "active" &&
        empKeys.has(String(m.employer_id || "").trim())
    );
    if (isMember) {
      return { authorized: true, company, employer, status: 200 };
    }
  } catch {
    // ignore missing company_members edge cases
  }

  return { authorized: false, company, employer, status: 403, error: "Нет доступа к этой компании" };
}

export async function verifyEmployerCompanyWsAccess(
  companyIdParam: string,
  token: string
): Promise<{ authorized: boolean; company: any | null; employer: any | null; displayName: string; role: string }> {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) {
    return { authorized: false, company: null, employer: null, displayName: "", role: "" };
  }
  const company = await resolveCompanyByAnyId(companyIdParam);
  if (!company) {
    return { authorized: false, company: null, employer: null, displayName: "", role: "" };
  }

  // Check admin session token if applicable via fake req object
  const fakeReq: any = {
    headers: { authorization: `Bearer ${cleanToken}`, "x-employer-token": cleanToken },
    cookies: {},
    query: {},
  };
  if (await isAuthorizedAdminOrSysAdmin(fakeReq)) {
    return { authorized: true, company, employer: { id: "admin", role: "admin" }, displayName: "Администратор", role: "admin" };
  }

  const db = await getProTalkDB();
  const employer = await resolveEmployerByToken(db, cleanToken);
  if (!employer) {
    return { authorized: false, company, employer: null, displayName: "", role: "" };
  }

  const displayName = String(
    employer.contact_name || employer.name || employer.company_name || `Работодатель #${employer.public_id || employer.id}`
  ).trim();

  const empKeys = new Set<string>();
  [employer.id, employer.public_id, employer.user_id].forEach((v) => {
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

  const compOwnerKeys = [company.employer_id, company.owner_employer_id]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  if (compOwnerKeys.some((k) => empKeys.has(k))) {
    return { authorized: true, company, employer, displayName, role: "owner" };
  }

  try {
    const members = await queryAllPg(
      `SELECT employer_id, role, status FROM company_members WHERE company_id = ?`,
      [String(company.id)]
    );
    const matched = (members || []).find(
      (m: any) => String(m.status || "active") === "active" && empKeys.has(String(m.employer_id || "").trim())
    );
    if (matched) {
      return { authorized: true, company, employer, displayName, role: String(matched.role || "member") };
    }
  } catch {
    // ignore
  }

  return { authorized: false, company, employer, displayName, role: "" };
}

function mapBool(v: any, fallback = false): boolean {
  if (v === undefined || v === null) return fallback;
  return v === true || v === 1 || v === "1" || v === "true";
}

function mapRequisite(r: any): CompanyRequisite {
  return {
    id: String(r.id),
    company_id: String(r.company_id),
    title: String(r.title || "Основные реквизиты"),
    country_code: String(r.country_code || "RU"),
    country_name: String(r.country_name || "Россия"),
    legal_form: String(r.legal_form || "ООО"),
    full_name: String(r.full_name || ""),
    short_name: String(r.short_name || ""),
    inn: String(r.inn || ""),
    kpp: String(r.kpp || ""),
    ogrn: String(r.ogrn || ""),
    tax_id_label: String(r.tax_id_label || ""),
    reg_id_label: String(r.reg_id_label || ""),
    kpp_label: String(r.kpp_label || ""),
    legal_address: String(r.legal_address || ""),
    actual_address: String(r.actual_address || ""),
    bank_name: String(r.bank_name || ""),
    bik: String(r.bik || ""),
    bank_swift: String(r.bank_swift || ""),
    bank_iban: String(r.bank_iban || ""),
    corr_account: String(r.corr_account || ""),
    checking_account: String(r.checking_account || ""),
    currency: String(r.currency || "RUB"),
    signer_fio: String(r.signer_fio || ""),
    signer_position: String(r.signer_position || ""),
    authority_type: String(r.authority_type || "charter"),
    poa_number: String(r.poa_number || ""),
    poa_date: String(r.poa_date || ""),
    acting_basis: String(r.acting_basis || "Устав"),
    phone: String(r.phone || ""),
    email: String(r.email || ""),
    website: String(r.website || ""),
    seal_url: String(r.seal_url || ""),
    signature_url: String(r.signature_url || ""),
    logo_url: String(r.logo_url || ""),
    extra_requisites_json: String(r.extra_requisites_json || "{}"),
    is_default: mapBool(r.is_default, false),
  };
}

function mapTemplate(r: any): ContractTemplate {
  return {
    id: String(r.id),
    public_id: String(r.public_id || r.id),
    company_id: String(r.company_id),
    project_id: r.project_id ? String(r.project_id) : null,
    requisite_id: r.requisite_id ? String(r.requisite_id) : null,
    contract_type: (String(r.contract_type || "gph") as ContractTypeKey),
    title: String(r.title || "Новый договор"),
    description: String(r.description || ""),
    content_json: String(r.content_json || ""),
    content_html: String(r.content_html || ""),
    header_html: String(r.header_html || ""),
    footer_html: String(r.footer_html || ""),
    page_settings_json: String(r.page_settings_json || JSON.stringify(DEFAULT_CONTRACT_PAGE_SETTINGS)),
    available_for_candidates: mapBool(r.available_for_candidates, true),
    require_on_certificate: mapBool(r.require_on_certificate, false),
    status: (String(r.status || "active") as any),
    version: Number(r.version || 1) || 1,
    last_pdf_url: String(r.last_pdf_url || ""),
    created_at: r.created_at ? String(r.created_at) : undefined,
    updated_at: r.updated_at ? String(r.updated_at) : undefined,
  };
}

function mapSignatureAsset(r: any): ContractSignatureAsset {
  return {
    id: String(r.id),
    company_id: String(r.company_id),
    kind: (String(r.kind || "signature") as any),
    title: String(r.title || "Подпись"),
    image_url: String(r.image_url || ""),
    created_at: r.created_at ? String(r.created_at) : undefined,
  };
}

export async function getCompanyContractsWorkspace(company: any, projectId?: string) {
  await ensureContractsSchema();
  const cid = String(company.id);
  const pid = String(projectId || "").trim();

  const [reqs, tpls, sigs, signed] = await Promise.all([
    queryAllPg(`SELECT * FROM company_requisites WHERE company_id = ? ORDER BY is_default DESC, created_at ASC`, [cid]),
    pid
      ? queryAllPg(
          `SELECT * FROM company_contract_templates WHERE company_id = ? AND project_id = ? ORDER BY updated_at DESC, created_at DESC`,
          [cid, pid]
        )
      : queryAllPg(
          `SELECT * FROM company_contract_templates WHERE company_id = ? ORDER BY updated_at DESC, created_at DESC`,
          [cid]
        ),
    queryAllPg(`SELECT * FROM company_contract_signatures WHERE company_id = ? ORDER BY created_at DESC`, [cid]),
    pid
      ? queryAllPg(
          `SELECT cc.*, c.full_name AS candidate_full_name, c.email AS candidate_email, c.phone AS candidate_phone, c.public_id AS candidate_public_id
           FROM candidate_contracts cc
           LEFT JOIN candidates c ON c.id = cc.candidate_id
           WHERE cc.company_id = ? AND (cc.project_id = ? OR c.project_id = ?)
           ORDER BY cc.signed_at DESC NULLS LAST, cc.created_at DESC`,
          [cid, pid, pid]
        )
      : queryAllPg(
          `SELECT cc.*, c.full_name AS candidate_full_name, c.email AS candidate_email, c.phone AS candidate_phone, c.public_id AS candidate_public_id
           FROM candidate_contracts cc
           LEFT JOIN candidates c ON c.id = cc.candidate_id
           WHERE cc.company_id = ?
           ORDER BY cc.signed_at DESC NULLS LAST, cc.created_at DESC`,
          [cid]
        ),
  ]);

  return {
    company: {
      id: cid,
      public_id: company.public_id,
      name: company.name,
      slug: company.slug,
      logo_url: company.logo_url,
    },
    requisites: (reqs || []).map(mapRequisite),
    templates: (tpls || []).map(mapTemplate),
    signatures: (sigs || []).map(mapSignatureAsset),
    signedContracts: signed || [],
  };
}

export async function saveCompanyRequisite(companyId: string, body: any, reqId?: string): Promise<CompanyRequisite> {
  await ensureContractsSchema();
  const id = reqId || `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const isDefault = Boolean(body.is_default);

  if (isDefault) {
    await executeProTalkQuery(`UPDATE company_requisites SET is_default = FALSE WHERE company_id = ?`, [companyId]);
  }

  const cleanUrl = (u: any) => (isSafeContractMediaUrl(u) ? String(u).trim() : "");
  const extraJsonStr =
    typeof body.extra_requisites_json === "string"
      ? body.extra_requisites_json.slice(0, 4000)
      : JSON.stringify(body.extra_requisites_json || {}).slice(0, 4000);

  const fields = [
    String(body.title || body.short_name || body.full_name || "Реквизиты организации").trim().slice(0, 160),
    String(body.country_code || "RU").trim().toUpperCase().slice(0, 12),
    String(body.country_name || "Россия").trim().slice(0, 80),
    String(body.legal_form || "ООО").trim().slice(0, 60),
    String(body.full_name || "").trim().slice(0, 400),
    String(body.short_name || "").trim().slice(0, 200),
    String(body.inn || "").trim().slice(0, 60),
    String(body.kpp || "").trim().slice(0, 40),
    String(body.ogrn || "").trim().slice(0, 60),
    String(body.tax_id_label || "").trim().slice(0, 60),
    String(body.reg_id_label || "").trim().slice(0, 60),
    String(body.kpp_label || "").trim().slice(0, 60),
    String(body.legal_address || "").trim().slice(0, 500),
    String(body.actual_address || "").trim().slice(0, 500),
    String(body.bank_name || "").trim().slice(0, 350),
    String(body.bik || "").trim().slice(0, 60),
    String(body.bank_swift || "").trim().slice(0, 60),
    String(body.bank_iban || "").trim().slice(0, 80),
    String(body.corr_account || "").trim().slice(0, 60),
    String(body.checking_account || "").trim().slice(0, 80),
    String(body.currency || "RUB").trim().slice(0, 30),
    String(body.signer_fio || "").trim().slice(0, 200),
    String(body.signer_position || "Генеральный директор").trim().slice(0, 150),
    String(body.authority_type || "charter").trim().slice(0, 40),
    String(body.poa_number || "").trim().slice(0, 80),
    String(body.poa_date || "").trim().slice(0, 40),
    String(body.acting_basis || "Устав").trim().slice(0, 250),
    String(body.phone || "").trim().slice(0, 60),
    String(body.email || "").trim().slice(0, 140),
    String(body.website || "").trim().slice(0, 200),
    cleanUrl(body.seal_url),
    cleanUrl(body.signature_url),
    cleanUrl(body.logo_url),
    extraJsonStr,
    isDefault,
  ];

  if (reqId) {
    await executeProTalkQuery(
      `UPDATE company_requisites SET
        title=?, country_code=?, country_name=?, legal_form=?, full_name=?, short_name=?,
        inn=?, kpp=?, ogrn=?, tax_id_label=?, reg_id_label=?, kpp_label=?,
        legal_address=?, actual_address=?, bank_name=?, bik=?, bank_swift=?, bank_iban=?,
        corr_account=?, checking_account=?, currency=?, signer_fio=?, signer_position=?,
        authority_type=?, poa_number=?, poa_date=?, acting_basis=?,
        phone=?, email=?, website=?, seal_url=?, signature_url=?, logo_url=?,
        extra_requisites_json=?, is_default=?, updated_at=NOW()
       WHERE id=? AND company_id=?`,
      [...fields, id, companyId]
    );
  } else {
    await executeProTalkQuery(
      `INSERT INTO company_requisites (
        id, company_id, title, country_code, country_name, legal_form, full_name, short_name,
        inn, kpp, ogrn, tax_id_label, reg_id_label, kpp_label,
        legal_address, actual_address, bank_name, bik, bank_swift, bank_iban,
        corr_account, checking_account, currency, signer_fio, signer_position,
        authority_type, poa_number, poa_date, acting_basis,
        phone, email, website, seal_url, signature_url, logo_url,
        extra_requisites_json, is_default, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [id, companyId, ...fields]
    );
  }

  const saved = await queryGetPg(`SELECT * FROM company_requisites WHERE id = ? LIMIT 1`, [id]);
  return mapRequisite(saved);
}

export async function deleteCompanyRequisite(companyId: string, reqId: string): Promise<boolean> {
  await ensureContractsSchema();
  const existing = await queryGetPg(`SELECT id FROM company_requisites WHERE id = ? AND company_id = ? LIMIT 1`, [reqId, companyId]);
  if (!existing) return false;
  await executeProTalkQuery(`UPDATE company_contract_templates SET requisite_id = NULL WHERE requisite_id = ? AND company_id = ?`, [reqId, companyId]);
  await executeProTalkQuery(`DELETE FROM company_requisites WHERE id = ? AND company_id = ?`, [reqId, companyId]);
  return true;
}

export async function createCompanySignatureAsset(companyId: string, body: any): Promise<ContractSignatureAsset> {
  await ensureContractsSchema();
  const kind = ["signature", "seal", "logo"].includes(String(body.kind)) ? String(body.kind) : "signature";
  const imageUrl = String(body.image_url || "").trim();
  if (!isSafeContractMediaUrl(imageUrl)) {
    throw new Error("Укажите корректный URL PNG-изображения");
  }
  const title = String(body.title || (kind === "seal" ? "Печать компании" : "Подпись руководителя")).trim().slice(0, 120);
  const id = `sig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  await executeProTalkQuery(
    `INSERT INTO company_contract_signatures (id, company_id, kind, title, image_url, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [id, companyId, kind, title, imageUrl]
  );

  const saved = await queryGetPg(`SELECT * FROM company_contract_signatures WHERE id = ? LIMIT 1`, [id]);
  return mapSignatureAsset(saved);
}

export async function deleteCompanySignatureAsset(companyId: string, sigId: string): Promise<boolean> {
  await ensureContractsSchema();
  const existing = await queryGetPg(`SELECT id FROM company_contract_signatures WHERE id = ? AND company_id = ? LIMIT 1`, [sigId, companyId]);
  if (!existing) return false;
  await executeProTalkQuery(`DELETE FROM company_contract_signatures WHERE id = ? AND company_id = ?`, [sigId, companyId]);
  return true;
}

async function generateNextContractPublicId(): Promise<string> {
  const row = await queryGetPg<{ cnt: string | number }>(`SELECT COUNT(*)::int AS cnt FROM company_contract_templates`);
  const nextNum = 1001 + Number(row?.cnt || 0);
  return `DOC-${nextNum}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export async function saveContractTemplate(
  companyId: string,
  body: any,
  tplId?: string
): Promise<ContractTemplate> {
  await ensureContractsSchema();
  const title = String(body.title || "Новый договор").trim().slice(0, 200);
  const contractType = String(body.contract_type || "gph").trim().slice(0, 40);
  const description = String(body.description || "").trim().slice(0, 600);
  const projectId = body.project_id ? String(body.project_id).trim().slice(0, 120) : null;
  const requisiteId = body.requisite_id ? String(body.requisite_id).trim() : null;
  const contentJson = typeof body.content_json === "string" ? body.content_json : JSON.stringify(body.content_json || {});
  const contentHtml = sanitizeContractHtml(body.content_html || "");
  const headerHtml = sanitizeContractHtml(body.header_html || "");
  const footerHtml = sanitizeContractHtml(body.footer_html || "");
  const pageSettingsJson =
    typeof body.page_settings_json === "string"
      ? body.page_settings_json
      : JSON.stringify(body.page_settings || DEFAULT_CONTRACT_PAGE_SETTINGS);
  const availableForCandidates = body.available_for_candidates === undefined ? true : Boolean(body.available_for_candidates);
  const requireOnCertificate = Boolean(body.require_on_certificate);
  const status = ["draft", "active", "archived"].includes(String(body.status)) ? String(body.status) : "active";
  const lastPdfUrl = isSafeContractMediaUrl(body.last_pdf_url) ? String(body.last_pdf_url).trim() : "";

  if (tplId) {
    const existing = await queryGetPg<any>(
      `SELECT id, version, public_id, project_id FROM company_contract_templates WHERE id = ? AND company_id = ? LIMIT 1`,
      [tplId, companyId]
    );
    if (!existing) throw new Error("Шаблон договора не найден");
    const nextVersion = Number(existing.version || 1) + 1;
    const finalProjectId = projectId !== null ? projectId : existing.project_id ? String(existing.project_id) : null;
    await executeProTalkQuery(
      `UPDATE company_contract_templates SET
        project_id=?, requisite_id=?, contract_type=?, title=?, description=?, content_json=?, content_html=?,
        header_html=?, footer_html=?, page_settings_json=?, available_for_candidates=?,
        require_on_certificate=?, status=?, version=?, last_pdf_url=?, updated_at=NOW()
       WHERE id=? AND company_id=?`,
      [
        finalProjectId,
        requisiteId,
        contractType,
        title,
        description,
        contentJson,
        contentHtml,
        headerHtml,
        footerHtml,
        pageSettingsJson,
        availableForCandidates,
        requireOnCertificate,
        status,
        nextVersion,
        lastPdfUrl,
        tplId,
        companyId,
      ]
    );
    const updated = await queryGetPg(`SELECT * FROM company_contract_templates WHERE id = ? LIMIT 1`, [tplId]);
    const mapped = mapTemplate(updated);
    await createContractVersionSnapshot({
      companyId,
      templateId: mapped.id,
      version: mapped.version,
      authorId: String(body.author_id || ""),
      authorName: String(body.author_name || "Работодатель"),
      note: String(body.version_note || "Сохранение в базу данных"),
      contentHtml: mapped.content_html,
      canvasJson: typeof body.canvas_json === "string" ? body.canvas_json : JSON.stringify(body.canvas_objects || []),
      headerHtml: mapped.header_html,
      footerHtml: mapped.footer_html,
    }).catch(() => {});
    return mapped;
  }

  const id = `tpl-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const publicId = await generateNextContractPublicId();
  await executeProTalkQuery(
    `INSERT INTO company_contract_templates (
      id, public_id, company_id, project_id, requisite_id, contract_type, title, description,
      content_json, content_html, header_html, footer_html, page_settings_json,
      available_for_candidates, require_on_certificate, status, version, last_pdf_url, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NOW(), NOW())`,
    [
      id,
      publicId,
      companyId,
      projectId,
      requisiteId,
      contractType,
      title,
      description,
      contentJson,
      contentHtml,
      headerHtml,
      footerHtml,
      pageSettingsJson,
      availableForCandidates,
      requireOnCertificate,
      status,
      lastPdfUrl,
    ]
  );

  const created = await queryGetPg(`SELECT * FROM company_contract_templates WHERE id = ? LIMIT 1`, [id]);
  const mappedCreated = mapTemplate(created);
  await createContractVersionSnapshot({
    companyId,
    templateId: mappedCreated.id,
    version: 1,
    authorId: String(body.author_id || ""),
    authorName: String(body.author_name || "Работодатель"),
    note: String(body.version_note || "Создание договора"),
    contentHtml: mappedCreated.content_html,
    canvasJson: typeof body.canvas_json === "string" ? body.canvas_json : JSON.stringify(body.canvas_objects || []),
    headerHtml: mappedCreated.header_html,
    footerHtml: mappedCreated.footer_html,
  }).catch(() => {});
  return mappedCreated;
}

export async function deleteContractTemplate(companyId: string, tplId: string): Promise<boolean> {
  await ensureContractsSchema();
  const existing = await queryGetPg(
    `SELECT id FROM company_contract_templates WHERE id = ? AND company_id = ? LIMIT 1`,
    [tplId, companyId]
  );
  if (!existing) return false;
  await executeProTalkQuery(`DELETE FROM company_contract_templates WHERE id = ? AND company_id = ?`, [tplId, companyId]);
  return true;
}

export async function getCandidateAvailableContracts(companyId: string, candidateId: string, projectId?: string) {
  await ensureContractsSchema();
  const pid = String(projectId || "").trim();
  const [tpls, reqs, signed] = await Promise.all([
    pid
      ? queryAllPg(
          `SELECT * FROM company_contract_templates
           WHERE company_id = ? AND status = 'active' AND available_for_candidates = TRUE
             AND (project_id = ? OR project_id IS NULL)
           ORDER BY (CASE WHEN project_id = ? THEN 0 ELSE 1 END), updated_at DESC, created_at DESC`,
          [companyId, pid, pid]
        )
      : queryAllPg(
          `SELECT * FROM company_contract_templates
           WHERE company_id = ? AND status = 'active' AND available_for_candidates = TRUE
           ORDER BY updated_at DESC, created_at DESC`,
          [companyId]
        ),
    queryAllPg(
      `SELECT * FROM company_requisites WHERE company_id = ? ORDER BY is_default DESC, created_at ASC`,
      [companyId]
    ),
    queryAllPg(
      `SELECT * FROM candidate_contracts WHERE company_id = ? AND candidate_id = ? ORDER BY signed_at DESC NULLS LAST, created_at DESC`,
      [companyId, candidateId]
    ),
  ]);

  return {
    templates: (tpls || []).map(mapTemplate),
    requisites: (reqs || []).map(mapRequisite),
    signedContracts: signed || [],
  };
}

export async function loadContractCollabState(roomKey: string): Promise<{ yjs_update_b64: string; canvas_json: string } | null> {
  await ensureContractsSchema();
  const row = await queryGetPg<any>(
    `SELECT yjs_update_b64, canvas_json FROM contract_collab_state WHERE room_key = ? LIMIT 1`,
    [roomKey]
  );
  if (!row) return null;
  return {
    yjs_update_b64: String(row.yjs_update_b64 || ""),
    canvas_json: String(row.canvas_json || "[]"),
  };
}

export async function saveContractCollabState(params: {
  roomKey: string;
  companyId: string;
  templateId: string;
  yjsUpdateB64: string;
  canvasJson: string;
  updatedBy?: string;
}): Promise<void> {
  await ensureContractsSchema();
  await executeProTalkQuery(
    `INSERT INTO contract_collab_state (room_key, company_id, template_id, yjs_update_b64, canvas_json, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())
     ON CONFLICT (room_key) DO UPDATE SET
       yjs_update_b64 = EXCLUDED.yjs_update_b64,
       canvas_json = EXCLUDED.canvas_json,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [
      params.roomKey,
      params.companyId,
      params.templateId,
      params.yjsUpdateB64,
      params.canvasJson,
      String(params.updatedBy || "").slice(0, 120),
    ]
  );
}

export async function createContractVersionSnapshot(params: {
  companyId: string;
  templateId: string;
  version: number;
  authorId?: string;
  authorName?: string;
  note?: string;
  contentHtml: string;
  canvasJson?: string;
  headerHtml?: string;
  footerHtml?: string;
}) {
  await ensureContractsSchema();
  const id = `ver-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  await executeProTalkQuery(
    `INSERT INTO contract_versions (id, company_id, template_id, version, author_id, author_name, note, content_html, canvas_json, header_html, footer_html, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      id,
      params.companyId,
      params.templateId,
      params.version || 1,
      String(params.authorId || "").slice(0, 120),
      String(params.authorName || "Работодатель").slice(0, 160),
      String(params.note || "Сохранение версии").slice(0, 250),
      sanitizeContractHtml(params.contentHtml || ""),
      String(params.canvasJson || "[]"),
      sanitizeContractHtml(params.headerHtml || ""),
      sanitizeContractHtml(params.footerHtml || ""),
    ]
  );
  return queryGetPg(`SELECT * FROM contract_versions WHERE id = ? LIMIT 1`, [id]);
}

export async function listContractVersions(companyId: string, templateId: string) {
  await ensureContractsSchema();
  return queryAllPg(
    `SELECT * FROM contract_versions WHERE company_id = ? AND template_id = ? ORDER BY created_at DESC LIMIT 40`,
    [companyId, templateId]
  );
}

export async function listContractComments(companyId: string, templateId: string) {
  await ensureContractsSchema();
  return queryAllPg(
    `SELECT * FROM contract_comments WHERE company_id = ? AND template_id = ? ORDER BY created_at DESC`,
    [companyId, templateId]
  );
}

export async function createContractComment(params: {
  companyId: string;
  templateId: string;
  authorId: string;
  authorName: string;
  quote?: string;
  text: string;
  anchorX?: number;
  anchorY?: number;
}) {
  await ensureContractsSchema();
  const id = `cmt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  await executeProTalkQuery(
    `INSERT INTO contract_comments (id, company_id, template_id, author_id, author_name, quote, text, anchor_x, anchor_y, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', NOW(), NOW())`,
    [
      id,
      params.companyId,
      params.templateId,
      String(params.authorId || "").slice(0, 120),
      String(params.authorName || "Участник команды").slice(0, 160),
      String(params.quote || "").slice(0, 400),
      String(params.text || "").trim().slice(0, 1500),
      Number(params.anchorX || 0) || 0,
      Number(params.anchorY || 0) || 0,
    ]
  );
  return queryGetPg(`SELECT * FROM contract_comments WHERE id = ? LIMIT 1`, [id]);
}

export async function updateContractCommentStatus(
  companyId: string,
  commentId: string,
  status: "open" | "resolved"
) {
  await ensureContractsSchema();
  await executeProTalkQuery(
    `UPDATE contract_comments SET status = ?, updated_at = NOW() WHERE id = ? AND company_id = ?`,
    [status, commentId, companyId]
  );
  return queryGetPg(`SELECT * FROM contract_comments WHERE id = ? AND company_id = ? LIMIT 1`, [commentId, companyId]);
}

export async function deleteContractComment(companyId: string, commentId: string) {
  await ensureContractsSchema();
  await executeProTalkQuery(`DELETE FROM contract_comments WHERE id = ? AND company_id = ?`, [commentId, companyId]);
  return true;
}
