import type { RichMessagePayload, RichNotificationMeta } from "../../core/types";
import {
  escRich,
  tgButtonRow,
  tgButtonUrl,
  tgDetails,
  tgDocument,
} from "../../core/markdownBuilder";
import {
  renderHtmlCompanyVacancyLines,
  renderRichCompanyVacancyHeader,
} from "../../core/landingLinks";
import {
  buildCandidateContactsHtml,
  type LoadedCandidateSnapshot,
} from "./candidateDataLoader";

/**
 * Builds the Rich notification for `new_candidate`.
 * STRICT RULE: Never attaches candidate avatar on new registration/application,
 * because candidates upload avatars later in their personal cabinet.
 */
export function buildNewCandidateRichPayload(
  snap: LoadedCandidateSnapshot,
  crmUrl: string,
  sourceLabel = "Форма регистрации"
): RichMessagePayload {
  const header = renderRichCompanyVacancyHeader(snap.links);
  const contactsHtml = buildCandidateContactsHtml(snap.contacts);
  const media = snap.resumeMedia ? [snap.resumeMedia] : [];

  const detailsParts: string[] = [];
  if (contactsHtml) detailsParts.push(contactsHtml);
  detailsParts.push(`📌 <b>Способ отклика:</b> ${escRich(sourceLabel)}`);
  detailsParts.push(`🆔 <b>ID кандидата:</b> ${escRich(snap.candPub)}`);

  if (snap.resumeMedia) {
    detailsParts.push(`📎 <b>Прикреплённое резюме:</b>\n\n${tgDocument(snap.resumeMedia.id)}`);
  } else if (snap.resumePublicUrl) {
    detailsParts.push(
      `🔗 <b>Резюме:</b> ${tgButtonUrl("Открыть резюме по ссылке", snap.resumePublicUrl)}`
    );
  }

  const bottomButtons: string[] = [tgButtonUrl("🎯 Открыть кандидата в CRM", crmUrl, "primary")];
  if (snap.contacts.telegram) {
    bottomButtons.push(tgButtonUrl("💬 Написать в Telegram", `https://t.me/${snap.contacts.telegram}`));
  }

  const markdown = [
    `🔔 <b>Новый отклик на вакансию</b>`,
    `👤 <b>Кандидат:</b> ${escRich(snap.fullName)}`,
    header,
    tgDetails("Контакты и данные отклика", detailsParts.join("\n\n"), false),
    tgButtonRow(bottomButtons, "center"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const fallbackHtml = [
    `🔔 <b>Новый кандидат!</b>`,
    `👤 ${escRich(snap.fullName)}`,
    renderHtmlCompanyVacancyLines(snap.links),
    snap.contacts.email ? `📧 ${escRich(snap.contacts.email)}` : "",
    snap.contacts.phone ? `📞 ${escRich(snap.contacts.phone)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    markdown,
    media,
    fallbackHtml,
    fallbackButton: { text: "👤 Открыть кандидата в CRM", url: crmUrl },
  };
}

export function buildNewCandidateBellMeta(
  snap: LoadedCandidateSnapshot,
  crmUrl: string,
  sourceLabel = "Форма регистрации"
): RichNotificationMeta {
  return {
    candidate_id: snap.candPub,
    candidate_name: snap.fullName,
    project_id: snap.links.vacancyId,
    company_name: snap.links.companyName,
    company_url: snap.links.companyUrl,
    vacancy_name: snap.links.vacancyName,
    vacancy_url: snap.links.vacancyUrl,
    // Intentionally NO avatar_url on new_candidate
    resume_url: snap.resumePublicUrl,
    resume_name: snap.resumeFilename,
    resume_is_external: snap.resumeIsExternal,
    contacts: snap.contacts,
    crm_url: crmUrl,
    sections: [
      {
        title: "Параметры отклика",
        items: [
          `Способ отклика: ${sourceLabel}`,
          `ID кандидата: #${snap.candPub}`,
        ],
        expanded: true,
      },
    ],
  };
}
