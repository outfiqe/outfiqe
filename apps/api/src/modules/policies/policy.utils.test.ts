import { addDays } from "date-fns/addDays";
import { subDays } from "date-fns/subDays";
import { describe, expect, it } from "vitest";

import { PolicyDocumentType, UserRole } from "#generated/prisma/enums.js";

import { POLICY_AUDIENCE } from "./policy.constants.js";
import type { PublishedVersionSummary } from "./policy.types.js";
import {
  isRequirementSatisfied,
  listDocumentTypesForAudiences,
  listEligibleAudiences,
  resolveDocumentRequirements,
  toPendingDocument,
} from "./policy.utils.js";

const NOW = new Date("2026-06-15T00:00:00.000Z");

const publishedVersion = (
  versionNumber: number,
  {
    effectiveAt = subDays(NOW, 1),
    requiresReacceptance = false,
    documentType = PolicyDocumentType.TERMS_OF_SERVICE,
  }: Partial<PublishedVersionSummary> = {},
): PublishedVersionSummary => ({
  id: `${documentType}-${versionNumber}`,
  documentType,
  versionNumber,
  title: `Version ${versionNumber}`,
  effectiveAt,
  requiresReacceptance,
});

const resolveTerms = (versions: PublishedVersionSummary[]) => {
  const [requirement] = resolveDocumentRequirements([POLICY_AUDIENCE.USER], versions, NOW);
  if (!requirement) throw new Error("expected a requirement");
  return requirement;
};

const termsId = (versionNumber: number) =>
  `${PolicyDocumentType.TERMS_OF_SERVICE}-${versionNumber}`;

describe("resolveDocumentRequirements", () => {
  it("requires nothing when no version is published", () => {
    expect(resolveDocumentRequirements([POLICY_AUDIENCE.USER], [], NOW)).toEqual([]);
  });

  it("is satisfied by the first version or any later one when none asks for re-acceptance", () => {
    const requirement = resolveTerms([publishedVersion(2), publishedVersion(1)]);

    expect(requirement.satisfyingVersionIds).toEqual([termsId(1), termsId(2)]);
    expect(requirement.currentVersion.versionNumber).toBe(2);
    expect(requirement.isInForce).toBe(true);
  });

  it("starts from the latest effective version that asks for re-acceptance", () => {
    const requirement = resolveTerms([
      publishedVersion(1),
      publishedVersion(2, { requiresReacceptance: true }),
      publishedVersion(3, { requiresReacceptance: true }),
      publishedVersion(4),
    ]);

    expect(requirement.satisfyingVersionIds).toEqual([termsId(3), termsId(4)]);
  });

  it("keeps the earlier requirement until a future version takes effect, and allows early acceptance", () => {
    const requirement = resolveTerms([
      publishedVersion(1),
      publishedVersion(2, { requiresReacceptance: true, effectiveAt: addDays(NOW, 7) }),
    ]);

    expect(requirement.satisfyingVersionIds).toEqual([termsId(1), termsId(2)]);
    expect(requirement.currentVersion.versionNumber).toBe(1);
  });

  it("is not in force while the only published version has not taken effect", () => {
    const requirement = resolveTerms([publishedVersion(1, { effectiveAt: addDays(NOW, 7) })]);

    expect(requirement.isInForce).toBe(false);
    expect(requirement.satisfyingVersionIds).toEqual([termsId(1)]);
  });

  it("treats a version effective exactly now as in force", () => {
    expect(resolveTerms([publishedVersion(1, { effectiveAt: NOW })]).isInForce).toBe(true);
  });

  it("only resolves the document types of the requested audiences", () => {
    const requirements = resolveDocumentRequirements(
      [POLICY_AUDIENCE.BRAND],
      [
        publishedVersion(1),
        publishedVersion(1, { documentType: PolicyDocumentType.SELLER_AGREEMENT }),
        publishedVersion(1, { documentType: PolicyDocumentType.COOKIE_POLICY }),
      ],
      NOW,
    );

    expect(requirements.map(({ documentType }) => documentType)).toEqual([
      PolicyDocumentType.SELLER_AGREEMENT,
    ]);
  });
});

describe("requirement helpers", () => {
  it("accepts any satisfying version", () => {
    const requirement = resolveTerms([publishedVersion(1), publishedVersion(2)]);

    expect(isRequirementSatisfied(requirement, new Set([termsId(2)]))).toBe(true);
    expect(isRequirementSatisfied(requirement, new Set(["another-version"]))).toBe(false);
  });

  it("describes the current version as the pending document", () => {
    expect(toPendingDocument(resolveTerms([publishedVersion(1)]))).toMatchObject({
      documentType: PolicyDocumentType.TERMS_OF_SERVICE,
      audience: POLICY_AUDIENCE.USER,
      versionId: termsId(1),
      versionNumber: 1,
    });
  });

  it("lists the document types behind each audience", () => {
    expect(listDocumentTypesForAudiences([POLICY_AUDIENCE.USER, POLICY_AUDIENCE.CREATOR])).toEqual([
      PolicyDocumentType.TERMS_OF_SERVICE,
      PolicyDocumentType.PRIVACY_POLICY,
      PolicyDocumentType.CREATOR_TERMS,
    ]);
  });

  it("maps the community audience to the community guidelines", () => {
    expect(listDocumentTypesForAudiences([POLICY_AUDIENCE.COMMUNITY])).toEqual([
      PolicyDocumentType.COMMUNITY_GUIDELINES,
    ]);
  });

  it("limits audiences by account role", () => {
    expect(listEligibleAudiences(UserRole.CUSTOMER)).toEqual([
      POLICY_AUDIENCE.USER,
      POLICY_AUDIENCE.CREATOR,
      POLICY_AUDIENCE.COMMUNITY,
    ]);
    expect(listEligibleAudiences(UserRole.BRAND_OWNER, [POLICY_AUDIENCE.BRAND])).toEqual([
      POLICY_AUDIENCE.BRAND,
    ]);
    for (const role of [UserRole.ADMIN, UserRole.RIDER, UserRole.TENANT_STAFF]) {
      expect(listEligibleAudiences(role)).toEqual([]);
    }
  });
});
