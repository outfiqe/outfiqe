import "../src/config/load-env.js";

import { LocationLevel, TrackingEventCode } from "../src/generated/prisma/enums.js";
import { MANUAL_ADAPTER_KEY } from "../src/modules/logistics/partners/adapters/manual.adapter.js";
import { prisma } from "../src/shared/db/prisma.js";

const COUNTRY_CODE = "NP";
const HUB_NAME = "Dev Valley Hub";
const PARTNER_CODE = "dev-valley-courier";
const PICKUP_CITY = "Kathmandu";
const PARTNER_PRIORITY = 0;
const COVERED_DISTRICT_NAMES = ["Kathmandu", "Lalitpur", "Bhaktapur"];
const PRICED_ZONE_NAME = "Dev Valley Zone";
const ZONE_STANDARD_DELIVERY_FEE = 100;
const ZONE_FREE_DELIVERY_THRESHOLD = 5000;
const ZONE_COD_HANDLING_FEE = 0;
const NO_ZONES = 0;
const READY_CUTOFF_MINUTES = 60;
const SUNDAY_TO_FRIDAY = [0, 1, 2, 3, 4, 5];

const PARTNER_STATUS_MAP = [
  { rawStatus: "PICKED UP", canonicalCode: TrackingEventCode.HANDED_TO_PARTNER },
  { rawStatus: "IN TRANSIT", canonicalCode: TrackingEventCode.IN_TRANSIT },
  { rawStatus: "OUT FOR DELIVERY", canonicalCode: TrackingEventCode.OUT_FOR_DELIVERY },
  { rawStatus: "DELIVERED", canonicalCode: TrackingEventCode.DELIVERED },
  { rawStatus: "RETURNED", canonicalCode: TrackingEventCode.RETURNED_TO_HUB },
];

const findOrCreateHub = async () =>
  (await prisma.hub.findFirst({ where: { name: HUB_NAME } })) ??
  prisma.hub.create({
    data: {
      name: HUB_NAME,
      countryCode: COUNTRY_CODE,
      address: "Teku Road",
      city: PICKUP_CITY,
      phoneE164: "+9779800000001",
      timeZone: "Asia/Kathmandu",
      workingDays: SUNDAY_TO_FRIDAY,
      openTime: "09:00",
      closeTime: "19:00",
      pickupRoundTimes: ["11:00", "15:00"],
      readyCutoffMinutes: READY_CUTOFF_MINUTES,
      partnerCollectionTime: "17:30",
    },
  });

const findOrCreatePartner = async (hubId: string) =>
  (await prisma.deliveryPartner.findFirst({ where: { code: PARTNER_CODE } })) ??
  prisma.deliveryPartner.create({
    data: {
      code: PARTNER_CODE,
      name: "Dev Valley Courier",
      countryCode: COUNTRY_CODE,
      adapterKey: MANUAL_ADAPTER_KEY,
      supportsCod: true,
      accounts: { create: { hubId, merchantAccountRef: "OUTFIQE-DEV" } },
      statusMappings: { create: PARTNER_STATUS_MAP },
    },
  });

const findCoveredDistricts = async () => {
  const districts = await prisma.location.findMany({
    where: {
      countryCode: COUNTRY_CODE,
      level: LocationLevel.DISTRICT,
      name: { in: COVERED_DISTRICT_NAMES },
      sourceCode: { not: null },
    },
    select: { id: true },
  });
  if (districts.length !== COVERED_DISTRICT_NAMES.length) {
    throw new Error("Seed the location tree first: the valley districts are missing.");
  }
  return districts;
};

const findPricedMunicipalities = async (districtIds: string[]) =>
  prisma.location.findMany({
    where: {
      level: LocationLevel.MUNICIPALITY,
      parentId: { in: districtIds },
      shortName: { in: COVERED_DISTRICT_NAMES },
      sourceCode: { not: null },
    },
    select: { id: true, shortName: true },
  });

const findOrCreatePricedZone = async () => {
  const existingZone = await prisma.deliveryZone.findFirst({
    where: { countryCode: COUNTRY_CODE, name: PRICED_ZONE_NAME },
  });
  if (existingZone) return existingZone;
  const zoneCount = await prisma.deliveryZone.count({ where: { countryCode: COUNTRY_CODE } });
  return prisma.deliveryZone.create({
    data: {
      name: PRICED_ZONE_NAME,
      countryCode: COUNTRY_CODE,
      isDefault: zoneCount === NO_ZONES,
      standardDeliveryFee: ZONE_STANDARD_DELIVERY_FEE,
      freeDeliveryThreshold: ZONE_FREE_DELIVERY_THRESHOLD,
      codHandlingFee: ZONE_COD_HANDLING_FEE,
    },
  });
};

const main = async () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("seed-hub-delivery is for local development only.");
  }

  const coveredDistricts = await findCoveredDistricts();
  const districtIds = coveredDistricts.map(({ id }) => id);
  const pricedMunicipalities = await findPricedMunicipalities(districtIds);
  const pricedZone = await findOrCreatePricedZone();
  const { count: pricedCount } = await prisma.deliveryZoneLocation.createMany({
    data: pricedMunicipalities.map(({ id }) => ({ zoneId: pricedZone.id, locationId: id })),
    skipDuplicates: true,
  });

  const hub = await findOrCreateHub();
  const { count: pickupCoverageCount } = await prisma.hubPickupCoverage.createMany({
    data: districtIds.map((locationId) => ({ hubId: hub.id, locationId })),
    skipDuplicates: true,
  });

  const partner = await findOrCreatePartner(hub.id);
  const { count: deliveryCoverageCount } = await prisma.deliveryPartnerCoverage.createMany({
    data: districtIds.map((locationId) => ({
      partnerId: partner.id,
      hubId: hub.id,
      locationId,
      priority: PARTNER_PRIORITY,
    })),
    skipDuplicates: true,
  });

  const pickupMunicipality = pricedMunicipalities.find(
    ({ shortName }) => shortName === PICKUP_CITY,
  );
  if (!pickupMunicipality) {
    throw new Error(`The ${PICKUP_CITY} municipality is missing from the location tree.`);
  }
  const brandsWithoutPickup = await prisma.brand.findMany({
    where: { pickupLocations: { none: { isDefault: true, isActive: true } } },
    select: { id: true, name: true, contactName: true },
  });
  await prisma.brandPickupLocation.createMany({
    data: brandsWithoutPickup.map(({ id, contactName }) => ({
      brandId: id,
      label: "Studio",
      contactName,
      contactPhoneE164: "+9779812345678",
      address: "Jhamsikhel Road",
      city: PICKUP_CITY,
      locationId: pickupMunicipality.id,
      countryCode: COUNTRY_CODE,
      isDefault: true,
    })),
  });

  console.warn(
    `Hub delivery ready: ${pricedCount} municipalit(ies) priced in ${pricedZone.name}, ${HUB_NAME} given ${pickupCoverageCount} pickup district(s), ${partner.name} given ${deliveryCoverageCount} delivery district(s), ${brandsWithoutPickup.length} brand(s) given a ${PICKUP_CITY} pickup location.`,
  );
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
