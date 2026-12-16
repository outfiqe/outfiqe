import type { Request } from "express";

import type { PolicyDocumentType, UserRole } from "#generated/prisma/enums.js";

import {
  DOCUMENT_TYPES_BY_AUDIENCE,
  ELIGIBLE_AUDIENCES_BY_ROLE,
  type PolicyAudience,
  USER_AGENT_MAX_LENGTH,
} from "./policy.constants.js";
import type {
  AcceptanceRequestContext,
  DocumentRequirement,
  PendingDocument,
  PublishedVersionSummary,
} from "./policy.types.js";

const resolveDocumentRequirement = (
  audience: PolicyAudience,
  documentType: PolicyDocumentType,
  publishedVersions: PublishedVersionSummary[],
  now: Date,
): DocumentRequirement | null => {
  const oldestFirst = publishedVersions
    .filter((version) => version.documentType === documentType)
    .sort((left, right) => left.versionNumber - right.versionNumber);
  const [firstPublished] = oldestFirst;
  if (!firstPublished) return null;

  const effectiveVersions = oldestFirst.filter(
    (version) => version.effectiveAt.getTime() <= now.getTime(),
  );
  const oldestSatisfying =
    effectiveVersions.filter((version) => version.requiresReacceptance).at(-1) ?? firstPublished;

  return {
    documentType,
    audience,
    currentVersion: effectiveVersions.at(-1) ?? firstPublished,
    satisfyingVersionIds: oldestFirst
      .filter((version) => version.versionNumber >= oldestSatisfying.versionNumber)
      .map((version) => version.id),
    isInForce: effectiveVersions.length > 0,
  };
};

export const resolveDocumentRequirements = (
  audiences: readonly PolicyAudience[],
  publishedVersions: PublishedVersionSummary[],
  now: Date,
): DocumentRequirement[] =>
  audiences.flatMap((audience) =>
    DOCUMENT_TYPES_BY_AUDIENCE[audience].flatMap(
      (documentType) =>
        resolveDocumentRequirement(audience, documentType, publishedVersions, now) ?? [],
    ),
  );

export const listDocumentTypesForAudiences = (
  audiences: readonly PolicyAudience[],
): PolicyDocumentType[] => audiences.flatMap((audience) => DOCUMENT_TYPES_BY_AUDIENCE[audience]);

export const listEligibleAudiences = (
  role: UserRole,
  requestedAudiences?: readonly PolicyAudience[],
): PolicyAudience[] =>
  ELIGIBLE_AUDIENCES_BY_ROLE[role].filter(
    (audience) => !requestedAudiences || requestedAudiences.includes(audience),
  );

export const isRequirementSatisfied = (
  { satisfyingVersionIds }: DocumentRequirement,
  acceptedVersionIds: ReadonlySet<string>,
): boolean => satisfyingVersionIds.some((versionId) => acceptedVersionIds.has(versionId));

export const toPendingDocument = ({
  documentType,
  audience,
  currentVersion,
}: DocumentRequirement): PendingDocument => ({
  documentType,
  audience,
  versionId: currentVersion.id,
  versionNumber: currentVersion.versionNumber,
  title: currentVersion.title,
  effectiveAt: currentVersion.effectiveAt,
});

export const toAcceptanceRequestContext = (req: Request): AcceptanceRequestContext => ({
  ipAddress: req.ip ?? null,
  userAgent: req.headers["user-agent"]?.slice(0, USER_AGENT_MAX_LENGTH) ?? null,
});
