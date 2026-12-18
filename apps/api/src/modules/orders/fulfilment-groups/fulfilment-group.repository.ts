import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import {
  FulfilmentMode,
  FulfilmentStatus,
  PaymentMethod,
  PaymentStatus,
  PickupStatus,
} from "#generated/prisma/enums.js";
import { toUuidPrefixRange } from "#lib/uuid.utils.js";
import type { DbClient } from "#types/db.types.js";

import type { FulfilmentGroupSpec, OrderFulfilmentRollup } from "../order.types.js";
import { deriveOrderFulfilment } from "../order.utils.js";

const PICKUP_STATUSES_BEFORE_COLLECTION = [
  PickupStatus.AWAITING_BRAND,
  PickupStatus.READY_FOR_PICKUP,
];
const CLOSED_GROUP_STATUSES = [FulfilmentStatus.CANCELLED, FulfilmentStatus.RETURNED];

const markHubCollectedCashPaid = async (client: DbClient, orderId: string): Promise<void> => {
  await client.order.updateMany({
    where: {
      id: orderId,
      paymentMethod: PaymentMethod.COD,
      paymentStatus: PaymentStatus.DUE,
      fulfilmentGroups: {
        some: { fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS },
        none: {
          fulfilmentMode: FulfilmentMode.BRAND_SHIPS,
          status: { notIn: CLOSED_GROUP_STATUSES },
        },
      },
    },
    data: { paymentStatus: PaymentStatus.PAID },
  });
};

const setOrderFulfilmentRollup = async (
  client: DbClient,
  orderId: string,
  rollup: OrderFulfilmentRollup,
): Promise<void> => {
  await client.order.update({
    where: { id: orderId },
    data: {
      fulfilmentStatus: rollup.fulfilmentStatus,
      fulfilmentSummary: rollup.fulfilmentSummary,
    },
  });

  if (rollup.fulfilmentStatus === FulfilmentStatus.DELIVERED) {
    await client.order.updateMany({
      where: { id: orderId, deliveredAt: null },
      data: { deliveredAt: new Date() },
    });
    await markHubCollectedCashPaid(client, orderId);
  }
};

const shipmentSearchFilter = (search: string): Prisma.OrderFulfilmentGroupWhereInput => {
  const orderIdRange = toUuidPrefixRange(search);
  return {
    OR: [
      { items: { some: { product: { name: { contains: search, mode: "insensitive" } } } } },
      ...(orderIdRange ? [{ orderId: orderIdRange }] : []),
    ],
  };
};

