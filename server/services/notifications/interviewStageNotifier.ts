import type { PgDBWrapper } from "../../db";
import { buildEmployerCrmUrl } from "../telegram";
import { rememberCandidateOriginDomain } from "../telegramRich/core/landingLinks";

export type InterviewStageTitle = "Скрининг резюме" | "Чек-лист" | "Ситуации";

export async function resolveEmployerTargetForProject(
  db: PgDBWrapper,
  projRow: any,
  candidateRow?: any
): Promise<string> {
  const { resolveVacancyResponsibleEmployers } = await import("./vacancyResponsiblesResolver");
  const resList = await resolveVacancyResponsibleEmployers(db, projRow, candidateRow?.employer_id);
  return String(
    resList[0]?.public_id || resList[0]?.id || projRow?.responsible_employer_id || projRow?.employer_id || ""
  ).trim();
}

export async function notifyEmployerInterviewStage(
  db: PgDBWrapper,
  params: {
    projectId: string | number;
    projRow?: any;
    candidate: any;
    stageName: InterviewStageTitle;
    score: number;
    originDomain?: string | null;
  }
) {
  try {
    const { projectId, projRow, candidate, stageName, score, originDomain } = params;
    const effPid = String(projRow?.id || projectId || candidate?.project_id || "").trim();
    const resolvedProj =
      projRow ||
      (effPid
        ? await db.get(
            `SELECT id, public_id, slug, employer_id, responsible_employer_id, responsible_employer_ids, company_id, role_name, interview_pass_score, notifications_config
             FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
            [effPid, effPid]
          )
        : null);

    if (originDomain) {
      await rememberCandidateOriginDomain(db, candidate?.id || candidate?.public_id || candidate, originDomain);
    }

    const {
      loadCandidateRichSnapshot,
      buildInterviewStageRichPayload,
      buildInterviewStageBellMeta,
      sendVacancyTelegramRichNotification,
    } = await import("../telegramRich");

    const snap = await loadCandidateRichSnapshot(db, {
      candidateOrId: candidate,
      projectId: resolvedProj?.id || effPid,
      projRow: resolvedProj,
      includeAvatar: false,
      includeResumeMedia: stageName === "Скрининг резюме",
      includeAudioMedia: false,
      originDomain,
    });

    const roundedScore = Math.round(Number(score) || 0);
    const previewLink = buildEmployerCrmUrl(null, snap.candPub, snap.originDomain);
    const bellMeta = buildInterviewStageBellMeta(snap, stageName, roundedScore, previewLink);

    const { dispatchVacancyBellAndPushToResponsibles } = await import("./vacancyResponsiblesResolver");
    const { primaryLink } = await dispatchVacancyBellAndPushToResponsibles(db, {
      projectId: resolvedProj?.id || effPid,
      projRow: resolvedProj,
      fallbackEmpId: candidate?.employer_id || null,
      eventKey: "interview_stages",
      kind: "interview_stage",
      title: `${stageName}: ${snap.fullName} (${roundedScore}/100)`,
      body: `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Этап «${stageName}» оценён на ${roundedScore} из 100 баллов.`,
      linkBuilder: (pub) => buildEmployerCrmUrl(pub, snap.candPub, snap.originDomain),
      meta: bellMeta,
      pushImage: null,
    });

    if (resolvedProj?.id || effPid) {
      await sendVacancyTelegramRichNotification(
        db,
        String(resolvedProj?.id || effPid),
        (primaryEmpPub) => {
          const crmUrl = primaryEmpPub
            ? buildEmployerCrmUrl(primaryEmpPub, snap.candPub, snap.originDomain)
            : primaryLink;
          return buildInterviewStageRichPayload(snap, stageName, roundedScore, crmUrl);
        },
        {
          eventKey: "interview_stages",
          dedupKey: `stage_${snap.candPub}_${stageName}_${roundedScore}`,
        }
      );
    }
  } catch (err: any) {
    console.warn("[notifyEmployerInterviewStage] Notice:", err?.message || err);
  }
}

export async function notifyEmployerInterviewResult(
  db: PgDBWrapper,
  params: {
    projectId: string | number;
    projRow?: any;
    candidate: any;
    overallScore: number;
    passScore: number;
    passed: boolean;
    originDomain?: string | null;
  }
) {
  try {
    const { projectId, projRow, candidate, overallScore, passScore, passed, originDomain } = params;
    const effPid = String(projRow?.id || projectId || candidate?.project_id || "").trim();
    const resolvedProj =
      projRow ||
      (effPid
        ? await db.get(
            `SELECT id, public_id, slug, employer_id, responsible_employer_id, responsible_employer_ids, company_id, role_name, interview_pass_score, notifications_config
             FROM projects WHERE id = ? OR CAST(public_id AS TEXT) = ? LIMIT 1`,
            [effPid, effPid]
          )
        : null);

    if (originDomain) {
      await rememberCandidateOriginDomain(db, candidate?.id || candidate?.public_id || candidate, originDomain);
    }

    const {
      loadCandidateRichSnapshot,
      buildInterviewResultRichPayload,
      buildInterviewResultBellMeta,
      sendVacancyTelegramRichNotification,
    } = await import("../telegramRich");

    const snap = await loadCandidateRichSnapshot(db, {
      candidateOrId: candidate,
      projectId: resolvedProj?.id || effPid,
      projRow: resolvedProj,
      includeAvatar: Boolean(passed),
      includeResumeMedia: true,
      includeAudioMedia: true,
      originDomain,
    });

    const roundedOverall = Math.round(Number(overallScore) || 0);
    const eventKey = passed ? "interview_success" : "interview_reject";
    const previewLink = buildEmployerCrmUrl(null, snap.candPub, snap.originDomain);
    const bellMeta = buildInterviewResultBellMeta(snap, passed, roundedOverall, passScore, previewLink);

    const { dispatchVacancyBellAndPushToResponsibles } = await import("./vacancyResponsiblesResolver");
    const { primaryLink } = await dispatchVacancyBellAndPushToResponsibles(db, {
      projectId: resolvedProj?.id || effPid,
      projRow: resolvedProj,
      fallbackEmpId: candidate?.employer_id || null,
      eventKey,
      kind: eventKey,
      title: passed
        ? `Интервью Успех: ${snap.fullName} (${roundedOverall}/100)`
        : `Интервью Отказ: ${snap.fullName} (${roundedOverall}/100)`,
      body: `Компания «${snap.links.companyName}», вакансия «${snap.links.vacancyName}». Итог трёх этапов: ${roundedOverall} из 100 (проходной: ${passScore}). Статус: ${
        passed ? "Рекомендован к обучению" : "Ниже проходного порога"
      }.`,
      linkBuilder: (pub) => buildEmployerCrmUrl(pub, snap.candPub, snap.originDomain),
      meta: bellMeta,
      pushImage: passed ? snap.avatarPublicUrl || null : null,
    });

    if (resolvedProj?.id || effPid) {
      await sendVacancyTelegramRichNotification(
        db,
        String(resolvedProj?.id || effPid),
        (primaryEmpPub) => {
          const crmUrl = primaryEmpPub
            ? buildEmployerCrmUrl(primaryEmpPub, snap.candPub, snap.originDomain)
            : primaryLink;
          return buildInterviewResultRichPayload(snap, passed, roundedOverall, passScore, crmUrl);
        },
        {
          eventKey,
          dedupKey: `result_${snap.candPub}_${eventKey}_${roundedOverall}`,
        }
      );
    }
  } catch (err: any) {
    console.warn("[notifyEmployerInterviewResult] Notice:", err?.message || err);
  }
}
