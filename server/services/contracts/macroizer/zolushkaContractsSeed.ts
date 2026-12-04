import { executeProTalkQuery, queryAllPg, queryGetPg } from "../../../db/protalkDb";
import { ensureContractsSchema } from "../contractsDbService";
import { importContractFromGoogleDocsUrl } from "../contractImportService";
import { DEFAULT_CONTRACT_PAGE_SETTINGS } from "../../../../src/lib/contracts/contractMacros";
import { sanitizeContractHtml } from "../../../../src/lib/contracts/contractSanitizer";
import { buildMacroChipHtml } from "./contractMacroizer";

export const ZOLUSHKA_COMPANY_ID = "fcaab36c-b61e-4fff-acd8-78e4383569dc";
export const ZOLUSHKA_CMO_PROJECT_ID = "1b0c2217-cfce-426e-b82d-6edfff211b9f";
export const ZOLUSHKA_REQUISITE_ID = "req-1796294544638-2zq5q";

const PAGE_BREAK_HTML =
  '<div data-page-break="true" class="contract-page-break"><span>Разрыв страницы (новая страница A4)</span></div>';

function fixRowspanShiftedColwidthsInTables(html: string): string {
  return html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => {
    const colMatches = Array.from(tbl.matchAll(/<col\b[^>]*width=["'](\d+)["'][^>]*>/gi)).map((m) => Number(m[1]));
    if (colMatches.length === 0 || !/rowspan=["']\d+["']/i.test(tbl)) return tbl;

    const trMatches = Array.from(tbl.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi));
    if (trMatches.length <= 1) return tbl;

    const rowspanRemaining: number[] = [];
    let modified = false;

    const updatedRows = trMatches.map((trM) => {
      const trHtml = trM[0];
      let gridCol = 0;
      const nextTr = trHtml.replace(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (_cm, tag: string, attrs: string, inner: string) => {
        while ((rowspanRemaining[gridCol] || 0) > 0) {
          gridCol += 1;
        }
        const csM = attrs.match(/colspan=["'](\d+)["']/i);
        const colspan = csM ? Math.max(1, Number(csM[1])) : 1;
        const rsM = attrs.match(/rowspan=["'](\d+)["']/i);
        const rowspan = rsM ? Math.max(1, Number(rsM[1])) : 1;

        const widths: number[] = [];
        for (let k = 0; k < colspan; k++) {
          if (colMatches[gridCol + k]) widths.push(colMatches[gridCol + k]);
        }
        if (rowspan > 1) {
          for (let k = 0; k < colspan; k++) {
            rowspanRemaining[gridCol + k] = Math.max(rowspanRemaining[gridCol + k] || 0, rowspan);
          }
        }
        gridCol += colspan;

        if (widths.length > 0) {
          const expectedColwidth = widths.join(",");
          const curM = attrs.match(/colwidth=["']([^"']*)["']/i);
          if (!curM || curM[1] !== expectedColwidth) {
            modified = true;
            const stripped = attrs.replace(/\s*colwidth=["'][^"']*["']/gi, "");
            return `<${tag}${stripped} colwidth="${expectedColwidth}">${inner}</${tag}>`;
          }
        }
        return `<${tag}${attrs}>${inner}</${tag}>`;
      });

      for (let i = 0; i < rowspanRemaining.length; i++) {
        if (rowspanRemaining[i] > 0) rowspanRemaining[i] -= 1;
      }
      return nextTr;
    });

    if (!modified) return tbl;
    let idx = 0;
    return tbl.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, () => updatedRows[idx++]);
  });
}

function buildZolushkaCompanyRequisitesCell(includeSignature: boolean): string {
  const lines = [
    `<p><strong>${buildMacroChipHtml("company.short_name")}</strong></p>`,
    `<p><strong>Юр. адрес:</strong> ${buildMacroChipHtml("company.legal_address")}</p>`,
    `<p><strong>ИНН:</strong> ${buildMacroChipHtml("company.inn")} / <strong>КПП:</strong> ${buildMacroChipHtml("company.kpp")}</p>`,
    `<p><strong>ОГРН / БИН:</strong> ${buildMacroChipHtml("company.ogrn")}</p>`,
    `<p><strong>р/с / ИИК:</strong> ${buildMacroChipHtml("company.checking_account")}</p>`,
    `<p><strong>к/с:</strong> ${buildMacroChipHtml("company.corr_account")}</p>`,
    `<p><strong>Банк:</strong> ${buildMacroChipHtml("company.bank_name")}</p>`,
    `<p><strong>БИК / SWIFT:</strong> ${buildMacroChipHtml("company.bik")}</p>`,
    `<p><strong>Тел.:</strong> ${buildMacroChipHtml("company.phone")}</p>`,
    `<p><strong>Email:</strong> ${buildMacroChipHtml("company.email")}</p>`,
    `<p><strong>Сайт:</strong> ${buildMacroChipHtml("company.website")}</p>`,
  ];
  if (includeSignature) {
    lines.push(
      `<p>${buildMacroChipHtml("company.signer_position")} /${buildMacroChipHtml("company.signer_fio_short")}/</p>`,
      `<p>${buildMacroChipHtml("company.signature_img")} ${buildMacroChipHtml("company.seal_img")}</p>`
    );
  }
  return lines.join("");
}

function upgradeRequisitesAndSignatureCellsForZolushka(html: string): string {
  let tableIdx = 0;
  return html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
    const currentIdx = tableIdx++;
    const isRequisiteSideBySide =
      tableHtml.includes('data-macro="company.inn"') &&
      tableHtml.includes('data-macro="candidate.fio"');

    if (!isRequisiteSideBySide) return tableHtml;

    const includeSignatures = currentIdx === 0 || /Подпись|МП|candidate\.signature_img/i.test(tableHtml);
    const trMatches = Array.from(tableHtml.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi));
    if (trMatches.length < 2) return tableHtml;

    const dataRow = trMatches[1][0];
    const tds = Array.from(dataRow.matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi));
    if (tds.length < 2) return tableHtml;

    let rightCellInner = tds[1][1].trim();
    if (includeSignatures) {
      rightCellInner = rightCellInner
        .replace(/<p[^>]*>\s*(?:Подпись|М\.?\s*П\.?)\s*<\/p>/gi, "")
        .trim();
      if (!rightCellInner.includes('data-macro="candidate.signature_img"')) {
        rightCellInner += `<p>${buildMacroChipHtml("candidate.signature_img")}</p>`;
      }
      if (!rightCellInner.includes('data-macro="candidate.fio_short"')) {
        rightCellInner += `<p>/${buildMacroChipHtml("candidate.fio_short")}/</p>`;
      }
    }

    return [
      `<table style="width: 100%;">`,
      `<colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup>`,
      `<tbody>`,
      `<tr><td colwidth="327" style="vertical-align: top;"><p><strong>Компания</strong></p></td><td colwidth="327" style="vertical-align: top;"><p><strong>Эксперт</strong></p></td></tr>`,
      `<tr><td colwidth="327" style="vertical-align: top;">${buildZolushkaCompanyRequisitesCell(includeSignatures)}</td><td colwidth="327" style="vertical-align: top;">${rightCellInner}</td></tr>`,
      `</tbody>`,
      `</table>`,
    ].join("");
  });
}

export function adaptRentRopRfHtmlForZolushkaCmo(sourceHtml: string): string {
  let html = String(sourceHtml || "");

  // 1. Убираем жёстко вшитые картинки/печати РентРОП и возможные остатки статических имён
  html = html
    .replace(/<p[^>]*>\s*(?:<strong>)?\s*<img\b[^>]*\/files\/[^>]*>\s*(?:<\/strong>)?\s*<\/p>/gi, "")
    .replace(/<img\b[^>]*\/files\/[^>]*>/gi, "")
    .replace(/(?:ООО|ТОО)\s*«РентРоп»/gi, buildMacroChipHtml("company.short_name"))
    .replace(/\bРентРоп\b/gi, buildMacroChipHtml("company.short_name"))
    .replace(/Ваксман\s+О\.?\s*Ю\.?/gi, buildMacroChipHtml("company.signer_fio_short"));

  // 2. Город договора делаем динамическим макросом в шапке договора
  html = html.replace(
    /^(\s*<p[^>]*>)\s*г\.\s*Москва(\s+)/i,
    `$1${buildMacroChipHtml("contract.city")}$2`
  );

  // 3. Адаптируем раздел 1 «Предмет договора» под вакансию Директор по маркетингу и PR (CMO)
  html = html.replace(
    /(<p[^>]*>\s*1\.1\.)[\s\S]*?(<\/p>)/i,
    `$1 Эксперт обязуется оказывать Компании услуги в сфере маркетинга и PR по направлению «${buildMacroChipHtml("vacancy.role_name")}» для коммерческих проектов и направлений развития Компании (далее – «Проектов»), а Компания обязуется организовать эффективное взаимодействие и оплатить оказанные Экспертом услуги.$2`
  );
  html = html.replace(
    /(<p[^>]*>\s*1\.2\.[\s\S]*?<\/p>)(?:\s*<p[^>]*>\s*[бв]\)[\s\S]*?<\/p>){0,3}/i,
    `<p>1.2. Целями сотрудничества и критериями качества оказываемых Экспертом услуг являются: а) организация и развитие Экспертом стабильно работающей системы маркетинга и PR в Компании;</p><p>б) выполнение Экспертом плана маркетинговых и PR-показателей, согласованного с Компанией (${buildMacroChipHtml("vacancy.salary_terms")});</p><p>в) рост входящего спроса, лидогенерации, конверсии и ключевых коммерческих показателей бренда.</p>`
  );

  // 4. Чиним смещение colwidth на rowspan=2 таблицах и обновляем ячейки реквизитов + подписей
  html = fixRowspanShiftedColwidthsInTables(html);
  html = upgradeRequisitesAndSignatureCellsForZolushka(html);

  // 5. Нормализуем разрывы страниц перед Приложением № 1 и Приложением № 2
  html = html.replace(
    /(<p[^>]*>\s*(?:<strong>)?\s*(?:Приложение\s*№|Соглашение\s*о\s*неразглашении))/gi,
    `${PAGE_BREAK_HTML}$1`
  );
  html = html.replace(
    /(<div data-page-break="true" class="contract-page-break"><span>Разрыв страницы \(новая страница A4\)<\/span><\/div>\s*){2,}/g,
    PAGE_BREAK_HTML
  );

  return sanitizeContractHtml(html);
}

export async function seedZolushkaCmoContracts() {
  try {
    await queryGetPg(`SELECT 1 FROM company_contract_templates LIMIT 1`);
  } catch {
    await ensureContractsSchema();
  }

  const company = await queryGetPg<any>(
    `SELECT id, name, logo_url FROM companies WHERE id = ? LIMIT 1`,
    [ZOLUSHKA_COMPANY_ID]
  );
  if (!company) {
    throw new Error(`Компания Золушка (${ZOLUSHKA_COMPANY_ID}) не найдена в PostgreSQL`);
  }

  const project = await queryGetPg<any>(
    `SELECT id, role_name FROM projects WHERE id = ? LIMIT 1`,
    [ZOLUSHKA_CMO_PROJECT_ID]
  );
  if (!project) {
    throw new Error(`Вакансия Директор по маркетингу и PR (CMO) (${ZOLUSHKA_CMO_PROJECT_ID}) не найдена`);
  }

  const req = await queryGetPg<any>(
    `SELECT id FROM company_requisites WHERE id = ? AND company_id = ? LIMIT 1`,
    [ZOLUSHKA_REQUISITE_ID, ZOLUSHKA_COMPANY_ID]
  );
  if (!req) {
    throw new Error(`Профиль реквизитов (${ZOLUSHKA_REQUISITE_ID}) для компании Золушка не найден`);
  }

  const specs = [
    {
      id: "tpl-zolushka-cmo-ru-ip",
      publicId: "DOC-ZL-RU-IP",
      sourceId: "tpl-rentrop-ru-ip",
      fallbackGdocUrl: "https://docs.google.com/document/d/15KtHjR9xhhH-gKnxM5ezwYWs1ALBbaeSa4V5UHLoymU/edit",
      contractType: "ip",
      title: "Договор для России для ИП — Директор по маркетингу и PR (CMO)",
      description:
        "Договор возмездного оказания услуг по направлению «Директор по маркетингу и PR (CMO)» для РФ (ИП) с Приложением №1 и NDA.",
      requireOnCertificate: true,
    },
    {
      id: "tpl-zolushka-cmo-ru-sz",
      publicId: "DOC-ZL-RU-SZ",
      sourceId: "tpl-rentrop-ru-sz",
      fallbackGdocUrl: "https://docs.google.com/document/d/1hNYyDWLdffuUtZYaujwHxc6-unBfBGKu4if7duFdNZQ/edit",
      contractType: "self_employed",
      title: "Договор для России для самозанятых — Директор по маркетингу и PR (CMO)",
      description:
        "Договор возмездного оказания услуг по направлению «Директор по маркетингу и PR (CMO)» для РФ (самозанятые / НПД) с Приложением №1 и NDA.",
      requireOnCertificate: false,
    },
  ] as const;

  const headerHtml = sanitizeContractHtml(
    `<p style="text-align: right;">${buildMacroChipHtml("company.logo_img")} Договор № ${buildMacroChipHtml("contract.number")} от ${buildMacroChipHtml("contract.date")}</p>`
  );
  const footerHtml = sanitizeContractHtml(
    `<p style="text-align: left;">${buildMacroChipHtml("company.short_name")} • ${buildMacroChipHtml("company.website")} • ${buildMacroChipHtml("company.email")}</p>`
  );
  const pageSettingsJson = JSON.stringify({
    ...DEFAULT_CONTRACT_PAGE_SETTINGS,
    orientation: "portrait",
    showHeader: true,
    showFooter: true,
    showPageNumbers: true,
    marginTopMm: 16,
    marginBottomMm: 18,
    marginLeftMm: 20,
    marginRightMm: 15,
    headerTopMm: 7,
    footerBottomMm: 8,
  });

  for (const spec of specs) {
    const src = await queryGetPg<{ content_html: string }>(
      `SELECT content_html FROM company_contract_templates WHERE id = ? LIMIT 1`,
      [spec.sourceId]
    );
    let rawSourceHtml = src?.content_html || "";
    if (!rawSourceHtml) {
      const imported = await importContractFromGoogleDocsUrl(spec.fallbackGdocUrl);
      rawSourceHtml = imported.html;
    }

    const adaptedHtml = adaptRentRopRfHtmlForZolushkaCmo(rawSourceHtml);

    await executeProTalkQuery(
      `INSERT INTO company_contract_templates (
        id, public_id, company_id, project_id, requisite_id, contract_type, title, description,
        content_json, content_html, header_html, footer_html, page_settings_json,
        available_for_candidates, require_on_certificate, status, version, last_pdf_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, TRUE, ?, 'active', 1, '', NOW(), NOW())
      ON CONFLICT (id) DO UPDATE SET
        project_id = EXCLUDED.project_id,
        requisite_id = EXCLUDED.requisite_id,
        contract_type = EXCLUDED.contract_type,
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        content_html = EXCLUDED.content_html,
        header_html = EXCLUDED.header_html,
        footer_html = EXCLUDED.footer_html,
        page_settings_json = EXCLUDED.page_settings_json,
        available_for_candidates = TRUE,
        require_on_certificate = EXCLUDED.require_on_certificate,
        status = 'active',
        updated_at = NOW()`,
      [
        spec.id,
        spec.publicId,
        ZOLUSHKA_COMPANY_ID,
        ZOLUSHKA_CMO_PROJECT_ID,
        ZOLUSHKA_REQUISITE_ID,
        spec.contractType,
        spec.title,
        spec.description,
        adaptedHtml,
        headerHtml,
        footerHtml,
        pageSettingsJson,
        spec.requireOnCertificate,
      ]
    );
  }

  return queryAllPg(
    `SELECT id, public_id, title, contract_type, project_id, requisite_id, require_on_certificate, LENGTH(content_html) AS html_len
     FROM company_contract_templates
     WHERE company_id = ?
     ORDER BY created_at ASC`,
    [ZOLUSHKA_COMPANY_ID]
  );
}
