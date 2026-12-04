import crypto from "crypto";
import JSZip from "jszip";
import { executeProTalkQuery, queryAllPg, queryGetPg } from "../../db/protalkDb";
import {
  createCompanySignatureAsset,
  ensureContractsSchema,
  saveCompanyRequisite,
} from "./contractsDbService";
import {
  importContractBufferToHtml,
  persistMediaBufferToStorage,
} from "./contractImportService";
import { DEFAULT_CONTRACT_PAGE_SETTINGS } from "../../../src/lib/contracts/contractMacros";
import { sanitizeContractHtml } from "../../../src/lib/contracts/contractSanitizer";

export const RENTROP_COMPANY_ID = "526df7fb-228b-4661-9156-d5e23c4bfbab";
export const RENTROP_OWNER_ID = "10075510586";
export const RENTROP_ROP_PROJECT_ID = "vac_7vpe7kv_mw5402gf";

const PAGE_BREAK_HTML =
  '<div data-page-break="true" class="contract-page-break"><span>Разрыв страницы (новая страница A4)</span></div>';

const macroChip = (key: string) =>
  `<span class="contract-macro-chip" data-macro="${key}">{{${key}}}</span>`;

const mediaMacroChip = (key: string, widthPx: number, heightPx: number) =>
  `<span class="contract-macro-chip" data-macro="${key}" data-width-px="${widthPx}" data-height-px="${heightPx}">{{${key}}}</span>`;

const RENTROP_DOCS = [
  {
    id: "tpl-rentrop-ru-ip",
    publicId: "DOC-RR-RU-IP",
    docId: "15KtHjR9xhhH-gKnxM5ezwYWs1ALBbaeSa4V5UHLoymU",
    title: "Договор для России для ИП",
    contractType: "ip",
    reqKey: "ru",
    isEng: false,
    description:
      "Договор возмездного оказания услуг для РФ (индивидуальные предприниматели) с Приложением №1 и NDA.",
  },
  {
    id: "tpl-rentrop-ru-sz",
    publicId: "DOC-RR-RU-SZ",
    docId: "1hNYyDWLdffuUtZYaujwHxc6-unBfBGKu4if7duFdNZQ",
    title: "Договор для России для самозанятых",
    contractType: "self_employed",
    reqKey: "ru",
    isEng: false,
    description:
      "Договор возмездного оказания услуг для РФ (самозанятые / НПД) с Приложением №1 и NDA.",
  },
  {
    id: "tpl-rentrop-kz-ip",
    publicId: "DOC-RR-KZ-IP",
    docId: "155sCCv8_psTJpzm187RbKKUj3dwAzP_q1lhCq1IT8lc",
    title: "Договор для Казахстана и СНГ для ИП",
    contractType: "ip",
    reqKey: "kz",
    isEng: false,
    description:
      "Договор для Казахстана и СНГ (ИП) с Приложением №1 и соглашением о конфиденциальности.",
  },
  {
    id: "tpl-rentrop-kz-sz",
    publicId: "DOC-RR-KZ-SZ",
    docId: "1cl7tmGQJZnu8UAyDxlxbkcsLgRFfMNeqWd8XJYuymD4",
    title: "Договор для Казахстана и СНГ для самозанятых",
    contractType: "self_employed",
    reqKey: "kz",
    isEng: false,
    description:
      "Договор для Казахстана и СНГ (самозанятые / ГПХ) с Приложением №1 и NDA.",
  },
  {
    id: "tpl-rentrop-world-ip",
    publicId: "DOC-RR-WORLD-IP",
    docId: "1x6rCCzkCnaTgHzWP4mzGW-NbpZZArFD78WAoqs6L6dc",
    title: "Договор для Всего Мира для ИП",
    contractType: "ip",
    reqKey: "world",
    isEng: true,
    description:
      "Международный Service Agreement (Hong Kong / Global) с Schedule No. 1 и NDA.",
  },
] as const;

