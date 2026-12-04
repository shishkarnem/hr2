import http from "http";
import express from "express";
import { describe, expect, it } from "vitest";
import {
  declineActingBasis,
  declineRussianFio,
  declineRussianPosition,
  formatShortFio,
} from "../../../../src/lib/contracts/russianDeclension";
import {
  isSafeContractMediaUrl,
  sanitizeContractHtml,
} from "../../../../src/lib/contracts/contractSanitizer";
import {
  buildPreambleBlockHtml,
  buildSidesRequisitesTableHtml,
  buildSignaturesBlockHtml,
  extractUsedMacroKeys,
  getCandidateInputFieldsForTemplate,
  resolveContractMacrosInHtml,
} from "../../../../src/lib/contracts/contractMacros";
import {
  extractGoogleDocId,
  importContractBufferToHtml,
  importContractFromGoogleDocsUrl,
} from "../../../services/contracts/contractImportService";
import { parseRequisiteCardText } from "../../../../src/lib/contracts/jurisdictions/requisiteTextParser";
import { parseProTalkStructuredFallback } from "../../../services/dadata/requisitesAiExtractor";
import { attachContractCollabWebSocketServer } from "../../../services/contracts/contractCollabWs";
import { contractsRouter } from "../contractsRoutes";

describe("Russian FIO & Position Declension", () => {
  it("declines male, female, invariant, and hyphenated FIO correctly", () => {
    expect(declineRussianFio("Иванов Иван Иванович", "genitive")).toBe("Иванова Ивана Ивановича");
    expect(declineRussianFio("Иванов Иван Иванович", "dative")).toBe("Иванову Ивану Ивановичу");
    expect(declineRussianFio("Иванов Иван Иванович", "instrumental")).toBe("Ивановым Иваном Ивановичем");

    expect(declineRussianFio("Петрова Анна Сергеевна", "genitive")).toBe("Петровой Анны Сергеевны");
    expect(declineRussianFio("Петрова Анна Сергеевна", "dative")).toBe("Петровой Анне Сергеевне");
    expect(declineRussianFio("Петрова Анна Сергеевна", "instrumental")).toBe("Петровой Анной Сергеевной");

    expect(declineRussianFio("Коваленко Тарас Григорьевич", "genitive")).toBe("Коваленко Тараса Григорьевича");
    expect(declineRussianFio("Салтыков-Щедрин Михаил Евграфович", "genitive")).toBe(
      "Салтыкова-Щедрина Михаила Евграфовича"
    );
  });

  it("formats short FIO, position and acting basis", () => {
    expect(formatShortFio("Смирнов Алексей Петрович")).toBe("Смирнов А.П.");
    expect(declineRussianPosition("Генеральный директор", "genitive")).toBe("Генерального директора");
    expect(declineActingBasis("Устав")).toBe("Устава");
    expect(declineActingBasis("Доверенность № 12")).toBe("Доверенности № 12");
  });

  it("extracts full requisites including bank accounts, addresses, phone, email and website from card text", () => {
    const sample = [
      "ООО «РентРоп»",
      "ИНН: 7726477438 / КПП: 772601001",
      "ОГРН: 1217700234157",
      "Юридический адрес: 115191, г. Москва, Духовской пер., д. 17, стр. 15",
      "Почтовый адрес: 117587, г. Москва, ул. Сумская, д. 8",
      "Банк: ООО \"Банк Точка\"",
      "БИК: 044525104",
      "Р/с: 40702810120000031055",
      "К/с: 30101810745374525104",
      "Телефон: +7 (499) 647-69-39",
      "Email: info@rent-rop.com",
      "Сайт: rent-rop.com",
    ].join("\n");

    const parsed = parseRequisiteCardText(sample);
    expect(parsed.short_name).toBe("ООО «РентРоп»");
    expect(parsed.inn).toBe("7726477438");
    expect(parsed.kpp).toBe("772601001");
    expect(parsed.ogrn).toBe("1217700234157");
    expect(parsed.bik).toBe("044525104");
    expect(parsed.checking_account).toBe("40702810120000031055");
    expect(parsed.corr_account).toBe("30101810745374525104");
    expect(parsed.legal_address).toContain("Духовской пер.");
    expect(parsed.actual_address).toContain("Сумская");
    expect(parsed.phone).toContain("499");
    expect(parsed.email).toBe("info@rent-rop.com");
    expect(parsed.website).toBe("https://rent-rop.com");
  });

  it("splits single-line LLC card cleanly without merging addresses or bank details", () => {
    const singleLine =
      "Полное наименование организации Общество с ограниченной ответственностью «Весна» " +
      "ЮРИДИЧЕСКИЙ АДРЕС 123456, г. Москва, ул. Подвойского, д. 14, стр. 7 " +
      "Почтовый адрес 123456, г. Москва, ул. Подвойского, д. 14, стр. 7 " +
      "ИНН 7712345678 КПП 779101001 БИК 044521234 " +
      "Р/С 40702810123450101230 в Московский банк ПАО Сбербанк г. Москва " +
      "К/С 30101234500000000225 ОКПО 12345678 ОКАТО 87654321000 ОКВЭД (основной) 18.15 " +
      "ОГРН 1047712345678 Генеральный директор Петров Сергей Петрович " +
      "Электронная почта info@vesna.ru Телефон +7 (495) 123-45-67 Сайт vesna.ru";

    const parsed = parseRequisiteCardText(singleLine);
    expect(parsed.full_name).toBe("Общество с ограниченной ответственностью «Весна»");
    expect(parsed.short_name).toBe("ООО «Весна»");
    expect(parsed.legal_address).toBe("123456, г. Москва, ул. Подвойского, д. 14, стр. 7");
    expect(parsed.actual_address).toBe("123456, г. Москва, ул. Подвойского, д. 14, стр. 7");
    expect(parsed.bank_name).toBe("Московский банк ПАО Сбербанк г. Москва");
    expect(parsed.inn).toBe("7712345678");
    expect(parsed.kpp).toBe("779101001");
    expect(parsed.bik).toBe("044521234");
    expect(parsed.checking_account).toBe("40702810123450101230");
    expect(parsed.corr_account).toBe("30101234500000000225");
    expect(parsed.okpo).toBe("12345678");
    expect(parsed.okato).toBe("87654321000");
    expect(parsed.okved).toBe("18.15");
    expect(parsed.ogrn).toBe("1047712345678");
    expect(parsed.signer_position).toBe("Генеральный директор");
    expect(parsed.signer_fio).toBe("Петров Сергей Петрович");
    expect(parsed.email).toBe("info@vesna.ru");
    expect(parsed.website).toBe("https://vesna.ru");
  });

  it("parses ProTalk Markdown table fallback cleanly and ignores placeholder phrases", () => {
    const protalkMd = `### Реквизиты компании

| Поле | Значение |
|---|---|
| Полное наименование | Общество с ограниченной ответственностью «Весна» |
| Сокращённое наименование | Не указано |
| Страна / юрисдикция | Россия (RU) |
| ОПФ | Общество с ограниченной ответственностью (ООО) |
| ИНН / Tax ID | 7712345678 |
| КПП | 779101001 |
| ОГРН / Reg No | 1047712345678 |
| Юридический адрес | 123456, г. Москва, ул. Подвойского, д. 14, стр. 7 |
| Почтовый адрес | 123456, г. Москва, ул. Подвойского, д. 14, стр. 7 |
| Фактический адрес | Не указан |
| Банк | Московский банк ПАО «Сбербанк», г. Москва |
| БИК | 044521234 |
| SWIFT | Не указан |
| Расчётный счёт | 40702810123450101230 |
| IBAN | Не указан |
| Корреспондентский счёт | 30101234500000000225 |
| Валюта счёта | Не указана |
| Подписант | Петров Сергей Петрович, генеральный директор |
| Полномочия подписанта | Указана должность генерального директора; основание и объём полномочий отдельно не указаны |
| Электронная почта | info@vesna.ru |
| Телефон | +749512345678 |
| Сайт | www.vesna.ru |
| ОКПО | 12345678 |
| ОКАТО | 87654321000 |
| ОКВЭД (основной) | 18.15 |`;

    const parsed = parseProTalkStructuredFallback(protalkMd)!;
    expect(parsed).toBeTruthy();
    expect(parsed.country_code).toBe("RU");
    expect(parsed.full_name).toBe("Общество с ограниченной ответственностью «Весна»");
    expect(parsed.short_name).toBeUndefined();
    expect(parsed.bank_name).toBe("Московский банк ПАО «Сбербанк», г. Москва");
    expect(parsed.bik).toBe("044521234");
    expect(parsed.checking_account).toBe("40702810123450101230");
    expect(parsed.corr_account).toBe("30101234500000000225");
    expect(parsed.actual_address).toBe("123456, г. Москва, ул. Подвойского, д. 14, стр. 7");
    expect(parsed.signer_fio).toBe("Петров Сергей Петрович");
    expect(parsed.signer_position).toBe("Генеральный директор");
    expect(parsed.acting_basis).toBeUndefined();
    expect(parsed.bank_swift).toBeUndefined();
    expect(parsed.currency).toBeUndefined();
    expect(parsed.extra_fields).toEqual({ okpo: "12345678", okato: "87654321000", okved: "18.15" });
  });
});

