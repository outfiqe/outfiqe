import { prisma } from "#db/prisma.js";
import { AccountStatus } from "#generated/prisma/enums.js";

export const logisticsCoverageRepository = {
  async listActiveHubsInCountry(countryCode: string): Promise<{ id: string; name: string }[]> {
    return prisma.hub.findMany({
      where: { countryCode, isActive: true },
      select: { id: true, name: true },
    });
  },

  async listPricedLocationIds(countryCode: string): Promise<string[]> {
    const assignments = await prisma.deliveryZoneLocation.findMany({
      where: { zone: { countryCode } },
      select: { locationId: true },
    });
    return assignments.map(({ locationId }) => locationId);
  },

  async listBrandPickupSites(
    countryCode: string,
  ): Promise<{ brandId: string; locationId: string | null }[]> {
    return prisma.brandPickupLocation.findMany({
      where: {
        countryCode,
        isDefault: true,
        isActive: true,
        brand: { accountStatus: AccountStatus.ACTIVE },
      },
      select: { brandId: true, locationId: true },
    });
  },

  async findBrandNamesByIds(brandIds: readonly string[]): Promise<{ id: string; name: string }[]> {
    return prisma.brand.findMany({
      where: { id: { in: [...brandIds] } },
      select: { id: true, name: true },
    });
  },

  async findHubNamesByIds(hubIds: readonly string[]): Promise<{ id: string; name: string }[]> {
    return prisma.hub.findMany({
      where: { id: { in: [...hubIds] } },
      select: { id: true, name: true },
    });
  },
};
