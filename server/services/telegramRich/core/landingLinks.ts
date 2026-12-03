import type { PgDBWrapper } from "../../../db";
import { getPublicAppUrl, normalizeOriginUrl } from "../../telegram";
import type { CompanyVacancyLinks } from "./types";
import { escRich, tgButtonUrl } from "./markdownBuilder";

function cleanLinkVal(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  const s = String(raw).trim();
  const low = s.toLowerCase();
  if (!s || low === "null" || low === "undefined" || low === "[object object]") return "";
  return s;
}

function cleanSeg(raw: unknown): string {
  return cleanLinkVal(raw).replace(/^\/+/, "");
}

function stripComPrefix(raw: string): string {
  return cleanSeg(raw).replace(/^com(?=[a-z0-9_-])/i, "");
}

function stripVacPrefix(raw: string): string {
  return cleanSeg(raw).replace(/^vac_?(?=[a-z0-9_-])/i, "");
}

function pickCompanySegment(
  company?: { slug?: string | null; legacy_slug?: string | null; public_id?: string | number | null } | null
): { seg: string; isNumericOnly: boolean } {
  const candidates = [
    company?.legacy_slug ? stripComPrefix(String(company.legacy_slug)) : "",
    company?.slug ? stripComPrefix(String(company.slug)) : "",
  ].filter(Boolean);
  const named = candidates.find((s) => !/^\d+$/.test(s));
  if (named) return { seg: named, isNumericOnly: false };
  const numeric = candidates[0] || (company?.public_id ? stripComPrefix(String(company.public_id)) : "");
  return { seg: numeric, isNumericOnly: Boolean(numeric) };
}

function pickVacancySegment(
  project?: { slug?: string | null; legacy_slug?: string | null; public_id?: string | number | null; id?: string | null } | null
): string {
  const candidates = [
    project?.legacy_slug ? stripVacPrefix(String(project.legacy_slug)) : "",
    project?.slug ? stripVacPrefix(String(project.slug)) : "",
  ].filter(Boolean);
  const named = candidates.find((s) => !/^\d+$/.test(s));
  if (named) return named;
  return candidates[0] || (project?.public_id ? stripVacPrefix(String(project.public_id)) : "");
}

export function buildCompanyLandingUrl(
  company?: { slug?: string | null; legacy_slug?: string | null; public_id?: string | number | null } | null,
  originDomain?: string | null
): string {
  const base = getPublicAppUrl(originDomain);
  const { seg, isNumericOnly } = pickCompanySegment(company);
  if (!seg) return base;
  return isNumericOnly ? `${base}/com${seg}` : `${base}/${seg}`;
}

export function buildVacancyLandingUrl(
  company?: { slug?: string | null; legacy_slug?: string | null; public_id?: string | number | null } | null,
  project?: { slug?: string | null; legacy_slug?: string | null; public_id?: string | number | null; id?: string | null } | null,
  originDomain?: string | null
): string {
  const base = getPublicAppUrl(originDomain);
  const { seg: compSeg, isNumericOnly } = pickCompanySegment(company);
  const vacSeg = pickVacancySegment(project);

  if (compSeg && vacSeg) {
    const compPart = isNumericOnly ? `com${compSeg}` : compSeg;
    return `${base}/${compPart}/${vacSeg}`;
  }
  if (compSeg) {
    return isNumericOnly ? `${base}/com${compSeg}` : `${base}/${compSeg}`;
  }
  return base;
}