export const orderFulfilmentGroupRepository = {
  async returnFulfilmentGroupsForOrder(
    client: DbClient,
    orderId: string,
    returnedAt: Date,
  ): Promise<void> {
    await client.orderFulfilmentGroup.updateMany({
      where: { orderId, status: { not: FulfilmentStatus.CANCELLED } },
      data: { status: FulfilmentStatus.RETURNED, returnedAt },
    });
  },

  async createFulfilmentGroups(
    client: DbClient,
    orderId: string,
    groupSpecs: readonly FulfilmentGroupSpec[],
  ) {
    return client.orderFulfilmentGroup.createManyAndReturn({
      data: groupSpecs.map((groupSpec) => ({ ...groupSpec, orderId })),
      select: { id: true, brandId: true },
    });
  },

  async assignItemsToFulfilmentGroup(
    client: DbClient,
    fulfilmentGroupId: string,
    orderItemIds: string[],
  ): Promise<void> {
    await client.orderItem.updateMany({
      where: { id: { in: orderItemIds } },
      data: { fulfilmentGroupId },
    });
  },

  async listFulfilmentGroupStatuses(
    client: DbClient,
    orderId: string,
  ): Promise<FulfilmentStatus[]> {
    const groups = await client.orderFulfilmentGroup.findMany({
      where: { orderId },
      select: { status: true },
    });
    return groups.map((group) => group.status);
  },

  setOrderFulfilmentRollup,

  async refreshOrderFulfilmentRollup(
    client: DbClient,
    orderId: string,
  ): Promise<OrderFulfilmentRollup> {
    const groups = await client.orderFulfilmentGroup.findMany({
      where: { orderId },
      select: { status: true },
    });
    const rollup = deriveOrderFulfilment(groups.map((group) => group.status));
    await setOrderFulfilmentRollup(client, orderId, rollup);
    return rollup;
  },

  async listBrandsWithStaleShippedShipments(
    shippedBefore: Date,
  ): Promise<{ brandId: string; brandName: string; brandEmail: string; shipmentCount: number }[]> {
    const grouped = await prisma.orderFulfilmentGroup.groupBy({
      by: ["brandId"],
      where: {
        status: FulfilmentStatus.SHIPPED,
        shippedAt: { lte: shippedBefore },
        fulfilmentMode: FulfilmentMode.BRAND_SHIPS,
      },
      _count: { _all: true },
    });
    if (grouped.length === 0) return [];

    const brands = await prisma.brand.findMany({
      where: { id: { in: grouped.map((row) => row.brandId) } },
      select: { id: true, name: true, email: true },
    });
    const brandById = new Map(brands.map((brand) => [brand.id, brand]));

    return grouped.flatMap((row) => {
      const brand = brandById.get(row.brandId);
      if (!brand) return [];
      return [
        {
          brandId: row.brandId,
          brandName: brand.name,
          brandEmail: brand.email,
          shipmentCount: row._count._all,
        },
      ];
    });
  },

  async cancelUncollectedPickupsForOrder(
    client: DbClient,
    orderId: string,
    cancelledAt: Date,
  ): Promise<void> {
    await client.orderFulfilmentGroup.updateMany({
      where: { orderId, pickupStatus: { in: PICKUP_STATUSES_BEFORE_COLLECTION } },
      data: { pickupStatus: PickupStatus.CANCELLED, pickupStatusChangedAt: cancelledAt },
    });
  },

  async cancelFulfilmentGroupsForOrder(
    client: DbClient,
    orderId: string,
    cancelledAt: Date,
  ): Promise<void> {
    await client.orderFulfilmentGroup.updateMany({
      where: { orderId, status: { not: FulfilmentStatus.CANCELLED } },
      data: { status: FulfilmentStatus.CANCELLED, cancelledAt },
    });
  },

  async advanceActiveFulfilmentGroupsForOrder(
    client: DbClient,
    orderId: string,
    status: FulfilmentStatus,
    at: Date,
  ): Promise<void> {
    const reachedTimestamp: Partial<Record<"packedAt" | "shippedAt" | "deliveredAt", Date>> = {};
    if (status === FulfilmentStatus.PACKED) reachedTimestamp.packedAt = at;
    if (status === FulfilmentStatus.SHIPPED) reachedTimestamp.shippedAt = at;
    if (status === FulfilmentStatus.DELIVERED) reachedTimestamp.deliveredAt = at;

    await client.orderFulfilmentGroup.updateMany({
      where: { orderId, status: { not: FulfilmentStatus.CANCELLED } },
      data: { status, ...reachedTimestamp },
    });
  },

  async listFulfilmentGroupsForBrand(
    brandId: string,
    params: { status?: FulfilmentStatus; search?: string; cursor?: string; limit: number },
  ) {
    return prisma.orderFulfilmentGroup.findMany({
      where: {
        brandId,
        ...(params.status ? { status: params.status } : {}),
        ...(params.search ? shipmentSearchFilter(params.search) : {}),
      },
      orderBy: [{ order: { createdAt: "desc" } }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      include: {
        items: {
          select: { qty: true, product: { select: { name: true, imageUrl: true } } },
          orderBy: { createdAt: "asc" },
        },
        order: {
          select: {
            createdAt: true,
            city: true,
            paymentStatus: true,
            fulfilmentSummary: true,
          },
        },
      },
    });
  },

  async findFulfilmentGroupForBrand(groupId: string, brandId: string) {
    return prisma.orderFulfilmentGroup.findFirst({
      where: { id: groupId, brandId },
      include: {
        items: {
          orderBy: { createdAt: "asc" },
          include: {
            product: { select: { name: true, imageUrl: true } },
            size: { select: { label: true } },
            brandPayout: {
              select: {
                orderItemId: true,
                grossAmount: true,
                platformFee: true,
                gatewayFee: true,
                netAmount: true,
                status: true,
              },
            },
          },
        },
        order: {
          select: {
            createdAt: true,
            fullName: true,
            phone: true,
            address: true,
            city: true,
            landmark: true,
            paymentStatus: true,
            fulfilmentSummary: true,
          },
        },
      },
    });
  },

  async findFulfilmentGroupStatusForBrand(
    groupId: string,
    brandId: string,
    client: DbClient = prisma,
  ) {
    return client.orderFulfilmentGroup.findFirst({
      where: { id: groupId, brandId },
      select: {
        status: true,
        fulfilmentMode: true,
        brand: { select: { name: true } },
        order: { select: { id: true, userId: true, fulfilmentStatus: true } },
      },
    });
  },

  async advanceFulfilmentGroup(
    client: DbClient,
    groupId: string,
    brandId: string,
    fromStatuses: FulfilmentStatus[],
    toStatus: FulfilmentStatus,
    patch: { carrier?: string; trackingNumber?: string; at: Date },
  ): Promise<{ orderId: string } | null> {
    const reachedTimestamp: Partial<Record<"packedAt" | "shippedAt" | "deliveredAt", Date>> = {};
    if (toStatus === FulfilmentStatus.PACKED) reachedTimestamp.packedAt = patch.at;
    if (toStatus === FulfilmentStatus.SHIPPED) reachedTimestamp.shippedAt = patch.at;
    if (toStatus === FulfilmentStatus.DELIVERED) reachedTimestamp.deliveredAt = patch.at;

    const updated = await client.orderFulfilmentGroup.updateMany({
      where: {
        id: groupId,
        brandId,
        status: { in: fromStatuses },
        cancellationRequestedAt: null,
      },
      data: {
        status: toStatus,
        ...reachedTimestamp,
        ...(patch.carrier ? { carrier: patch.carrier } : {}),
        ...(patch.trackingNumber ? { trackingNumber: patch.trackingNumber } : {}),
      },
    });
    if (updated.count === 0) return null;

    const group = await client.orderFulfilmentGroup.findUniqueOrThrow({
      where: { id: groupId },
      select: { orderId: true },
    });
    return { orderId: group.orderId };
  },

  async flagFulfilmentGroupCancellationRequest(
    client: DbClient,
    groupId: string,
    brandId: string,
    reason: string,
    requestedAt: Date,
  ): Promise<boolean> {
    const updated = await client.orderFulfilmentGroup.updateMany({
      where: {
        id: groupId,
        brandId,
        status: { not: FulfilmentStatus.CANCELLED },
        cancellationRequestedAt: null,
      },
      data: { cancellationRequestedAt: requestedAt, cancellationReason: reason },
    });
    return updated.count > 0;
  },
};
