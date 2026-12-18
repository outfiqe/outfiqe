import { randomUUID } from "node:crypto";

import { subDays } from "date-fns/subDays";

import { prisma } from "#db/prisma.js";
import {
  BrandRole,
  PolicyDocumentType,
  PolicyVersionStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";

import { createUser } from "./auth-fixtures.js";
import { uniquePhone } from "./unique-values.js";

export const publishPolicyVersion = async (
  documentType: PolicyDocumentType,
  {
    versionNumber = 1,
    requiresReacceptance = false,
    effectiveAt = subDays(new Date(), 1),
  }: { versionNumber?: number; requiresReacceptance?: boolean; effectiveAt?: Date } = {},
) =>
  prisma.policyVersion.create({
    data: {
      documentType,
      versionNumber,
      title: `${documentType} ${versionNumber}`,
      body: "## Heading\n\nParagraph text.",
      requiresReacceptance,
      effectiveAt,
      publishedAt: new Date(),
      status: PolicyVersionStatus.PUBLISHED,
      createdById: randomUUID(),
    },
  });

export const publishUserAgreements = async (): Promise<string[]> => {
  const terms = await publishPolicyVersion(PolicyDocumentType.TERMS_OF_SERVICE);
  const privacy = await publishPolicyVersion(PolicyDocumentType.PRIVACY_POLICY);
  return [terms.id, privacy.id];
};

export const createSignedInUser = async (role: UserRole = UserRole.CUSTOMER) => {
  const { user } = await createUser();
  await prisma.user.update({ where: { id: user.id }, data: { role } });
  const { accessToken } = generateTokenpair({ sub: user.id, role });
  return { userId: user.id, email: user.email, authHeader: `Bearer ${accessToken}` };
};

export const createSignedInBrandMember = async (
  membershipRole: BrandRole = BrandRole.OWNER,
  existingBrandId?: string,
) => {
  const session = await createSignedInUser(UserRole.BRAND_OWNER);
  const brandId =
    existingBrandId ??
    (
      await prisma.brand.create({
        data: {
          name: "Agreement Test Brand",
          contactName: "Brand Contact",
          email: `brand-${randomUUID()}@outfiqe.test`,
          phone: uniquePhone(),
          instagram: "@agreement.test",
        },
      })
    ).id;
  await prisma.brandMembership.create({
    data: { userId: session.userId, brandId, role: membershipRole },
  });
  return { ...session, brandId };
};
