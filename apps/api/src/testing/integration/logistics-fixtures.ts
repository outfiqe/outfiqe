import { randomUUID } from "node:crypto";

import { BAG_TAG_CODE_LENGTH, PICKUP_CODE_LENGTH } from "@outfiqe/utils";

import { prisma } from "#db/prisma.js";
import {
  FulfilmentMode,
  FulfilmentStatus,
  PaymentStatus,
  PickupStatus,
  RiderEmploymentType,
  RiderStatus,
  ShipmentStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { generateRandomCode } from "#lib/random-code.utils.js";

import { coverLocationsForPickup, createDefaultPickupLocation, createHub } from "./hub-fixtures.js";
import { findSeededMunicipality } from "./location-fixtures.js";
import { createBuyer, createOrder, createPurchasableProduct } from "./order-fixtures.js";
import { uniquePhone } from "./unique-values.js";

const DEFAULT_PARCEL_WEIGHT_GRAMS = 1200;
const SINGLE_PACKAGE = 1;
const NOTHING_TO_COLLECT = 0;
const DEFAULT_PRODUCT_PRICE = 1000;
const ONE_BRAND = 1;
const NO_BRANDS = 0;
const VALLEY_DELIVERY_FEE = 100;
const VALLEY_FREE_DELIVERY_THRESHOLD = 5000;
const NO_COD_HANDLING_FEE = 0;
const VALLEY_MIN_DELIVERY_DAYS = 1;
const VALLEY_MAX_DELIVERY_DAYS = 2;
const PICKUP_MUNICIPALITY = "Lalitpur";
const PICKUP_DISTRICT = "Lalitpur";

export {
  coverLocationWithHubDelivery,
  createDefaultPickupLocation,
  createDeliveryPartnerCoveringLocations,
  createHub,
  type PartnerApiConnection,
} from "./hub-fixtures.js";

type HubOrderOptions = {
  hubBrandCount?: number;
  brandShippedBrandCount?: number;
};

export const createHubOrder = async ({
  hubBrandCount = ONE_BRAND,
  brandShippedBrandCount = NO_BRANDS,
}: HubOrderOptions = {}) => {
  const buyer = await createBuyer();
  const hub = await createHub();
  const order = await createOrder(buyer.id);

  const hubGroupIds = await Promise.all(
    Array.from({ length: hubBrandCount }, async () => {
      const { brand } = await createPurchasableProduct(DEFAULT_PRODUCT_PRICE);
      const group = await prisma.orderFulfilmentGroup.create({
        data: {
          orderId: order.id,
          brandId: brand.id,
          fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
          pickupStatus: PickupStatus.AWAITING_BRAND,
          pickupCode: generateRandomCode(PICKUP_CODE_LENGTH),
          hubId: hub.id,
        },
      });
      return group.id;
    }),
  );

  const brandShippedGroupIds = await Promise.all(
    Array.from({ length: brandShippedBrandCount }, async () => {
      const { brand } = await createPurchasableProduct(DEFAULT_PRODUCT_PRICE);
      const group = await prisma.orderFulfilmentGroup.create({
        data: { orderId: order.id, brandId: brand.id },
      });
      return group.id;
    }),
  );

  return { buyer, hub, order, hubGroupIds, brandShippedGroupIds };
};

export const packGroupsIntoParcel = async (
  orderId: string,
  hubId: string,
  fulfilmentGroupIds: string[],
) => {
  const shipment = await prisma.shipment.create({
    data: {
      orderId,
      hubId,
      trackingCode: `OFQ-${generateRandomCode(PICKUP_CODE_LENGTH)}`,
      status: ShipmentStatus.PACKED,
      currency: "NPR",
      codAmountToCollect: NOTHING_TO_COLLECT,
      weightGrams: DEFAULT_PARCEL_WEIGHT_GRAMS,
      parcelCount: SINGLE_PACKAGE,
    },
  });
  await prisma.orderFulfilmentGroup.updateMany({
    where: { id: { in: fulfilmentGroupIds } },
    data: {
      pickupStatus: PickupStatus.IN_PARCEL,
      shipmentId: shipment.id,
      status: FulfilmentStatus.PACKED,
    },
  });
  return shipment;
};

export const createCoveredPickupArea = async (locationIds: string[]) => {
  const hub = await createHub();
  await coverLocationsForPickup(hub.id, locationIds);
  return { hub };
};

export const createLegacyZoneCoveredHub = async (cities: string[]) => {
  const hub = await createHub();
  const zone = await prisma.deliveryZone.create({
    data: {
      name: `Valley ${randomUUID().slice(0, 6)}`,
      standardDeliveryFee: VALLEY_DELIVERY_FEE,
      freeDeliveryThreshold: VALLEY_FREE_DELIVERY_THRESHOLD,
      codHandlingFee: NO_COD_HANDLING_FEE,
      minDeliveryDays: VALLEY_MIN_DELIVERY_DAYS,
      maxDeliveryDays: VALLEY_MAX_DELIVERY_DAYS,
      cities: {
        create: cities.map((city) => ({ city, cityNormalized: city.trim().toLowerCase() })),
      },
    },
  });
  await prisma.hubPickupZone.create({ data: { hubId: hub.id, deliveryZoneId: zone.id } });
  return { hub, zone };
};

export const requireFixtureId = (id: string | undefined): string => {
  if (!id) throw new Error("The fixture did not create the record this test expects.");
  return id;
};

type RiderSessionOptions = {
  hubId: string;
  status?: RiderStatus;
  employmentType?: RiderEmploymentType;
};

export const createRiderSession = async ({
  hubId,
  status = RiderStatus.ACTIVE,
  employmentType = RiderEmploymentType.CONTRACTOR,
}: RiderSessionOptions) => {
  const suffix = randomUUID().slice(0, 8);
  const user = await prisma.user.create({
    data: {
      email: `rider-${suffix}@outfiqe.test`,
      name: "Test Rider",
      handle: `test-rider-${suffix}`,
      phone: uniquePhone(),
      passwordHash: "not-used-in-tests",
      role: UserRole.RIDER,
      emailVerified: true,
    },
  });
  const rider = await prisma.rider.create({
    data: { userId: user.id, hubId, employmentType, status },
  });
  const { accessToken } = generateTokenpair({ sub: user.id, role: UserRole.RIDER });
  return { userId: user.id, riderId: rider.id, authHeader: `Bearer ${accessToken}` };
};

export const createBagTag = async (hubId: string, createdById: string) => {
  const batch = await prisma.bagTagBatch.create({
    data: { hubId, tagCount: SINGLE_PACKAGE, createdById },
  });
  return prisma.bagTag.create({
    data: { batchId: batch.id, code: generateRandomCode(BAG_TAG_CODE_LENGTH) },
  });
};

export const createReadyPickupsAtLocation = async (hubId: string, pickupCount: number) => {
  const buyer = await createBuyer();
  const { brand } = await createPurchasableProduct(DEFAULT_PRODUCT_PRICE);
  const lalitpur = await findSeededMunicipality(PICKUP_MUNICIPALITY, PICKUP_DISTRICT);
  const pickupLocation = await createDefaultPickupLocation(brand.id, lalitpur.id);
  const readyAt = new Date();
  const groups = await Promise.all(
    Array.from({ length: pickupCount }, async () => {
      const order = await createOrder(buyer.id);
      return prisma.orderFulfilmentGroup.create({
        data: {
          orderId: order.id,
          brandId: brand.id,
          fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
          pickupStatus: PickupStatus.READY_FOR_PICKUP,
          pickupStatusChangedAt: readyAt,
          readyForPickupAt: readyAt,
          status: FulfilmentStatus.PACKED,
          pickupCode: generateRandomCode(PICKUP_CODE_LENGTH),
          hubId,
          pickupLocationId: pickupLocation.id,
        },
      });
    }),
  );
  return { brand, pickupLocation, groups };
};

export const createPickupForBrand = async (
  brandId: string,
  fulfilmentMode: FulfilmentMode = FulfilmentMode.OUTFIQE_LOGISTICS,
) => {
  const buyer = await createBuyer();
  const hub = await createHub();
  const { id: orderId } = await createOrder(buyer.id);
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { paymentStatus: PaymentStatus.DUE },
  });
  const isHubFlow = fulfilmentMode === FulfilmentMode.OUTFIQE_LOGISTICS;
  const group = await prisma.orderFulfilmentGroup.create({
    data: {
      orderId: order.id,
      brandId,
      fulfilmentMode,
      pickupStatus: isHubFlow ? PickupStatus.AWAITING_BRAND : null,
      pickupCode: isHubFlow ? generateRandomCode(PICKUP_CODE_LENGTH) : null,
      hubId: isHubFlow ? hub.id : null,
    },
  });
  return { buyer, hub, order, group };
};
