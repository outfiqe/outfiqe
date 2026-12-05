import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { LocationLevel } from "#generated/prisma/enums.js";
import {
  coverLocationsForPickup,
  coverLocationWithHubDelivery,
  createDeliveryPartnerCoveringLocations,
  createHub,
} from "#test/integration/hub-fixtures.js";
import { createArea, findSeededDistrict } from "#test/integration/location-fixtures.js";

import { logisticsFlowService } from "./flow/flow.service.js";
import { logisticsLocationCoverage } from "./logistics.location-coverage.js";

const OLDER_HUB_CREATED_AT = new Date("2026-01-01T00:00:00Z");
const NEWER_HUB_CREATED_AT = new Date("2026-02-01T00:00:00Z");
const TWO_MUNICIPALITIES = 2;

const findTwoMunicipalitiesOfDistrict = async (districtName: string) => {
  const district = await findSeededDistrict(districtName);
  const municipalities = await prisma.location.findMany({
    where: { parentId: district.id, level: LocationLevel.MUNICIPALITY },
    orderBy: { nameNormalized: "asc" },
    take: TWO_MUNICIPALITIES,
  });
  const [firstMunicipality, secondMunicipality] = municipalities;
  if (!firstMunicipality || !secondMunicipality)
    throw new Error("District needs two municipalities");
  return { district, firstMunicipality, secondMunicipality };
};

const createHubCreatedAt = async (createdAt: Date) => {
  const hub = await createHub();
  return prisma.hub.update({ where: { id: hub.id }, data: { createdAt } });
};

describe("pickup hub resolution by location", () => {
  it("resolves district include, municipality exclusion and area re-include by nearest rule", async () => {
    const { district, firstMunicipality, secondMunicipality } =
      await findTwoMunicipalitiesOfDistrict("Kathmandu");
    const area = await createArea(firstMunicipality.id, "Re-included Tole");
    const hub = await createHub();
    await coverLocationsForPickup(hub.id, [district.id, area.id]);
    await prisma.hubPickupCoverage.create({
      data: { hubId: hub.id, locationId: firstMunicipality.id, isExcluded: true },
    });

    const hubIdsByLocationId = await logisticsLocationCoverage.findPickupHubIdsByLocationId([
      firstMunicipality.id,
      secondMunicipality.id,
      area.id,
    ]);

    expect(hubIdsByLocationId.get(secondMunicipality.id)).toBe(hub.id);
    expect(hubIdsByLocationId.get(area.id)).toBe(hub.id);
    expect(hubIdsByLocationId.has(firstMunicipality.id)).toBe(false);
    expect(
      await logisticsLocationCoverage.findPickupHubForLocation(firstMunicipality.id),
    ).toBeNull();
  });

  it("picks the oldest active hub and ignores inactive ones", async () => {
    const { district, firstMunicipality } = await findTwoMunicipalitiesOfDistrict("Kathmandu");
    const newerHub = await createHubCreatedAt(NEWER_HUB_CREATED_AT);
    const olderHub = await createHubCreatedAt(OLDER_HUB_CREATED_AT);
    await coverLocationsForPickup(newerHub.id, [district.id]);
    await coverLocationsForPickup(olderHub.id, [district.id]);

    expect(await logisticsLocationCoverage.findPickupHubForLocation(firstMunicipality.id)).toBe(
      olderHub.id,
    );

    await prisma.hub.update({ where: { id: olderHub.id }, data: { isActive: false } });

    expect(await logisticsLocationCoverage.findPickupHubForLocation(firstMunicipality.id)).toBe(
      newerHub.id,
    );
  });

  it("returns an empty answer for no locations", async () => {
    expect((await logisticsLocationCoverage.findPickupHubIdsByLocationId([])).size).toBe(0);
  });
});