export async function rememberCandidateOriginDomain(
  db: PgDBWrapper | null | undefined,
  candidateIdOrRow: any,
  origin?: string | null
): Promise<string | null> {
  const normalized = normalizeOriginUrl(origin);
  if (!db || !normalized || !candidateIdOrRow) return normalized;
  try {
    let candRow = typeof candidateIdOrRow === "object" && candidateIdOrRow?.id ? candidateIdOrRow : null;
    if (!candRow) {
      const key = String(candidateIdOrRow).trim();
      if (!key) return normalized;
      const cleanKey = key.replace(/^candidate/i, "").replace(/^cand-?/i, "").trim();
      candRow = await db.get(
        `SELECT id, data_json FROM candidates WHERE id = ? OR CAST(public_id AS TEXT) = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
        [key, key, cleanKey]
      );
    }
    if (!candRow?.id) return normalized;
    let dataObj: Record<string, any> = {};
    if (candRow.data_json) {
      try {
        dataObj = typeof candRow.data_json === "string" ? JSON.parse(candRow.data_json) : candRow.data_json || {};
      } catch {}
    }
    if (normalizeOriginUrl(dataObj.origin_domain) === normalized) return normalized;
    dataObj.origin_domain = normalized;
    await db.run(`UPDATE candidates SET data_json = ? WHERE id = ?`, [JSON.stringify(dataObj), String(candRow.id)]);
  } catch {}
  return normalized;
}

export async function resolveCompanyAndVacancyLinks(
  db: PgDBWrapper,
  params: {
    projectId?: string | number | null;
    projRow?: any;
    companyId?: string | number | null;
    compRow?: any;
    fallbackCompanyName?: string | null;
    fallbackRoleName?: string | null;
    originDomain?: string | null;
  }
): Promise<CompanyVacancyLinks> {
  let proj = params.projRow || null;
  if (!proj && params.projectId) {
    const pid = cleanLinkVal(params.projectId);
    const cleanPid = stripVacPrefix(pid);
    if (pid) {
      try {
        proj = await db.get(
          `SELECT id, public_id, slug, legacy_slug, company_id, company_name, role_name, interview_pass_score, employer_id, responsible_employer_id, responsible_employer_ids
           FROM projects
           WHERE id = ? OR CAST(public_id AS TEXT) = ? OR slug = ? OR legacy_slug = ? OR CAST(public_id AS TEXT) = ?
           LIMIT 1`,
          [pid, pid, pid, pid, cleanPid]
        );
      } catch {}
    }
  }

  let comp = params.compRow || null;
  const effCompId = cleanLinkVal(params.companyId || proj?.company_id) || null;
  if (!comp && effCompId) {
    const cid = effCompId;
    const cleanCid = cid.replace(/^comp-?/i, "").replace(/^com/i, "").trim();
    try {
      comp = await db.get(
        `SELECT id, public_id, slug, legacy_slug, name, logo_url, owner_employer_id
         FROM companies
         WHERE id = ? OR CAST(public_id AS TEXT) = ? OR id = ? OR slug = ? OR legacy_slug = ? OR CAST(public_id AS TEXT) = ?
         LIMIT 1`,
        [cid, cid, `comp-${cleanCid}`, cid, cid, cleanCid]
      );
    } catch {}
  }

  const companyName =
    cleanLinkVal(comp?.name) ||
    cleanLinkVal(proj?.company_name) ||
    cleanLinkVal(params.fallbackCompanyName) ||
    "Компания";
  const vacancyName =
    cleanLinkVal(proj?.role_name) ||
    cleanLinkVal(params.fallbackRoleName) ||
    "Вакансия";

  return {
    companyId: cleanLinkVal(comp?.id) || effCompId || null,
    companyName,
    companyUrl: buildCompanyLandingUrl(comp, params.originDomain),
    companyLogoUrl: cleanLinkVal(comp?.logo_url) || null,
    vacancyId: cleanLinkVal(proj?.id) || cleanLinkVal(params.projectId) || null,
    vacancyName,
    vacancyUrl: buildVacancyLandingUrl(comp, proj, params.originDomain),
  };
}

/**
 * Renders inline Company & Vacancy links as clickable Rich <tg-button type="url"> buttons inside text.
 */
export function renderRichCompanyVacancyHeader(links: CompanyVacancyLinks): string {
  const lines: string[] = [];
  if (links.companyName) {
    lines.push(`🏢 <b>Компания:</b> ${tgButtonUrl(links.companyName, links.companyUrl)}`);
  }
  if (links.vacancyName) {
    lines.push(`💼 <b>Вакансия:</b> ${tgButtonUrl(links.vacancyName, links.vacancyUrl)}`);
  }
  return lines.join("\n\n");
}

export function renderHtmlCompanyVacancyLines(links: CompanyVacancyLinks): string {
  const lines: string[] = [];
  if (links.companyName) {
    lines.push(`🏢 Компания: <a href="${links.companyUrl}">${escRich(links.companyName)}</a>`);
  }
  if (links.vacancyName) {
    lines.push(`💼 Вакансия: <a href="${links.vacancyUrl}">${escRich(links.vacancyName)}</a>`);
  }
  return lines.join("\n");
}
