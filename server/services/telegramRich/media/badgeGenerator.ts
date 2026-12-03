import type { PgDBWrapper } from "../../../db";
import type { RichMediaAttachment } from "../core/types";
import { resolveStorageAsset } from "./storageResolver";
import { preparePhotoAttachment } from "./mediaConverter";

const DEFAULT_PLATFORM_LOGO_RE =
  /(\/files\/11\/|\/files\/110\/|\/files\/1\/|rr-logo\.png|pwa-512x512|pwa-192x192|favicon\.|GgMpJwQ9JCkYKglyGHQMDkIGOR0fDho9PCs3F1wJCj8mZg4Y)/i;

/**
 * Resolves custom company brand logo for collages ONLY when the company actually uploaded its own logo.
 * Never returns standard platform RR logos so they never replace or clutter candidate avatars.
 */
export async function resolveBrandOrCertificatePhoto(
  db: PgDBWrapper | null | undefined,
  companyLogoUrl?: string | null,
  companyName?: string
): Promise<RichMediaAttachment | null> {
  const raw = String(companyLogoUrl || "").trim();
  if (!raw || raw.toLowerCase() === "null" || DEFAULT_PLATFORM_LOGO_RE.test(raw)) {
    return null;
  }

  const asset = await resolveStorageAsset(db, raw, `logo_${companyName || "company"}`);
  const prepared = await preparePhotoAttachment(asset, `logo_${companyName || "company"}`);
  if (!prepared) return null;

  return {
    id: "badge",
    type: "photo",
    buffer: prepared.buffer,
    filename: prepared.filename,
    mimeType: prepared.mimeType,
  };
}
