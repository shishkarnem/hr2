// @vitest-environment node
import { describe, it, expect } from "vitest";
import { extractCleanUrl, isExternalWebPageUrl } from "./storageResolver";
import {
  buildNewCandidateRichPayload,
  buildNewCandidateBellMeta,
} from "../templates/recruiting/newCandidateRich";
import type { LoadedCandidateSnapshot } from "../templates/recruiting/candidateDataLoader";

describe("telegramRich/media/storageResolver & newCandidate rules", () => {
  it("extracts clean URL from prose resume strings and detects external HTML pages vs downloadable files", () => {
    const dirty = "Ссылка на моё резюме https://hh.ru/resume/abc123 Отправлено с телефона";
    const cleaned = extractCleanUrl(dirty);
    expect(cleaned).toBe("https://hh.ru/resume/abc123");
    expect(isExternalWebPageUrl(cleaned!)).toBe(true);

    expect(isExternalWebPageUrl("https://file.pro-talk.ru/tgf/resume.pdf")).toBe(false);
    expect(extractCleanUrl("/files/12345/resume.docx")).toBe("/files/12345/resume.docx");
  });

  it("never includes candidate avatar in new_candidate Rich notification or Bell meta", () => {
    const snap: LoadedCandidateSnapshot = {
      candId: "cand_1",
      candPub: "9001",
      fullName: "Измайлова Арина Алексеевна",
      cand: { id: "cand_1", public_id: "9001", full_name: "Измайлова Арина Алексеевна" },
      proj: { id: "proj_1", role_name: "Руководитель отдела продаж (РОП)" },
      comp: { id: "comp_1", name: "РентРОП", slug: "rentrop" },
      links: {
        companyId: "comp_1",
        companyName: "РентРОП",
        companyUrl: "https://hr-rr.ru/comrentrop",
        vacancyId: "proj_1",
        vacancyName: "Руководитель отдела продаж (РОП)",
        vacancyUrl: "https://hr-rr.ru/comrentrop/vac400055",
      },
      contacts: {
        phone: "+79991234567",
        email: "arina@example.com",
        telegram: "arina_tg",
      },
      avatarMedia: {
        id: "avatar",
        type: "photo",
        buffer: Buffer.from("fakeimg"),
        filename: "avatar.jpg",
      },
      avatarPublicUrl: "https://hr-rr.ru/files/avatar.jpg",
      resumeMedia: {
        id: "resume",
        type: "document",
        buffer: Buffer.from("%PDF-1.4"),
        filename: "resume.pdf",
      },
      resumePublicUrl: "https://hr-rr.ru/files/resume.pdf",
      resumeFilename: "resume.pdf",
      resumeIsExternal: false,
      audioMedia: null,
      audioPublicUrl: null,
    };

    const payload = buildNewCandidateRichPayload(snap, "https://hr-rr.ru/emp1/crm?candidate=9001");
    expect(payload.media?.some((m) => m.type === "photo")).toBe(false);
    expect(payload.markdown).not.toContain("tg://photo?id=avatar");
    expect(payload.markdown).toContain(`<tg-document src="tg://document?id=resume"/>`);
    expect(payload.markdown).toContain(`https://hr-rr.ru/comrentrop`);
    expect(payload.markdown).toContain(`https://hr-rr.ru/comrentrop/vac400055`);
    expect(payload.markdown).toContain(`text="+79991234567"`);

    const bellMeta = buildNewCandidateBellMeta(snap, "https://hr-rr.ru/emp1/crm?candidate=9001");
    expect(bellMeta.avatar_url).toBeUndefined();
    expect(bellMeta.company_name).toBe("РентРОП");
    expect(bellMeta.vacancy_name).toBe("Руководитель отдела продаж (РОП)");
  });
});