describe("delivery partner resolution by location", () => {
  it("counts a hub as delivering only with an eligible partner and treats cash separately", async () => {
    const { district, firstMunicipality } = await findTwoMunicipalitiesOfDistrict("Lalitpur");
    const prepaidOnlyHub = await createHub();
    const cashHub = await createHub();
    const bareHub = await createHub();
    await createDeliveryPartnerCoveringLocations({
      hubId: prepaidOnlyHub.id,
      locationIds: [district.id],
      supportsCod: false,
    });
    await createDeliveryPartnerCoveringLocations({
      hubId: cashHub.id,
      locationIds: [district.id],
    });
    const hubIds = [prepaidOnlyHub.id, cashHub.id, bareHub.id];

    const delivering = await logisticsLocationCoverage.findHubIdsDeliveringToLocation({
      hubIds,
      locationId: firstMunicipality.id,
      requiresCashOnDelivery: false,
    });
    const collectingCash = await logisticsLocationCoverage.findHubIdsDeliveringToLocation({
      hubIds,
      locationId: firstMunicipality.id,
      requiresCashOnDelivery: true,
    });

    expect([...delivering].sort()).toEqual([prepaidOnlyHub.id, cashHub.id].sort());
    expect([...collectingCash]).toEqual([cashHub.id]);
  });

  it("ignores inactive partners and inactive accounts", async () => {
    const { district, firstMunicipality } = await findTwoMunicipalitiesOfDistrict("Lalitpur");
    const hub = await createHub();
    const inactivePartner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
    });
    await prisma.deliveryPartner.update({
      where: { id: inactivePartner.id },
      data: { isActive: false },
    });
    const noAccountPartner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
    });
    await prisma.deliveryPartnerAccount.updateMany({
      where: { partnerId: noAccountPartner.id },
      data: { isActive: false },
    });

    const delivering = await logisticsLocationCoverage.findHubIdsDeliveringToLocation({
      hubIds: [hub.id],
      locationId: firstMunicipality.id,
      requiresCashOnDelivery: false,
    });

    expect(delivering.size).toBe(0);
  });

  it("excludes a municipality for a partner while its district rule covers the rest", async () => {
    const { district, firstMunicipality, secondMunicipality } =
      await findTwoMunicipalitiesOfDistrict("Lalitpur");
    const hub = await createHub();
    const partner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
    });
    await prisma.deliveryPartnerCoverage.create({
      data: {
        partnerId: partner.id,
        hubId: hub.id,
        locationId: firstMunicipality.id,
        isExcluded: true,
      },
    });

    const [excludedPlace, coveredPlace] = await Promise.all(
      [firstMunicipality.id, secondMunicipality.id].map((locationId) =>
        logisticsLocationCoverage.isAreaServed(locationId),
      ),
    );

    expect(excludedPlace).toBe(false);
    expect(coveredPlace).toBe(true);
  });

  it("lists partner choices by the deciding rule priority then age, honouring cash support", async () => {
    const { district, firstMunicipality } = await findTwoMunicipalitiesOfDistrict("Lalitpur");
    const hub = await createHub();
    const lowPriorityPartner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
    });
    const preferredPartner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
      supportsCod: false,
    });
    await prisma.deliveryPartnerCoverage.updateMany({
      where: { partnerId: lowPriorityPartner.id },
      data: { priority: 5 },
    });

    const prepaidChoices = await logisticsLocationCoverage.listPartnerChoicesForLocation({
      hubId: hub.id,
      locationId: firstMunicipality.id,
      requiresCod: false,
    });
    const cashChoices = await logisticsLocationCoverage.listPartnerChoicesForLocation({
      hubId: hub.id,
      locationId: firstMunicipality.id,
      requiresCod: true,
    });

    expect(prepaidChoices.map(({ partner }) => partner.id)).toEqual([
      preferredPartner.id,
      lowPriorityPartner.id,
    ]);
    expect(cashChoices.map(({ partner }) => partner.id)).toEqual([lowPriorityPartner.id]);
    expect(prepaidChoices[0]?.partner.accounts).toHaveLength(1);
  });

  it("describes an area as unserved, served without cash, and served with cash", async () => {
    const { district, firstMunicipality } = await findTwoMunicipalitiesOfDistrict("Bhaktapur");
    const hub = await createHub();

    expect(await logisticsLocationCoverage.describeAreaService(firstMunicipality.id)).toEqual({
      isServed: false,
      canCollectCash: false,
    });

    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
      supportsCod: false,
    });
    expect(await logisticsLocationCoverage.describeAreaService(firstMunicipality.id)).toEqual({
      isServed: true,
      canCollectCash: false,
    });

    await createDeliveryPartnerCoveringLocations({ hubId: hub.id, locationIds: [district.id] });
    expect(await logisticsLocationCoverage.canCollectCashInArea(firstMunicipality.id)).toBe(true);
  });
});

describe("delivery coverage twin for locations", () => {
  it("marks a brand deliverable when its pickup place has a hub that delivers to the buyer", async () => {
    const { district, firstMunicipality, secondMunicipality } =
      await findTwoMunicipalitiesOfDistrict("Kathmandu");
    const hub = await coverLocationWithHubDelivery(district.id);

    const coverage = await logisticsFlowService.resolveDeliveryCoverageForLocations({
      brandIds: ["brand-served", "brand-uncovered", "brand-without-pickup"],
      pickupPointsByBrand: new Map([
        ["brand-served", { pickupLocationId: "pickup-1", locationId: firstMunicipality.id }],
        [
          "brand-uncovered",
          { pickupLocationId: "pickup-2", locationId: "11111111-1111-4111-8111-111111111111" },
        ],
      ]),
      deliveryLocationId: secondMunicipality.id,
    });

    expect(coverage).toEqual([
      {
        brandId: "brand-served",
        isDeliverable: true,
        hubId: hub.id,
        pickupLocationId: "pickup-1",
        canCollectCash: true,
      },
      { brandId: "brand-uncovered", isDeliverable: false },
      { brandId: "brand-without-pickup", isDeliverable: false },
    ]);
  });
});
