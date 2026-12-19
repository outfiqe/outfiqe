import { HTTP_STATUS } from "#constants/http.constants.js";
import { BrandRole, type PolicyAcceptanceSource } from "#generated/prisma/enums.js";
import { sellingHoldService } from "#modules/brand-compliance/selling-hold.service.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import type { DbClient } from "#types/db.types.js";

import { acceptanceRepository } from "./acceptance.repository.js";
import {
  AUDIENCES_ASKED_ONLY_ON_REQUEST,
  CREATOR_TERMS_SUBJECT_STATUSES,
  POLICY_AUDIENCE,
  type PolicyAudience,
} from "./policy.constants.js";
import { policyErrors } from "./policy.errors.js";
import { policyRepository } from "./policy.repository.js";
import type { AcceptPoliciesBody, OwnAcceptancesQuery } from "./policy.schemas.js";
import type {
  AcceptancePage,
  AcceptanceRequestContext,
  AgreementStatus,
  DocumentRequirement,
  OwnAcceptanceRecord,
  PendingDocument,
  PolicyPrincipal,
} from "./policy.types.js";
import {
  isRequirementSatisfied,
  listDocumentTypesForAudiences,
  listEligibleAudiences,
  resolveDocumentRequirements,
  toPendingDocument,
} from "./policy.utils.js";

type AccountCreationRecord = AcceptanceRequestContext & {
  userId: string;
  versionIds: string[];
  source: PolicyAcceptanceSource;
};

const resolveRequirements = async (audiences: PolicyAudience[]): Promise<DocumentRequirement[]> => {
  if (audiences.length === 0) return [];
  const publishedVersions = await policyRepository.listPublishedSummaries(
    listDocumentTypesForAudiences(audiences),
  );
  return resolveDocumentRequirements(audiences, publishedVersions, new Date());
};

const resolveRequirementsInForce = async (
  audiences: PolicyAudience[],
): Promise<DocumentRequirement[]> => {
  const requirements = await resolveRequirements(audiences);
  return requirements.filter((requirement) => requirement.isInForce);
};

const listUnsatisfied = async (
  userId: string,
  requirements: DocumentRequirement[],
): Promise<PendingDocument[]> => {
  if (requirements.length === 0) return [];

  const needsBrand = requirements.some(({ audience }) => audience === POLICY_AUDIENCE.BRAND);
  const profile = needsBrand ? await brandRepository.findByMemberUserId(userId) : null;
  const brandId = profile?.brand.id ?? null;
  const applicable = requirements.filter(
    ({ audience }) => audience !== POLICY_AUDIENCE.BRAND || brandId !== null,
  );

  const { userVersionIds, brandVersionIds } = await acceptanceRepository.findAcceptedVersionIds(
    { userId, brandId },
    applicable.flatMap(({ satisfyingVersionIds }) => satisfyingVersionIds),
  );

  return applicable
    .filter((requirement) => {
      const acceptedVersionIds =
        requirement.audience === POLICY_AUDIENCE.BRAND ? brandVersionIds : userVersionIds;
      return !isRequirementSatisfied(requirement, acceptedVersionIds);
    })
    .map(toPendingDocument);
};

const isCreatorTermsSubject = async (userId: string): Promise<boolean> => {
  const user = await userRepository.findById(userId);
  return Boolean(user && CREATOR_TERMS_SUBJECT_STATUSES.includes(user.creatorStatus));
};

const getStatus = async (
  { userId, role }: PolicyPrincipal,
  requestedAudience?: PolicyAudience,
): Promise<AgreementStatus> => {
  const audiences = listEligibleAudiences(
    role,
    requestedAudience ? [requestedAudience] : undefined,
  ).filter(
    (audience) =>
      requestedAudience !== undefined || !AUDIENCES_ASKED_ONLY_ON_REQUEST.includes(audience),
  );
  const requirements = await resolveRequirementsInForce(audiences);
  const hasCreatorRequirement = requirements.some(
    ({ audience }) => audience === POLICY_AUDIENCE.CREATOR,
  );
  const includesCreatorTerms = hasCreatorRequirement && (await isCreatorTermsSubject(userId));

  return {
    pendingDocuments: await listUnsatisfied(
      userId,
      requirements.filter(
        ({ audience }) => audience !== POLICY_AUDIENCE.CREATOR || includesCreatorTerms,
      ),
    ),
  };
};

