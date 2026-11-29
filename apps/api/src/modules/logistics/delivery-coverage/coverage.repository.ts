import { prisma } from "#db/prisma.js";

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

  async findHubNamesByIds(hubIds: readonly string[]): Promise<{ id: string; name: string }[]> {
    return prisma.hub.findMany({
      where: { id: { in: [...hubIds] } },
      select: { id: true, name: true },
    });
  },
};
