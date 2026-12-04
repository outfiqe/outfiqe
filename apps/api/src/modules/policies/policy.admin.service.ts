import { PolicyDocumentType } from "#generated/prisma/enums.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { sellingHoldService } from "#modules/brand-compliance/selling-hold.service.js";

import { acceptanceRepository } from "./acceptance.repository.js";
import {
  EFFECTIVE_AT_PAST_TOLERANCE_MS,
  POLICY_AUDIENCE,
  type PolicyAudience,
} from "./policy.constants.js";
import { policyErrors } from "./policy.errors.js";
import { policyRepository } from "./policy.repository.js";
import type {
  AdminAcceptancesQuery,
  CreateDraftBody,
  UpdateDraftBody,
  VersionHistoryQuery,
} from "./policy.schemas.js";
import type {
  AcceptanceCount,
  AcceptancePage,
  AdminAcceptanceRecord,
  AdminPolicyVersion,
  AdminPolicyVersionSummary,
  VersionNumberPage,
} from "./policy.types.js";
import { listDocumentTypesForAudiences, resolveDocumentRequirements } from "./policy.utils.js";

const ALL_AUDIENCES: PolicyAudience[] = Object.values(POLICY_AUDIENCE);

const requireVersion = async (versionId: string): Promise<AdminPolicyVersion> => {
  const version = await policyRepository.findById(versionId);
  if (!version) throw policyErrors.versionNotFound();
  return version;
};

const requireAppliedToDraft = async (versionId: string, wasApplied: boolean): Promise<void> => {
  if (wasApplied) return;
  await requireVersion(versionId);
  throw policyErrors.versionNotDraft();
};

const resolveEffectiveAt = (requestedEffectiveAt: string | undefined, now: Date): Date => {
  if (!requestedEffectiveAt) return now;

  const effectiveAt = new Date(requestedEffectiveAt);
  if (now.getTime() - effectiveAt.getTime() > EFFECTIVE_AT_PAST_TOLERANCE_MS) {
    throw policyErrors.effectiveAtInPast();
  }
  return effectiveAt.getTime() < now.getTime() ? now : effectiveAt;
};

export const policyAdminService = {
  listVersions(
    documentType: PolicyDocumentType,
    query: VersionHistoryQuery,
  ): Promise<VersionNumberPage<AdminPolicyVersionSummary>> {
    return policyRepository.listAllVersions(documentType, query);
  },

  getVersion: requireVersion,

  async createDraft(
    documentType: PolicyDocumentType,
    draft: CreateDraftBody,
    actorUserId: string,
  ): Promise<AdminPolicyVersion> {
    try {
      return await policyRepository.createDraft(documentType, draft, actorUserId);
    } catch (error) {
      if (isUniqueConstraintError(error)) throw policyErrors.draftAlreadyExists();
      throw error;
    }
  },

  async updateDraft(versionId: string, changes: UpdateDraftBody): Promise<AdminPolicyVersion> {
    await requireAppliedToDraft(versionId, await policyRepository.updateDraft(versionId, changes));
    return requireVersion(versionId);
  },

  async deleteDraft(versionId: string): Promise<AdminPolicyVersion> {
    const version = await requireVersion(versionId);
    await requireAppliedToDraft(versionId, await policyRepository.deleteDraft(versionId));
    return version;
  },

  async publish(
    versionId: string,
    requestedEffectiveAt: string | undefined,
    actorUserId: string,
  ): Promise<AdminPolicyVersion> {
    const publishedAt = new Date();
    const wasPublished = await policyRepository.publishDraft(versionId, {
      effectiveAt: resolveEffectiveAt(requestedEffectiveAt, publishedAt),
      publishedAt,
      publishedById: actorUserId,
    });
    await requireAppliedToDraft(versionId, wasPublished);
    const version = await requireVersion(versionId);
    if (version.documentType === PolicyDocumentType.SELLER_AGREEMENT) {
      await sellingHoldService.refresh();
    }
    return version;
  },

  listAcceptances(query: AdminAcceptancesQuery): Promise<AcceptancePage<AdminAcceptanceRecord>> {
    return acceptanceRepository.listForAdmin(query);
  },

  async countAcceptances(): Promise<{ counts: AcceptanceCount[] }> {
    const publishedVersions = await policyRepository.listPublishedSummaries(
      listDocumentTypesForAudiences(ALL_AUDIENCES),
    );
    const requirementsInForce = resolveDocumentRequirements(
      ALL_AUDIENCES,
      publishedVersions,
      new Date(),
    ).filter((requirement) => requirement.isInForce);

    const counts = await Promise.all(
      requirementsInForce.map(
        async ({ documentType, audience, currentVersion, satisfyingVersionIds }) => {
          const { subjectCount, acceptedCount } = await acceptanceRepository.countSubjects(
            audience,
            satisfyingVersionIds,
          );
          return {
            documentType,
            versionId: currentVersion.id,
            versionNumber: currentVersion.versionNumber,
            acceptedCount,
            pendingCount: subjectCount - acceptedCount,
          };
        },
      ),
    );
    return { counts };
  },
};
