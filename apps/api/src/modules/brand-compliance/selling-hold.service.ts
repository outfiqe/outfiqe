import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { BrandVerificationStatus, PolicyDocumentType } from "#generated/prisma/enums.js";
import logger from "#lib/winston.utils.js";
import { POLICY_AUDIENCE } from "#modules/policies/policy.constants.js";
import { policyRepository } from "#modules/policies/policy.repository.js";
import { resolveDocumentRequirements } from "#modules/policies/policy.utils.js";
import { describeError } from "#redis/redis.utils.js";

import { BRAND_SELLING_ENFORCEMENT_KEY } from "./selling-hold.constants.js";

const isEnforced = async (): Promise<boolean> => {
  const setting = await prisma.appSetting.findUnique({
    where: { key: BRAND_SELLING_ENFORCEMENT_KEY },
    select: { value: true },
  });
  return setting?.value === true;
};

const buildClearedBrandWhere = async (): Promise<Prisma.BrandWhereInput> => {
  const publishedVersions = await policyRepository.listPublishedSummaries([
    PolicyDocumentType.SELLER_AGREEMENT,
  ]);
  const sellerAgreement = resolveDocumentRequirements(
    [POLICY_AUDIENCE.BRAND],
    publishedVersions,
    new Date(),
  ).find((requirement) => requirement.isInForce);

  return {
    verification: { is: { status: BrandVerificationStatus.VERIFIED } },
    ...(sellerAgreement
      ? {
          policyAcceptances: {
            some: { policyVersionId: { in: sellerAgreement.satisfyingVersionIds } },
          },
        }
      : {}),
  };
};

export const sellingHoldService = {
  isEnforced,

  buildClearedBrandWhere,

  async setEnforced(enforced: boolean, updatedById: string): Promise<void> {
    await prisma.appSetting.upsert({
      where: { key: BRAND_SELLING_ENFORCEMENT_KEY },
      create: { key: BRAND_SELLING_ENFORCEMENT_KEY, value: enforced, updatedById },
      update: { value: enforced, updatedById },
    });
    await this.refresh();
  },

  async refresh(brandId?: string): Promise<void> {
    try {
      await this.recompute(brandId);
    } catch (error) {
      logger.error(
        `Selling hold refresh failed for ${brandId ?? "all brands"}: ${describeError(error)}`,
      );
    }
  },

  async recompute(brandId?: string): Promise<{ held: number; released: number }> {
    const scope: Prisma.BrandWhereInput = brandId ? { id: brandId } : {};

    if (!(await isEnforced())) {
      const { count: released } = await prisma.brand.updateMany({
        where: { ...scope, sellingHeldAt: { not: null } },
        data: { sellingHeldAt: null },
      });
      return { held: 0, released };
    }

    const cleared = await buildClearedBrandWhere();
    const [{ count: held }, { count: released }] = await prisma.$transaction([
      prisma.brand.updateMany({
        where: { ...scope, sellingHeldAt: null, NOT: cleared },
        data: { sellingHeldAt: new Date() },
      }),
      prisma.brand.updateMany({
        where: { ...scope, ...cleared, sellingHeldAt: { not: null } },
        data: { sellingHeldAt: null },
      }),
    ]);
    return { held, released };
  },
};