describe("Contract Sanitizer, Macros & Legal Blocks", () => {
  it("strips dangerous XSS payloads while preserving safe legal HTML", () => {
    const dirty =
      `<h2 onclick="alert(1)">Договор</h2><script>evil()</script>` +
      `<a href="javascript:alert(2)">Ссылка</a>` +
      `<img src="https://file.pro-talk.ru/tgf/1/seal.png" onerror="steal()" />`;
    const clean = sanitizeContractHtml(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:alert");
    expect(clean).toContain("<h2>Договор</h2>");
    expect(clean).toContain("https://file.pro-talk.ru/tgf/1/seal.png");
    expect(isSafeContractMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeContractMediaUrl("https://file.pro-talk.ru/tgf/1/sig.png")).toBe(true);
  });

  it("extracts used macros and builds candidate input fields dynamically", () => {
    const html = `
      <p>{{company.full_name}} и <span data-macro="candidate.fio_genitive">{{candidate.fio_genitive}}</span></p>
      <p>ИНН {{candidate.inn}}, паспорт {{candidate.passport_series}} {{candidate.passport_number}}</p>
    `;
    const keys = extractUsedMacroKeys([html]);
    expect(keys).toContain("company.full_name");
    expect(keys).toContain("candidate.fio_genitive");
    expect(keys).toContain("candidate.inn");

    const candFields = getCandidateInputFieldsForTemplate([html]);
    const fieldKeys = candFields.map((f) => f.key);
    expect(fieldKeys).toEqual(["fio", "inn", "passport_series", "passport_number"]);
  });

  it("resolves macros including declined names and images", () => {
    const html = `<p>В лице {{company.signer_fio_genitive}} и {{candidate.fio_instrumental}} {{company.seal_img}}</p>`;
    const resolved = resolveContractMacrosInHtml(html, {
      requisite: {
        signer_fio: "Соколов Дмитрий Андреевич",
        seal_url: "https://file.pro-talk.ru/tgf/test/seal.png",
      },
      candidateExtra: {
        fio: "Волкова Елена Викторовна",
      },
    });
    expect(resolved).toContain("Соколова Дмитрия Андреевича");
    expect(resolved).toContain("Волковой Еленой Викторовной");
    expect(resolved).toContain("https://file.pro-talk.ru/tgf/test/seal.png");
  });

  it("honors custom data-width-px and data-height-px on media macro tokens", () => {
    const html =
      `<p><span data-macro="company.seal_img" data-width-px="180" data-height-px="180">{{company.seal_img}}</span>` +
      `<span data-macro="candidate.signature_img" data-width-px="220" data-height-px="96">{{candidate.signature_img}}</span></p>`;
    const resolved = resolveContractMacrosInHtml(html, {
      requisite: {
        seal_url: "https://file.pro-talk.ru/tgf/test/seal-180.png",
      },
      candidateSignatureUrl: "https://file.pro-talk.ru/tgf/test/cand-sig.png",
    });
    expect(resolved).toContain("https://file.pro-talk.ru/tgf/test/seal-180.png");
    expect(resolved).toContain("width:180px;height:180px;");
    expect(resolved).toContain("https://file.pro-talk.ru/tgf/test/cand-sig.png");
    expect(resolved).toContain("width:220px;height:96px;");
  });

  it("builds valid sanitized legal blocks for preamble, requisites table and signatures", () => {
    const preamble = buildPreambleBlockHtml();
    const borderlessTable = buildSidesRequisitesTableHtml(true);
    const sigs = buildSignaturesBlockHtml();
    expect(preamble).toContain("{{company.full_name}}");
    expect(preamble).toContain("{{candidate.fio}}");
    expect(borderlessTable).toContain("border: none;");
    expect(sigs).toContain("{{company.seal_img}}");
    expect(sigs).toContain("{{candidate.signature_img}}");
  });
});

describe("Contract Import Service & SSRF Guards", () => {
  it("converts TXT UTF-8 buffer into clean indented paragraphs and blocks unsupported extensions", async () => {
    const res = await importContractBufferToHtml(Buffer.from("Пункт 1. Общие положения", "utf8"), "dogovor.txt");
    expect(res.format).toBe("txt");
    expect(res.html).toContain("Пункт 1. Общие положения");

    await expect(importContractBufferToHtml(Buffer.from("abc"), "malware.exe")).rejects.toThrow();
  });

  it("imports RTF (with Unicode escapes) and sanitized HTML files safely", async () => {
    const rtfInput = `{\\rtf1\\ansi\\deff0 {\\fonttbl{\\f0 Arial;}} \\u1044?\\u1086?\\u1075?\\u1086?\\u1074?\\u1086?\\u1088? \\par \\b Пункт 1\\b0 }`;
    const rtfRes = await importContractBufferToHtml(Buffer.from(rtfInput, "utf8"), "contract.rtf");
    expect(rtfRes.format).toBe("rtf");
    expect(rtfRes.html).toContain("Договор");
    expect(rtfRes.html).toContain("Пункт 1");

    const htmlInput = `<html><body><h1>Договор</h1><script>alert("xss")</script><p>Условия работы</p></body></html>`;
    const htmlRes = await importContractBufferToHtml(Buffer.from(htmlInput, "utf8"), "draft.html");
    expect(htmlRes.format).toBe("html");
    expect(htmlRes.html).toContain("<h1>Договор</h1>");
    expect(htmlRes.html).toContain("Условия работы");
    expect(htmlRes.html).not.toContain("<script");
  });

  it("validates Google Docs URL strictly (SSRF protection)", async () => {
    expect(extractGoogleDocId("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit")).toBe(
      "1AbCdEfGhIjKlMnOpQrStUvWxYz"
    );
    expect(extractGoogleDocId("http://127.0.0.1:3000/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz")).toBeNull();
    expect(extractGoogleDocId("https://evil.example.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz")).toBeNull();

  await expect(
      importContractFromGoogleDocsUrl("http://169.254.169.254/latest/meta-data/")
    ).rejects.toThrow();
  });

  it("parses DOCX side-by-side & key-value requisite tables, rowspan colwidths, split macros, and header/footer", async () => {
    const JSZip = (await import("jszip")).default;
    const { adaptRentRopRfHtmlForZolushkaCmo } = await import(
      "../../../services/contracts/macroizer/zolushkaContractsSeed"
    );

    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
        <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
        <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
      </Types>`
    );
    zip.file(
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>`
    );
    zip.file(
      "word/_rels/document.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
        <Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
      </Relationships>`
    );
    zip.file(
      "word/header1.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p><w:r><w:t>{{company.short_name}}</w:t></w:r></w:p>
      </w:hdr>`
    );
    zip.file(
      "word/footer1.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:p><w:r><w:t>{{company.short_name}} • {{company.website}} • {{company.email}}</w:t></w:r></w:p>
      </w:ftr>`
    );
    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>г. Москва</w:t></w:r></w:p>
          <w:p><w:r><w:t>1.1. Оказание услуг по направлению</w:t></w:r></w:p>
          <w:tbl>
            <w:tblGrid><w:gridCol w:w="4800"/><w:gridCol w:w="4800"/></w:tblGrid>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Компания</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Эксперт</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc>
                <w:p><w:r><w:t>###FullName###</w:t></w:r></w:p>
                <w:p><w:r><w:t>ИНН: {{</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>company.inn</w:t></w:r><w:r><w:t>}}</w:t></w:r></w:p>
                <w:p><w:r><w:t>БИК: </w:t></w:r></w:p>
                <w:p><w:r><w:t>р/с: ###RS###</w:t></w:r></w:p>
                <w:p><w:r><w:t>к/с: 30101810745374525104</w:t></w:r></w:p>
                <w:p><w:r><w:t>Банк: ###Bank###</w:t></w:r></w:p>
                <w:p><w:r><w:t>Сайт: https://rent-rop.com</w:t></w:r></w:p>
              </w:tc>
              <w:tc>
                <w:p><w:r><w:t>ФИО: ИП Иванов Иван Иванович</w:t></w:r></w:p>
                <w:p><w:r><w:t>ИНН: </w:t></w:r></w:p>
              </w:tc>
            </w:tr>
          </w:tbl>
          <w:tbl>
            <w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="5100"/></w:tblGrid>
            <w:tr>
              <w:tc><w:p><w:r><w:t>Наименование организации</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>ООО «РентРоп»</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:p><w:t>ИНН</w:t></w:p></w:tc>
              <w:tc><w:p><w:t>7726477438</w:t></w:p></w:tc>
            </w:tr>
          </w:tbl>
          <w:tbl>
            <w:tblGrid><w:gridCol w:w="1800"/><w:gridCol w:w="3000"/><w:gridCol w:w="4800"/></w:tblGrid>
            <w:tr>
              <w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>Пункт</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Параметр</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Описание</w:t></w:r></w:p></w:tc>
            </w:tr>
            <w:tr>
              <w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>
              <w:tc><w:p><w:r><w:t>KPI</w:t></w:r></w:p></w:tc>
              <w:tc><w:p><w:r><w:t>Лидогенерация</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        </w:body>
      </w:document>`
    );

    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    const imported = await importContractBufferToHtml(buffer, "test-contract.docx");

    // 1. Split formatting inside {{company.inn}}, legacy ### tokens & sample values became clean macro chips
    expect(imported.html).toContain('data-macro="company.full_name"');
    expect(imported.html).toContain('data-macro="company.inn"');
    expect(imported.html).toContain('data-macro="company.bik"');
    expect(imported.html).toContain('data-macro="company.checking_account"');
    expect(imported.html).toContain('data-macro="company.corr_account"');
    expect(imported.html).toContain('data-macro="company.bank_name"');
    expect(imported.html).toContain('data-macro="company.website"');
    expect(imported.html).not.toContain("###FullName###");
    expect(imported.html).not.toContain("7726477438");

    // 2. Rowspan table keeps colwidth aligned on Row 2 (gridCol 2=3000 -> ~200px, gridCol 3=4800 -> ~320px, NOT shifted to col 1)
    const tables = imported.html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];
    expect(tables.length).toBe(3);
    const rowspanTableRows = tables[2].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
    expect(rowspanTableRows.length).toBe(2);
    const row2Widths = Array.from(rowspanTableRows[1].matchAll(/colwidth="(\d+)"/gi)).map((m) => Number(m[1]));
    expect(row2Widths.length).toBe(2);
    expect(row2Widths[1]).toBeGreaterThan(row2Widths[0]);

    // 3. Header & Footer macros extracted
    expect(imported.headerHtml).toContain('data-macro="company.short_name"');
    expect(imported.footerHtml).toContain('data-macro="company.website"');
    expect(imported.footerHtml).toContain('data-macro="company.email"');

    // 4. Adapt for Zolushka CMO and resolve against ООО «Весна»
    const zolushkaHtml = adaptRentRopRfHtmlForZolushkaCmo(imported.html);
    const resolvedBody = resolveContractMacrosInHtml(zolushkaHtml, {
      company: { name: "Золушка", logo_url: "/files/36/logotip-zolushka.png" },
      vacancy: { role_name: "Директор по маркетингу и PR (CMO)", salary_terms: "KPI и фикс" },
      requisite: {
        short_name: "ООО «Весна»",
        full_name: "Общество с ограниченной ответственностью «Весна»",
        inn: "7712345678",
        kpp: "779101001",
        ogrn: "1047712345678",
        legal_address: "123456, г. Москва, ул. Подвойского, д. 14, стр. 7",
        bank_name: "ПАО «Сбербанк»",
        bik: "044521234",
        checking_account: "40702810123450101230",
        corr_account: "30101234500000000225",
        signer_position: "Генеральный директор",
        signer_fio: "Петров Сергей Петрович",
        email: "info@vesna.ru",
        website: "https://www.vesna.ru",
      },
    });
    const resolvedFooter = resolveContractMacrosInHtml(imported.footerHtml || "", {
      requisite: {
        short_name: "ООО «Весна»",
        website: "https://www.vesna.ru",
        email: "info@vesna.ru",
      },
    });

    expect(resolvedBody).toContain("Общество с ограниченной ответственностью «Весна»");
    expect(resolvedBody).toContain("7712345678");
    expect(resolvedBody).toContain("40702810123450101230");
    expect(resolvedBody).toContain("Директор по маркетингу и PR (CMO)");
    expect(resolvedBody).not.toMatch(/\{\{company\.[^}]+\}\}/);
    expect(resolvedBody).not.toMatch(/РентРоп|7726477438/i);
    expect(resolvedFooter).toContain("ООО «Весна» • https://www.vesna.ru • info@vesna.ru");
  });
});

