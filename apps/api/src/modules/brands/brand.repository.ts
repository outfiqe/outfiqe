import { prisma } from "#db/prisma.js";
import {
  type AccountStatus,
  BrandRole,
  MembershipStatus,
  ProductStatus,
} from "#generated/prisma/enums.js";
import { RESPONSIVE_IMAGE_ASSET_SELECT } from "#lib/responsive-image.utils.js";
import type { DbClient } from "#types/db.types.js";

import type {
  BrandProfile,
  BrandRecord,
  BrandWithImageAssets,
  BrandWithProductCount,
  BrandWorkspaceAccess,
  UpdateBrandInput,
} from "./brand.types.js";

const withImageAssets = {
  bannerImageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT },
  avatarImageAsset: { select: RESPONSIVE_IMAGE_ASSET_SELECT },
};

const withApprovedProductCount = {
  _count: { select: { products: { where: { status: ProductStatus.APPROVED } } } },
  ...withImageAssets,
};

export const brandRepository = {
  async findByMemberUserId(userId: string): Promise<BrandProfile | null> {
    const membership = await prisma.brandMembership.findFirst({
      where: { userId },
      include: { brand: true },
    });

    if (!membership) return null;

    return { brand: membership.brand, membershipRole: membership.role };
  },

  async findById(id: string, client: DbClient = prisma): Promise<BrandWithImageAssets | null> {
    return client.brand.findUnique({ where: { id }, include: withImageAssets });
  },

  async findOwnerUserId(brandId: string): Promise<string | null> {
    const membership = await prisma.brandMembership.findFirst({
      where: { brandId, role: BrandRole.OWNER },
      select: { userId: true },
    });
    return membership?.userId ?? null;
  },

  async findManyByIds(ids: string[], q?: string): Promise<BrandRecord[]> {
    if (ids.length === 0) return [];
    return prisma.brand.findMany({
      where: { id: { in: ids }, ...(q ? { name: { contains: q, mode: "insensitive" } } : {}) },
    });
  },

  async update(client: DbClient, id: string, updates: UpdateBrandInput): Promise<BrandRecord> {
    return client.brand.update({ where: { id }, data: updates });
  },

  async countApprovedProducts(brandId: string): Promise<number> {
    return prisma.product.count({ where: { brandId, status: ProductStatus.APPROVED } });
  },

  async listPublic(params: {
    cursor?: string;
    limit: number;
    q?: string;
  }): Promise<BrandWithProductCount[]> {
    const rows = await prisma.brand.findMany({
      where: params.q ? { name: { contains: params.q, mode: "insensitive" } } : undefined,
      include: withApprovedProductCount,
      orderBy: [{ followerCount: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
    });
    return rows.map(({ _count, ...brand }) => ({ ...brand, productCount: _count.products }));
  },

  async countAll(q?: string): Promise<number> {
    return prisma.brand.count({
      where: q ? { name: { contains: q, mode: "insensitive" } } : undefined,
    });
  },

  async findWorkspaceAccess(
    userId: string,
    organizationId: string,
  ): Promise<BrandWorkspaceAccess | null> {
    const membership = await prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
      select: {
        status: true,
        organization: { select: { linkedBrandId: true } },
        role: { select: { permissions: { select: { permissionKey: true } } } },
      },
    });
    if (!membership?.organization.linkedBrandId) return null;

    return {
      brandId: membership.organization.linkedBrandId,
      isActiveMember: membership.status === MembershipStatus.ACTIVE,
      permissionKeys: membership.role.permissions.map(({ permissionKey }) => permissionKey),
    };
  },

  async listBrandIdsUserWorksFor(
    userId: string,
    brandIds: string[],
    client: DbClient = prisma,
  ): Promise<string[]> {
    const workedForBrands = await client.brand.findMany({
      where: {
        id: { in: brandIds },
        linkedOrganization: {
          memberships: { some: { userId, status: MembershipStatus.ACTIVE } },
        },
      },
      select: { id: true },
    });
    return workedForBrands.map(({ id }) => id);
  },

  async listBrandIdsUserWorksForAmongProducts(
    userId: string,
    productIds: string[],
    client: DbClient = prisma,
  ): Promise<string[]> {
    const workedForBrands = await client.brand.findMany({
      where: {
        products: { some: { id: { in: productIds } } },
        linkedOrganization: {
          memberships: { some: { userId, status: MembershipStatus.ACTIVE } },
        },
      },
      select: { id: true },
    });
    return workedForBrands.map(({ id }) => id);
  },

  async findAccountStatus(brandId: string): Promise<AccountStatus | null> {
    const brand = await prisma.brand.findUnique({
      where: { id: brandId },
      select: { accountStatus: true },
    });
    return brand?.accountStatus ?? null;
  },
};