function replacePlaceholdersWithMacros(html: string): string {
  return html
    .replace(/###code###/gi, macroChip("contract.number"))
    .replace(/###date_now###/gi, macroChip("contract.date"))
    .replace(/###FullName_AI###/gi, macroChip("candidate.fio_short"))
    .replace(/###FullName###/gi, macroChip("candidate.fio"))
    .replace(/###Passport###/gi, `${macroChip("candidate.passport_series")} ${macroChip("candidate.passport_number")}`)
    .replace(/###DatePassport###/gi, macroChip("candidate.passport_issue_date"))
    .replace(/###GivePassport###/gi, macroChip("candidate.passport_issued_by"))
    .replace(/###Adress###/gi, macroChip("candidate.reg_address"))
    .replace(/###Country###/gi, macroChip("candidate.country"))
    .replace(/###INN###/gi, macroChip("candidate.inn"))
    .replace(/###BIN###/gi, macroChip("candidate.inn"))
    .replace(/###RS###/gi, macroChip("candidate.checking_account"))
    .replace(/###KS###/gi, macroChip("candidate.corr_account"))
    .replace(/###Bank###/gi, macroChip("candidate.bank_name"))
    .replace(/###BIK###/gi, macroChip("candidate.bik"))
    .replace(/###Phone###/gi, macroChip("candidate.phone"))
    .replace(/###Email###/gi, macroChip("candidate.email"));
}

function buildMacroCompanyCell(isEng: boolean): string {
  if (isEng) {
    return [
      `<p><strong>${macroChip("company.full_name")}</strong></p>`,
      `<p><strong>Legal/Postal address:</strong> ${macroChip("company.legal_address")}</p>`,
      `<p><strong>BIN/INN/CR:</strong> ${macroChip("company.inn")}</p>`,
      `<p><strong>Bank Account / IBAN:</strong> ${macroChip("company.iban")}</p>`,
      `<p><strong>At the Bank:</strong> ${macroChip("company.bank_name")}</p>`,
      `<p><strong>SWIFT / BIC:</strong> ${macroChip("company.swift")}</p>`,
      `<p><strong>Contact phone:</strong> ${macroChip("company.phone")}</p>`,
      `<p><strong>Email address:</strong> ${macroChip("company.email")}</p>`,
    ].join("");
  }
  return [
    `<p><strong>${macroChip("company.short_name")}</strong></p>`,
    `<p><strong>Юр. адрес:</strong> ${macroChip("company.legal_address")}</p>`,
    `<p><strong>ИНН:</strong> ${macroChip("company.inn")} / <strong>КПП:</strong> ${macroChip("company.kpp")}</p>`,
    `<p><strong>ОГРН / БИН:</strong> ${macroChip("company.ogrn")}</p>`,
    `<p><strong>р/с / ИИК:</strong> ${macroChip("company.checking_account")}</p>`,
    `<p><strong>к/с:</strong> ${macroChip("company.corr_account")}</p>`,
    `<p><strong>Банк:</strong> ${macroChip("company.bank_name")}</p>`,
    `<p><strong>БИК / SWIFT:</strong> ${macroChip("company.bik")}</p>`,
    `<p><strong>Тел.:</strong> ${macroChip("company.phone")}</p>`,
    `<p><strong>Email:</strong> ${macroChip("company.email")}</p>`,
  ].join("");
}

function buildMacroCompanySignCell(isEng: boolean): string {
  const sig = mediaMacroChip("company.signature_img", 160, 72);
  const seal = mediaMacroChip("company.seal_img", 136, 136);
  if (isEng) {
    return `<p><strong>Company: ${macroChip("company.short_name")}</strong></p><p>${macroChip("company.signer_position")}: ${macroChip("company.signer_fio_short")}</p><p>${sig} ${seal}</p>`;
  }
  return `<p><strong>${macroChip("company.signer_position")} ${macroChip("company.short_name")}</strong></p><p>/${macroChip("company.signer_fio_short")}/</p><p>${sig} ${seal}</p>`;
}

function buildMacroCandidateSignCell(isEng: boolean): string {
  const sig = mediaMacroChip("candidate.signature_img", 160, 72);
  if (isEng) {
    return `<p><strong>Expert</strong></p><p>/${macroChip("candidate.fio_short")}/</p><p>${sig}</p>`;
  }
  return `<p><strong>Эксперт</strong></p><p>/${macroChip("candidate.fio_short")}/</p><p>${sig}</p>`;
}

function rebuildRequisitesTableWithMacros(tableHtml: string, isEng: boolean): string {
  const trMatches = Array.from(tableHtml.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi));
  if (trMatches.length === 0) return tableHtml;

  const rightColumnBlocks: string[] = [];
  let leftHeaderHtml = isEng ? "<p><strong>Company</strong></p>" : "<p><strong>Компания</strong></p>";
  let rightHeaderHtml = isEng ? "<p><strong>Expert</strong></p>" : "<p><strong>Эксперт</strong></p>";

  trMatches.forEach((trM, rIdx) => {
    const tds = Array.from(trM[0].matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)).map((c) => c[1].trim());
    if (tds.length < 2) return;
    const leftPlain = tds[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const isShortHeaderRow =
      rIdx === 0 &&
      trMatches.length > 1 &&
      leftPlain.length > 0 &&
      leftPlain.length <= 60 &&
      !/(?:7726477438|230140021230|77840108|адрес|address|инн|bin|банк|bank)/i.test(leftPlain);
    if (isShortHeaderRow) {
      if (tds[0]) leftHeaderHtml = tds[0];
      if (tds[1]) rightHeaderHtml = tds[1];
      return;
    }
    const rightCell = tds[1];
    if (!rightCell) return;
    // Strip leading "Company / Expert" title line if single-row / headerless layout (like KZ/World)
    const cleanedRight = rightCell.replace(
      /^<p[^>]*>\s*(?:<strong>)?\s*(?:Эксперт|Expert)\s*(?:<\/strong>)?\s*<\/p>/i,
      ""
    );
    if (cleanedRight.trim()) {
      rightColumnBlocks.push(cleanedRight);
    }
  });

  const rightBody = rightColumnBlocks.join("") || `<p>${macroChip("candidate.fio")}</p>`;
  return [
    `<table style="width: 100%;">`,
    `<colgroup><col width="327" style="width: 50%;" /><col width="327" style="width: 50%;" /></colgroup>`,
    `<tbody>`,
    `<tr><td colwidth="327" style="vertical-align: top;">${leftHeaderHtml}</td><td colwidth="327" style="vertical-align: top;">${rightHeaderHtml}</td></tr>`,
    `<tr><td colwidth="327" style="vertical-align: top;">${buildMacroCompanyCell(isEng)}</td><td colwidth="327" style="vertical-align: top;">${rightBody}</td></tr>`,
    `</tbody>`,
    `</table>`,
  ].join("");
}

function macroizeCompanyPreambleAndTables(rawHtml: string, isEng: boolean): string {
  let html = rawHtml;

  // Убираем встроенные img-баннеры из самого начала документа (они перенесены в колонтитул с {{company.logo_img}})
  html = html.replace(/^\s*(?:<p[^>]*>\s*<img\b[^>]*>\s*<\/p>\s*)+/i, "");

  // Преамбула РФ / КЗ / Мир: заменяем статические ФИО подписанта и юрлицо на макросы компании
  html = html.replace(
    /(?:ООО\s*«РентРоп»|ТОО\s*«РентРоп»)\s*в\s*лице\s*генерального\s*директора\s*(?:Ваксман\s*Ольги\s*Юрьевны|Гаврюшиной\s*Анны\s*Алексеевны)\s*,\s*действующ(?:его|ей)\s*на\s*основании\s*Устава/gi,
    `${macroChip("company.short_name")} в лице ${macroChip("company.signer_position_genitive")} ${macroChip("company.signer_fio_genitive")}, действующего на основании ${macroChip("company.acting_basis")}`
  );

  html = html.replace(
    /(?:<strong>\s*)?(?:“|"|&laquo;|&#x201C;)?RENTROP LIMITED(?:”|"|&raquo;|&#x201D;)?\s*(?:<\/strong>)?\s*represented\s*by\s*its\s*General\s*Director,\s*Ms\s*(?:<strong>)?\s*Rakhmankulova\s*Albina\s*(?:<\/strong>)?,\s*acting\s*pursuant\s*to\s*its\s*constitutional\s*documents/gi,
    `<strong>${macroChip("company.full_name")}</strong> represented by its ${macroChip("company.signer_position")}, ${macroChip("company.signer_fio")}, acting pursuant to its ${macroChip("company.acting_basis")}`
  );
  html = html.replace(
    /(?:<strong>)?\s*Rakhmankulova\s+Albina\s*(?:<\/strong>)?/gi,
    macroChip("company.signer_fio")
  );

  // Преобразуем mammoth <thead>/<th> таблиц в чистые <tbody>/<td> для TipTap
  html = html
    .replace(/<thead>/gi, "<tbody>")
    .replace(/<\/thead>/gi, "</tbody>")
    .replace(/<th(\b[^>]*)>/gi, "<td$1>")
    .replace(/<\/th>/gi, "</td>");

  // Безопасная обработка каждой таблицы без пересечения границ <td> и </table>
  html = html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
    const isRequisiteTable = /(?:7726477438|230140021230|77840108|Банк Точка|Банк ЦентрКредит|Banking Circle|GALAXY FACTORY)/i.test(
      tableHtml
    );
    if (isRequisiteTable) {
      return rebuildRequisitesTableWithMacros(tableHtml, isEng);
    }

    const isSignTable =
      /(?:Ваксман|Гаврюшина|Rakhmankulova|company\.signer_fio|__________________________)/i.test(tableHtml) &&
      /(?:Эксперт|Expert|###FullName|candidate\.fio)/i.test(tableHtml);
    if (isSignTable) {
      let nextTbl = tableHtml.replace(
        /<td\b([^>]*)>(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?(?:Ваксман|Гаврюшина|Rakhmankulova|company\.signer_fio)(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?<\/td>/gi,
        `<td$1>${buildMacroCompanySignCell(isEng)}</td>`
      );
      nextTbl = nextTbl.replace(
        /<td\b([^>]*)>(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?(?:Эксперт|Expert)(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?(?:###FullName_AI###|\{\{candidate\.fio_short\}\})(?:(?!(?:<\/td>|<\/tr>))[\s\S])*?<\/td>/gi,
        `<td$1>${buildMacroCandidateSignCell(isEng)}</td>`
      );
      return nextTbl;
    }

    return tableHtml;
  });

  // Убираем отдельно стоящие дублирующие печати-картинки до или сразу после таблиц реквизитов/подписей (так как {{company.seal_img}} уже внутри ячейки)
  html = html
    .replace(/(?:<p[^>]*>\s*(?:<strong>)?\s*<img\b[^>]*>\s*(?:<\/strong>)?\s*<\/p>\s*)+(<table\b)/gi, "$1")
    .replace(/(<\/table>\s*)(?:<p[^>]*>\s*(?:<strong>)?\s*<img\b[^>]*>\s*(?:<\/strong>)?\s*<\/p>\s*)+/gi, "$1");

  // Страховка: если остались упоминания юрлица в тексте договора/приложений — также переводим на макрос
  html = html
    .replace(/(?:ООО|ТОО)\s*«РентРоп»/gi, macroChip("company.short_name"))
    .replace(/\bRentRop\s+Limited\b/gi, macroChip("company.short_name"))
    .replace(/\bRENTROP\s+LIMITED\b/g, macroChip("company.full_name"));

  // Добавляем разрывы страниц перед Приложениями и NDA, чтобы структура четко делилась на листы А4
  html = html.replace(
    /(<p[^>]*>\s*(?:<strong>)?\s*(?:Приложение\s*№|Соглашение\s*о\s*конфиденциальности|SCHEDULE\s*NO\.|CONFIDENTIALITY|NON-DISCLOSURE))/gi,
    `${PAGE_BREAK_HTML}$1`
  );
  // Убираем возможные дублирующие подряд разрывы страниц
  html = html.replace(
    /(<div data-page-break="true" class="contract-page-break"><span>Разрыв страницы \(новая страница A4\)<\/span><\/div>\s*){2,}/g,
    PAGE_BREAK_HTML
  );

  return sanitizeContractHtml(replacePlaceholdersWithMacros(html));
}

async function ensureSignatureAsset(
  companyId: string,
  kind: "seal" | "signature" | "logo",
  title: string,
  imageUrl: string
) {
  const existing = await queryGetPg<{ id: string; image_url: string }>(
    `SELECT id, image_url FROM company_contract_signatures WHERE company_id = ? AND kind = ? AND title = ? LIMIT 1`,
    [companyId, kind, title]
  );
  if (existing?.id) {
    if (existing.image_url !== imageUrl) {
      await executeProTalkQuery(
        `UPDATE company_contract_signatures SET image_url = ? WHERE id = ?`,
        [imageUrl, existing.id]
      );
    }
    return existing.image_url ? imageUrl : existing.image_url;
  }
  const created = await createCompanySignatureAsset(companyId, {
    kind,
    title,
    image_url: imageUrl,
  });
  return created.image_url;
}

export async function seedRentRopContractsAndRequisites() {
  await ensureContractsSchema();

  const company = await queryGetPg<any>(
    `SELECT id, name, logo_url FROM companies WHERE id = ? LIMIT 1`,
    [RENTROP_COMPANY_ID]
  );
  if (!company) {
    throw new Error(`Компания РентРОП (${RENTROP_COMPANY_ID}) не найдена в PostgreSQL`);
  }

  // 1. Скачиваем все 5 Google Docs DOCX и дедуплицируем уникальные медиа-файлы
  const downloadedDocs: Array<{
    meta: (typeof RENTROP_DOCS)[number];
    buffer: Buffer;
    imported: Awaited<ReturnType<typeof importContractBufferToHtml>>;
  }> = [];

  const shaToPersistentUrl = new Map<string, string>();
  const persistBySha = async (buf: Buffer, filename: string, mime: string, desc: string) => {
    const sha = crypto.createHash("sha256").update(buf).digest("hex");
    if (shaToPersistentUrl.has(sha)) return shaToPersistentUrl.get(sha)!;
    const saved = await persistMediaBufferToStorage(buf, filename, mime, RENTROP_OWNER_ID, desc);
    shaToPersistentUrl.set(sha, saved.url);
    return saved.url;
  };

  let logoBannerUrl = "";
  let logoSquareUrl = company.logo_url || "/files/11/rr-logo.png";
  let ruSealUrl = "";
  let kzSealUrl = "";
  let worldSealUrl = "";

  for (const docMeta of RENTROP_DOCS) {
    const exportUrl = `https://docs.google.com/document/d/${encodeURIComponent(docMeta.docId)}/export?format=docx`;
    const res = await fetch(exportUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; RobotRecruiter/1.0)" },
    });
    if (!res.ok) {
      throw new Error(`Не удалось скачать ${docMeta.title}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const zip = await JSZip.loadAsync(buf);
    const mediaKeys = Object.keys(zip.files).filter((k) => k.startsWith("word/media/") && !zip.files[k].dir);

    for (const mk of mediaKeys) {
      const mBuf = await zip.file(mk)!.async("nodebuffer");
      if (mBuf.length < 250) continue;
      const ext = mk.split(".").pop()?.toLowerCase() || "png";
      const sha = crypto.createHash("sha256").update(mBuf).digest("hex");

      // Классификация реальных медиа РентРОП по известным отпечаткам/размерам из документов
      const dimsW = mBuf.length >= 24 && mBuf[0] === 0x89 ? mBuf.readUInt32BE(16) : 0;
      const dimsH = mBuf.length >= 24 && mBuf[0] === 0x89 ? mBuf.readUInt32BE(20) : 0;

      if (ext === "jpg" || ext === "jpeg") {
        if (mBuf.length > 10000) {
          logoBannerUrl = await persistBySha(
            mBuf,
            `rentrop-header-banner-${sha.slice(0, 6)}.jpg`,
            "image/jpeg",
            "Брендинг-баннер РентРОП для колонтитула"
          );
        } else if (!logoSquareUrl || logoSquareUrl === "/files/11/rr-logo.png") {
          logoSquareUrl = await persistBySha(
            mBuf,
            `rentrop-logo-${sha.slice(0, 6)}.jpg`,
            "image/jpeg",
            "Квадратный логотип РентРОП"
          );
        }
      } else if (ext === "png") {
        if (docMeta.reqKey === "ru" && !ruSealUrl && mBuf.length > 50000) {
          ruSealUrl = await persistBySha(
            mBuf,
            `rentrop-ru-seal-${sha.slice(0, 6)}.png`,
            "image/png",
            "Печать и подпись ООО РентРоп"
          );
        } else if (docMeta.reqKey === "kz" && !kzSealUrl && dimsW === dimsH && dimsW >= 250) {
          kzSealUrl = await persistBySha(
            mBuf,
            `rentrop-kz-seal-${sha.slice(0, 6)}.png`,
            "image/png",
            "Печать ТОО РентРоп (Казахстан)"
          );
        } else if (docMeta.reqKey === "world" && !worldSealUrl && mBuf.length > 30000) {
          worldSealUrl = await persistBySha(
            mBuf,
            `rentrop-world-seal-${sha.slice(0, 6)}.png`,
            "image/png",
            "Печать и подпись RENTROP LIMITED"
          );
        }
      }
    }

    const imported = await importContractBufferToHtml(buf, `${docMeta.title}.docx`, {
      ownerId: RENTROP_OWNER_ID,
    });
    downloadedDocs.push({ meta: docMeta, buffer: buf, imported });
  }

  // 2. Регистрируем дедуплицированные логотипы, печати и подписи в библиотеке компании
  if (logoBannerUrl) {
    await ensureSignatureAsset(
      RENTROP_COMPANY_ID,
      "logo",
      "Брендинг-шапка РентРОП",
      logoBannerUrl
    );
  }
  if (logoSquareUrl) {
    await ensureSignatureAsset(
      RENTROP_COMPANY_ID,
      "logo",
      "Логотип РентРОП (знак)",
      logoSquareUrl
    );
  }
  if (ruSealUrl) {
    await ensureSignatureAsset(
      RENTROP_COMPANY_ID,
      "seal",
      "Печать и подпись ООО «РентРоп» (РФ)",
      ruSealUrl
    );
  }
  if (kzSealUrl) {
    await ensureSignatureAsset(
      RENTROP_COMPANY_ID,
      "seal",
      "Печать ТОО «РентРоп» (Казахстан)",
      kzSealUrl
    );
  }
  if (worldSealUrl) {
    await ensureSignatureAsset(
      RENTROP_COMPANY_ID,
      "seal",
      "Печать и подпись RENTROP LIMITED (Гонконг)",
      worldSealUrl
    );
  }

  // 3. Upsert 3 юридических профилей реквизитов для РентРОП
  const upsertRequisiteFixed = async (fixedId: string, body: Record<string, any>) => {
    const existing = await queryGetPg<{ id: string }>(
      `SELECT id FROM company_requisites WHERE id = ? AND company_id = ? LIMIT 1`,
      [fixedId, RENTROP_COMPANY_ID]
    );
    if (existing?.id) {
      return saveCompanyRequisite(RENTROP_COMPANY_ID, body, fixedId);
    }
    await saveCompanyRequisite(RENTROP_COMPANY_ID, body, undefined);
    // Переприсваиваем стабильный id только что созданной записи по title чтобы повторные запуски были 100% идемпотентны
    const created = await queryGetPg<{ id: string }>(
      `SELECT id FROM company_requisites WHERE company_id = ? AND title = ? ORDER BY created_at DESC LIMIT 1`,
      [RENTROP_COMPANY_ID, body.title]
    );
    if (created?.id && created.id !== fixedId) {
      await executeProTalkQuery(`UPDATE company_requisites SET id = ? WHERE id = ?`, [fixedId, created.id]);
    }
    return queryGetPg(`SELECT * FROM company_requisites WHERE id = ? LIMIT 1`, [fixedId]);
  };

  await upsertRequisiteFixed("req-rentrop-ru", {
    title: "ООО «РентРоп» (Россия)",
    country_code: "RU",
    country_name: "Россия",
    legal_form: "ООО",
    full_name: "Общество с ограниченной ответственностью «РентРоп»",
    short_name: "ООО «РентРоп»",
    inn: "7726477438",
    kpp: "772601001",
    ogrn: "1217700234157",
    legal_address: "г. Москва, ул. Сумская, д. 8, корп. 2, пом. 2, ком. 2",
    actual_address: "г. Москва, ул. Сумская, д. 8, корп. 2, пом. 2, ком. 2",
    bank_name: 'ООО "Банк Точка"',
    bik: "044525104",
    corr_account: "30101810745374525104",
    checking_account: "40702810120000031055",
    currency: "RUB",
    signer_fio: "Ваксман Ольга Юрьевна",
    signer_position: "Генеральный директор",
    authority_type: "charter",
    acting_basis: "Устав",
    phone: "+7 (499) 647-69-39",
    email: "info@rent-rop.com",
    website: "https://rent-rop.com",
    logo_url: logoBannerUrl || logoSquareUrl,
    seal_url: ruSealUrl,
    signature_url: ruSealUrl,
    is_default: true,
  });

  await upsertRequisiteFixed("req-rentrop-kz", {
    title: "ТОО «РентРоп» (Казахстан и СНГ)",
    country_code: "KZ",
    country_name: "Казахстан",
    legal_form: "ТОО",
    full_name: "Товарищество с ограниченной ответственностью «РентРоп»",
    short_name: "ТОО «РентРоп»",
    inn: "230140021230",
    kpp: "",
    ogrn: "230140021230",
    legal_address: "050000, Казахстан, г. Алматы, Бостандыгский район, ул. Сатпаева, д. 35 А, н.п 44",
    actual_address: "050000, Казахстан, г. Алматы, Бостандыгский район, ул. Сатпаева, д. 35 А, н.п 44",
    bank_name: 'АО "Банк ЦентрКредит"',
    bik: "KCJBKZKX",
    bank_swift: "KCJBKZKX",
    bank_iban: "KZ128562203128054697",
    corr_account: "30101810145250000974",
    checking_account: "KZ128562203128054697",
    currency: "KZT",
    signer_fio: "Гаврюшина Анна Алексеевна",
    signer_position: "Генеральный директор",
    authority_type: "charter",
    acting_basis: "Устав",
    phone: "+7 (707) 429-80-84",
    email: "info@rent-rop.com",
    website: "https://rent-rop.com",
    logo_url: logoBannerUrl || logoSquareUrl,
    seal_url: kzSealUrl,
    signature_url: kzSealUrl,
    is_default: false,
  });

  await upsertRequisiteFixed("req-rentrop-world", {
    title: "RentRop Limited (Гонконг / Весь мир)",
    country_code: "HK",
    country_name: "Гонконг / Международная",
    legal_form: "Limited",
    full_name: "RENTROP LIMITED",
    short_name: "RentRop Limited",
    inn: "77840108",
    kpp: "",
    ogrn: "77840108",
    legal_address: "ROOM 11 UNIT A 8/F GALAXY FACTORY BUILDING NO. 25-27 LUK HOP STREET SAN PO KONG KL",
    actual_address: "ROOM 11 UNIT A 8/F GALAXY FACTORY BUILDING NO. 25-27 LUK HOP STREET SAN PO KONG KL",
    bank_name:
      "Banking Circle S.A., Amerika Plads, 38, Copenhagen, Denmark, 2100 (EUR) / Community Federal Savings Bank, 89-16 Jamaica Ave, Woodhaven, NY, USA, 11421 (USD)",
    bik: "SXPYDKKK / CMFGUS33",
    bank_swift: "SXPYDKKK / CMFGUS33",
    bank_iban: "56545413 (EUR) / 8483206580 (USD)",
    corr_account: "",
    checking_account: "56545413 (EUR) / 8483206580 (USD)",
    currency: "USD / EUR",
    signer_fio: "Rakhmankulova Albina",
    signer_position: "General Director",
    authority_type: "constitutional",
    acting_basis: "Constitutional documents",
    phone: "+44 (7) 520637252",
    email: "Info@rent-rop.com",
    website: "https://rent-rop.com",
    logo_url: logoSquareUrl,
    seal_url: worldSealUrl,
    signature_url: worldSealUrl,
    is_default: false,
  });

  // 4. Upsert всех 5 шаблонов договоров в company_contract_templates
  const reqIdByKey: Record<string, string> = {
    ru: "req-rentrop-ru",
    kz: "req-rentrop-kz",
    world: "req-rentrop-world",
  };

  for (const item of downloadedDocs) {
    const { meta, imported } = item;
    const macroBodyHtml = macroizeCompanyPreambleAndTables(imported.html, meta.isEng);
    const headerHtml = meta.isEng
      ? `<p style="text-align: right;">${mediaMacroChip("company.logo_img", 120, 36)} Agreement No. ${macroChip("contract.number")} dated ${macroChip("contract.date")}</p>`
      : `<p style="text-align: right;">${mediaMacroChip("company.logo_img", 120, 36)} Договор № ${macroChip("contract.number")} от ${macroChip("contract.date")}</p>`;
    const footerHtml = `<p style="text-align: left;">${macroChip("company.short_name")} • ${macroChip("company.website")} • ${macroChip("company.email")}</p>`;
    const pageSettingsJson = JSON.stringify({
      ...DEFAULT_CONTRACT_PAGE_SETTINGS,
      ...(imported.pageSettings || {}),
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

    await executeProTalkQuery(
      `INSERT INTO company_contract_templates (
        id, public_id, company_id, project_id, requisite_id, contract_type, title, description,
        content_json, content_html, header_html, footer_html, page_settings_json,
        available_for_candidates, require_on_certificate, status, version, last_pdf_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, TRUE, FALSE, 'active', 1, '', NOW(), NOW())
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
        status = 'active',
        updated_at = NOW()`,
      [
        meta.id,
        meta.publicId,
        RENTROP_COMPANY_ID,
        RENTROP_ROP_PROJECT_ID,
        reqIdByKey[meta.reqKey],
        meta.contractType,
        meta.title,
        meta.description,
        macroBodyHtml,
        sanitizeContractHtml(headerHtml),
        sanitizeContractHtml(footerHtml),
        pageSettingsJson,
      ]
    );
  }

  const [reqs, sigs, tpls] = await Promise.all([
    queryAllPg(`SELECT id, title, inn, seal_url, logo_url FROM company_requisites WHERE company_id = ?`, [
      RENTROP_COMPANY_ID,
    ]),
    queryAllPg(`SELECT id, kind, title, image_url FROM company_contract_signatures WHERE company_id = ?`, [
      RENTROP_COMPANY_ID,
    ]),
    queryAllPg(
      `SELECT id, public_id, title, contract_type, requisite_id, LENGTH(content_html) AS html_len FROM company_contract_templates WHERE company_id = ?`,
      [RENTROP_COMPANY_ID]
    ),
  ]);

  return { requisites: reqs, signatures: sigs, templates: tpls };
}
