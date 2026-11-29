import { randomUUID } from "node:crypto";

import { prisma } from "#db/prisma.js";
import {
  FulfilmentMode,
  PartnerWebhookVerification,
  TrackingEventCode,
} from "#generated/prisma/enums.js";
import { HTTP_JSON_ADAPTER_KEY } from "#modules/logistics/partners/adapters/http-json.adapter.js";
import { MANUAL_ADAPTER_KEY } from "#modules/logistics/partners/adapters/manual.adapter.js";

const KATHMANDU_TIME_ZONE = "Asia/Kathmandu";
const SUNDAY_TO_FRIDAY = [0, 1, 2, 3, 4, 5];
const READY_CUTOFF_MINUTES = 60;

export type PartnerApiConnection = {
  credentialsKey: string;
  webhookVerification: PartnerWebhookVerification;
};

const DEFAULT_PARTNER_STATUS_MAP = [
  { rawStatus: "PICKED UP", canonicalCode: TrackingEventCode.HANDED_TO_PARTNER },
  { rawStatus: "IN TRANSIT", canonicalCode: TrackingEventCode.IN_TRANSIT },
  { rawStatus: "OUT FOR DELIVERY", canonicalCode: TrackingEventCode.OUT_FOR_DELIVERY },
  { rawStatus: "DELIVERED", canonicalCode: TrackingEventCode.DELIVERED },
  { rawStatus: "RETURNED", canonicalCode: TrackingEventCode.RETURNED_TO_HUB },
];

export const createHub = () =>
  prisma.hub.create({
    data: {
      name: `Test Hub ${randomUUID().slice(0, 6)}`,
      countryCode: "NP",
      address: "Teku, Kathmandu",
      city: "Kathmandu",
      phoneE164: "+9779800000001",
      timeZone: KATHMANDU_TIME_ZONE,
      workingDays: SUNDAY_TO_FRIDAY,
      openTime: "09:00",
      closeTime: "19:00",
      pickupRoundTimes: ["11:00", "15:00"],
      readyCutoffMinutes: READY_CUTOFF_MINUTES,
      partnerCollectionTime: "17:30",
    },
  });

export const createDeliveryPartnerCovering = async ({
  hubId,
  deliveryZoneIds,
  supportsCod = true,
  referencePattern = null,
  apiConnection = null,
}: {
  hubId: string;
  deliveryZoneIds: string[];
  supportsCod?: boolean;
  referencePattern?: string | null;
  apiConnection?: PartnerApiConnection | null;
}) => {
  const suffix = randomUUID().slice(0, 8);
  const isApiPartner = apiConnection !== null;
  return prisma.deliveryPartner.create({
    data: {
      code: `partner-${suffix}`,
      name: `Courier ${suffix}`,
      countryCode: "NP",
      adapterKey: isApiPartner ? HTTP_JSON_ADAPTER_KEY : MANUAL_ADAPTER_KEY,
      supportsBooking: isApiPartner,
      supportsWebhooks: isApiPartner,
      supportsPolling: isApiPartner,
      webhookVerification: apiConnection?.webhookVerification ?? PartnerWebhookVerification.NONE,
      supportsCod,
      referencePattern,
      accounts: {
        create: {
          hubId,
          merchantAccountRef: `OUTFIQE-${suffix}`,
          credentialsKey: apiConnection?.credentialsKey ?? null,
        },
      },
      zones: {
        create: deliveryZoneIds.map((deliveryZoneId) => ({ hubId, deliveryZoneId, priority: 0 })),
      },
      statusMappings: { create: DEFAULT_PARTNER_STATUS_MAP },
    },
    include: { accounts: true },
  });
};

export const coverZoneWithHubDelivery = async (deliveryZoneId: string) => {
  const hub = await createHub();
  await prisma.hubPickupZone.create({ data: { hubId: hub.id, deliveryZoneId } });
  await createDeliveryPartnerCovering({ hubId: hub.id, deliveryZoneIds: [deliveryZoneId] });
  return hub;
};

export const coverLocationsForPickup = (hubId: string, locationIds: string[]) =>
  prisma.hubPickupCoverage.createMany({
    data: locationIds.map((locationId) => ({ hubId, locationId })),
  });

export const createDeliveryPartnerCoveringLocations = async ({
  hubId,
  locationIds,
  supportsCod = true,
}: {
  hubId: string;
  locationIds: string[];
  supportsCod?: boolean;
}) => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.deliveryPartner.create({
    data: {
      code: `partner-${suffix}`,
      name: `Courier ${suffix}`,
      countryCode: "NP",
      adapterKey: MANUAL_ADAPTER_KEY,
      supportsCod,
      accounts: { create: { hubId, merchantAccountRef: `OUTFIQE-${suffix}` } },
      coverage: { create: locationIds.map((locationId) => ({ hubId, locationId, priority: 0 })) },
      statusMappings: { create: DEFAULT_PARTNER_STATUS_MAP },
    },
    include: { accounts: true },
  });
};

export const coverLocationWithHubDelivery = async (locationId: string) => {
  const hub = await createHub();
  await coverLocationsForPickup(hub.id, [locationId]);
  await createDeliveryPartnerCoveringLocations({ hubId: hub.id, locationIds: [locationId] });
  return hub;
};

export const createDefaultPickupLocation = async (brandId: string, city: string) => {
  await prisma.brandPickupLocation.updateMany({
    where: { brandId, isDefault: true },
    data: { isDefault: false },
  });
  return prisma.brandPickupLocation.create({
    data: {
      brandId,
      label: "Studio",
      contactName: "Studio Manager",
      contactPhoneE164: "+9779812345678",
      address: "Jhamsikhel Road",
      city,
      cityNormalized: city.trim().toLowerCase(),
      countryCode: "NP",
      isDefault: true,
    },
  });
};

export const turnIntoEarlierBrandShippedOrder = (orderId: string) =>
  prisma.orderFulfilmentGroup.updateMany({
    where: { orderId },
    data: {
      fulfilmentMode: FulfilmentMode.BRAND_SHIPS,
      hubId: null,
      pickupLocationId: null,
      pickupStatus: null,
      pickupStatusChangedAt: null,
      pickupCode: null,
    },
  });

export const makeBrandPickupReady = async (brandId: string) => {
  const pickupCity = `Pickup Town ${randomUUID().slice(0, 8)}`;
  const zone = await prisma.deliveryZone.create({
    data: {
      name: `Pickup Zone ${randomUUID().slice(0, 6)}`,
      standardDeliveryFee: 100,
      freeDeliveryThreshold: 5000,
      codHandlingFee: 0,
      cities: { create: [{ city: pickupCity, cityNormalized: pickupCity.toLowerCase() }] },
    },
  });
  const hub = await createHub();
  await prisma.hubPickupZone.create({ data: { hubId: hub.id, deliveryZoneId: zone.id } });
  return createDefaultPickupLocation(brandId, pickupCity);
};