describe("Contracts Router & WebSocket Collab Auth Guards", () => {
  it("rejects unauthenticated access to employer, candidate, collab, and WebSocket endpoints", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api", contractsRouter);

    const server = http.createServer(app);
    attachContractCollabWebSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as any).port;

    try {
      const r1 = await fetch(`http://127.0.0.1:${port}/api/companies/non-existent-co/contracts/workspace`);
      expect([401, 404]).toContain(r1.status);

      const r2 = await fetch(`http://127.0.0.1:${port}/api/candidate/contracts/available`);
      expect(r2.status).toBe(401);

      const r3 = await fetch(`http://127.0.0.1:${port}/api/candidate/contracts/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: "tpl-1" }),
      });
      expect(r3.status).toBe(401);

      const r4 = await fetch(`http://127.0.0.1:${port}/api/companies/co-1/contracts/templates/tpl-1/versions`);
      expect([401, 403, 404]).toContain(r4.status);

      const r5 = await fetch(`http://127.0.0.1:${port}/api/companies/co-1/contracts/templates/tpl-1/comments`);
      expect([401, 403, 404]).toContain(r5.status);

      const r6 = await fetch(`http://127.0.0.1:${port}/api/companies/co-1/contracts/dadata/party`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "7707083893", countryCode: "RU" }),
      });
      expect([401, 403, 404]).toContain(r6.status);

      const r7 = await fetch(`http://127.0.0.1:${port}/api/companies/co-1/contracts/requisites/parse-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: "ООО Тест ИНН 7707083893" }),
      });
      expect([401, 403, 404]).toContain(r7.status);

      // Verify /ws/contracts upgrade rejects missing token cleanly
      const wsRejected = await new Promise<boolean>((resolve) => {
        const { WebSocket } = require("ws");
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/contracts?companyId=co-1&templateId=tpl-1`);
        ws.on("error", () => resolve(true));
        ws.on("unexpected-response", () => resolve(true));
        ws.on("open", () => {
          ws.close();
          resolve(false);
        });
      });
      expect(wsRejected).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 60000);
});
