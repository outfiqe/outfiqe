import "../src/config/load-env.js";

import { TrackingEventCode } from "../src/generated/prisma/enums.js";
import { MANUAL_ADAPTER_KEY } from "../src/modules/logistics/partners/adapters/manual.adapter.js";
import { prisma } from "../src/shared/db/prisma.js";
import { normalizeCityName } from "../src/shared/utils/city.utils.js";

const COUNTRY_CODE = "NP";
const HUB_NAME = "Dev Valley Hub";
const PARTNER_CODE = "dev-valley-courier";
const PICKUP_CITY = "Kathmandu";
const PARTNER_PRIORITY = 0;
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

const main = async () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("seed-hub-delivery is for local development only.");
  }

  const pickupZone = await prisma.deliveryZone.findFirst({
    where: {
      cities: {
        some: { countryCode: COUNTRY_CODE, cityNormalized: normalizeCityName(PICKUP_CITY) },
      },
    },
  });
  if (!pickupZone) {
    throw new Error(`List ${PICKUP_CITY} under a delivery zone in the admin panel first.`);
  }

  const hub = await findOrCreateHub();
  const pickupAreaExists = await prisma.hubPickupZone.findFirst({
    where: { hubId: hub.id, deliveryZoneId: pickupZone.id },
  });
  if (!pickupAreaExists) {
    await prisma.hubPickupZone.create({ data: { hubId: hub.id, deliveryZoneId: pickupZone.id } });
  }

  const partner = await findOrCreatePartner(hub.id);
  const deliveryZones = await prisma.deliveryZone.findMany({
    where: { countryCode: COUNTRY_CODE },
    select: { id: true },
  });
  const coveredZoneIds = new Set(
    (
      await prisma.deliveryPartnerZone.findMany({
        where: { partnerId: partner.id, hubId: hub.id },
        select: { deliveryZoneId: true },
      })
    ).map(({ deliveryZoneId }) => deliveryZoneId),
  );
  const missingZones = deliveryZones.filter(({ id }) => !coveredZoneIds.has(id));
  await prisma.deliveryPartnerZone.createMany({
    data: missingZones.map(({ id }) => ({
      partnerId: partner.id,
      hubId: hub.id,
      deliveryZoneId: id,
      priority: PARTNER_PRIORITY,
    })),
  });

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
      cityNormalized: normalizeCityName(PICKUP_CITY),
      countryCode: COUNTRY_CODE,
      isDefault: true,
    })),
  });

  console.warn(
    `Hub delivery ready: ${HUB_NAME} picks up from ${pickupZone.name}, ${missingZones.length} delivery zone(s) added to ${partner.name}, ${brandsWithoutPickup.length} brand(s) given a ${PICKUP_CITY} pickup location.`,
  );
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