export const policyAcceptanceService = {
  getStatus,

  async listPendingDocuments(
    { userId, role }: PolicyPrincipal,
    audiences: readonly PolicyAudience[],
  ): Promise<PendingDocument[]> {
    const requirements = await resolveRequirementsInForce(listEligibleAudiences(role, audiences));
    return listUnsatisfied(userId, requirements);
  },

  async listPendingBrandDocumentsForBrand(brandId: string): Promise<PendingDocument[]> {
    const ownerUserId = await brandRepository.findOwnerUserId(brandId);
    if (!ownerUserId) throw policyErrors.brandAgreementPending();
    const requirements = await resolveRequirementsInForce([POLICY_AUDIENCE.BRAND]);
    return listUnsatisfied(ownerUserId, requirements);
  },

  listOwnAcceptances(
    userId: string,
    query: OwnAcceptancesQuery,
  ): Promise<AcceptancePage<OwnAcceptanceRecord>> {
    return acceptanceRepository.listForUser(userId, query);
  },

  async accept(
    principal: PolicyPrincipal,
    { versionIds, signatoryName, signatoryRole, source }: AcceptPoliciesBody,
    requestContext: AcceptanceRequestContext,
  ): Promise<AgreementStatus> {
    const { userId, role } = principal;
    const requirements = await resolveRequirements(listEligibleAudiences(role));

    const selections = [...new Set(versionIds)].map((policyVersionId) => {
      const requirement = requirements.find(({ satisfyingVersionIds }) =>
        satisfyingVersionIds.includes(policyVersionId),
      );
      if (!requirement) throw policyErrors.versionNotAcceptable();
      return { policyVersionId, isForBrand: requirement.audience === POLICY_AUDIENCE.BRAND };
    });

    const acceptsForBrand = selections.some(({ isForBrand }) => isForBrand);
    const profile = acceptsForBrand ? await brandRepository.findByMemberUserId(userId) : null;
    if (acceptsForBrand && profile?.membershipRole !== BrandRole.OWNER) {
      throw policyErrors.brandOwnerRequired();
    }
    if (acceptsForBrand && !(signatoryName && signatoryRole)) {
      throw policyErrors.signatoryRequired();
    }

    await acceptanceRepository.createMany(
      selections.map(({ policyVersionId, isForBrand }) => ({
        ...requestContext,
        policyVersionId,
        userId,
        brandId: isForBrand ? (profile?.brand.id ?? null) : null,
        signatoryName: isForBrand ? (signatoryName ?? null) : null,
        signatoryRole: isForBrand ? (signatoryRole ?? null) : null,
        source,
      })),
    );
    if (profile) await sellingHoldService.refresh(profile.brand.id);

    return getStatus(principal);
  },

  async assertUserAgreementsAccepted(
    acceptedVersionIds: string[] = [],
    audiences: PolicyAudience[] = [POLICY_AUDIENCE.USER],
  ): Promise<string[]> {
    const requirements = await resolveRequirementsInForce(audiences);
    const offeredVersionIds = new Set(acceptedVersionIds);

    const missing = requirements.filter(
      (requirement) => !isRequirementSatisfied(requirement, offeredVersionIds),
    );
    if (missing.length > 0) {
      throw policyErrors.agreementRequired(missing.map(toPendingDocument), HTTP_STATUS.BAD_REQUEST);
    }

    return requirements.flatMap(({ satisfyingVersionIds }) =>
      satisfyingVersionIds.filter((versionId) => offeredVersionIds.has(versionId)),
    );
  },

  async recordAccountCreation(
    { userId, versionIds, source, ipAddress, userAgent }: AccountCreationRecord,
    client: DbClient,
  ): Promise<void> {
    await acceptanceRepository.createMany(
      versionIds.map((policyVersionId) => ({
        policyVersionId,
        userId,
        brandId: null,
        signatoryName: null,
        signatoryRole: null,
        source,
        ipAddress,
        userAgent,
      })),
      client,
    );
  },
};
