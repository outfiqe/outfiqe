import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { PartnerBookingStatus, ShipmentStatus } from "#generated/prisma/enums.js";

import { SHIPMENT_STATUSES_WITH_PARTNER } from "../logistics.constants.js";
import { PICKUP_WAITING_TO_PACK_WHERE } from "../logistics.query-helpers.js";
import { SHIPMENT_QUEUE, type ShipmentQueue } from "./shipment.schemas.js";
import { toParcelSearchWhere } from "./shipment-search.utils.js";

const PAGE_LOOKAHEAD = 1;
const NO_SHIPMENTS = 0;

const LIVE_BOOKING_WHERE = {
  status: { not: PartnerBookingStatus.CANCELLED },
} satisfies Prisma.ShipmentPartnerBookingWhereInput;

const FINISHED_STATUSES = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RETURNED_TO_HUB,
  ShipmentStatus.CANCELLED,
  ShipmentStatus.LOST,
];

const QUEUE_WHERE: Readonly<Record<ShipmentQueue, Prisma.ShipmentWhereInput>> = {
  [SHIPMENT_QUEUE.TO_BOOK]: {
    status: ShipmentStatus.PACKED,
    bookings: { none: { status: PartnerBookingStatus.BOOKED } },
  },
  [SHIPMENT_QUEUE.TO_HAND_OVER]: {
    status: ShipmentStatus.PACKED,
    bookings: { some: { status: PartnerBookingStatus.BOOKED } },
  },
  [SHIPMENT_QUEUE.WITH_PARTNER]: { status: { in: SHIPMENT_STATUSES_WITH_PARTNER } },
  [SHIPMENT_QUEUE.FINISHED]: { status: { in: FINISHED_STATUSES } },
};

const hubShipmentsWhere = ({
  hubId,
  searchText,
}: {
  hubId: string;
  searchText?: string;
}): Prisma.ShipmentWhereInput => ({
  hubId,
  ...(searchText ? toParcelSearchWhere(searchText) : {}),
});

const shipmentSummarySelect = {
  id: true,
  orderId: true,
  trackingCode: true,
  status: true,
  codAmountToCollect: true,
  labelCodAmount: true,
  createdAt: true,
  lastEventAt: true,
  order: { select: { fullName: true, city: true } },
  bookings: {
    where: LIVE_BOOKING_WHERE,
    select: {
      id: true,
      partnerId: true,
      status: true,
      connection: true,
      merchantReference: true,
      partnerReference: true,
      partnerTrackingUrl: true,
      failureReason: true,
      partner: { select: { name: true } },
    },
  },
} satisfies Prisma.ShipmentSelect;

export type ShipmentSummaryRecord = Prisma.ShipmentGetPayload<{
  select: typeof shipmentSummarySelect;
}>;

const shipmentDetailSelect = {
  ...shipmentSummarySelect,
  hubId: true,
  currency: true,
  weightGrams: true,
  parcelCount: true,
  deliveryAttemptCount: true,
  deliveredAt: true,
  codCollectedAmount: true,
  codRemittanceLine: { select: { remittanceId: true } },
  labelPrintedAt: true,
  returnOutcome: true,
  returnCheckedInAt: true,
  partnerClaimAmount: true,
  partnerClaimStatus: true,
  fulfilmentGroups: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      brand: { select: { name: true } },
      items: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          qty: true,
          refundedQty: true,
          product: { select: { name: true } },
          size: { select: { label: true } },
        },
      },
    },
  },
  trackingEvents: {
    orderBy: [{ occurredAt: "desc" }, { receivedAt: "desc" }],
    select: {
      id: true,
      code: true,
      source: true,
      rawStatus: true,
      reasonCode: true,
      note: true,
      occurredAt: true,
      appliedToStatus: true,
      partner: { select: { name: true } },
      actorUser: { select: { name: true } },
    },
  },
} satisfies Prisma.ShipmentSelect;

export type ShipmentDetailRecord = Prisma.ShipmentGetPayload<{
  select: typeof shipmentDetailSelect;
}>;

const orderToPackSelect = {
  id: true,
  createdAt: true,
  fullName: true,
  city: true,
  paymentMethod: true,
  shelfSpots: { select: { hubId: true, spotNumber: true } },
  fulfilmentGroups: {
    where: { pickupStatus: { not: null } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      hubId: true,
      pickupStatus: true,
      shipmentId: true,
      brand: { select: { name: true } },
      bagTag: { select: { code: true } },
      items: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          qty: true,
          refundedQty: true,
          inspectionStatus: true,
          failedQty: true,
          product: { select: { name: true } },
          size: { select: { label: true } },
        },
      },
    },
  },
} satisfies Prisma.OrderSelect;

export type OrderToPackRecord = Prisma.OrderGetPayload<{ select: typeof orderToPackSelect }>;

export const logisticsShipmentRepository = {
  async listShipmentsForHub(params: {
    hubId: string;
    queue: ShipmentQueue;
    searchText?: string;
    cursor?: string;
    limit: number;
  }): Promise<ShipmentSummaryRecord[]> {
    return prisma.shipment.findMany({
      where: { ...hubShipmentsWhere(params), ...QUEUE_WHERE[params.queue] },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: params.limit + PAGE_LOOKAHEAD,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: PAGE_LOOKAHEAD } : {}),
      select: shipmentSummarySelect,
    });
  },

  async countShipmentsByQueue(scope: {
    hubId: string;
    searchText?: string;
  }): Promise<Record<ShipmentQueue, number>> {
    const where = hubShipmentsWhere(scope);
    const countQueue = (queue: ShipmentQueue) =>
      prisma.shipment.count({ where: { ...where, ...QUEUE_WHERE[queue] } });
    const [toBook, toHandOver, statusRows] = await Promise.all([
      countQueue(SHIPMENT_QUEUE.TO_BOOK),
      countQueue(SHIPMENT_QUEUE.TO_HAND_OVER),
      prisma.shipment.groupBy({
        by: ["status"],
        where: {
          ...where,
          status: { in: [...SHIPMENT_STATUSES_WITH_PARTNER, ...FINISHED_STATUSES] },
        },
        _count: { _all: true },
      }),
    ]);
    const countStatuses = (statuses: readonly ShipmentStatus[]) =>
      statusRows
        .filter(({ status }) => statuses.includes(status))
        .reduce((total, { _count }) => total + _count._all, NO_SHIPMENTS);
    return {
      [SHIPMENT_QUEUE.TO_BOOK]: toBook,
      [SHIPMENT_QUEUE.TO_HAND_OVER]: toHandOver,
      [SHIPMENT_QUEUE.WITH_PARTNER]: countStatuses(SHIPMENT_STATUSES_WITH_PARTNER),
      [SHIPMENT_QUEUE.FINISHED]: countStatuses(FINISHED_STATUSES),
    };
  },

  async findShipmentDetail(shipmentId: string): Promise<ShipmentDetailRecord | null> {
    return prisma.shipment.findUnique({ where: { id: shipmentId }, select: shipmentDetailSelect });
  },

  async findOrderToPack(orderId: string): Promise<OrderToPackRecord | null> {
    return prisma.order.findUnique({ where: { id: orderId }, select: orderToPackSelect });
  },

  async listOrdersToPack(params: {
    hubId: string;
    cursor?: string;
    limit: number;
  }): Promise<OrderToPackRecord[]> {
    return prisma.order.findMany({
      where: {
        fulfilmentGroups: { some: { hubId: params.hubId, ...PICKUP_WAITING_TO_PACK_WHERE } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: params.limit + PAGE_LOOKAHEAD,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: PAGE_LOOKAHEAD } : {}),
      select: orderToPackSelect,
    });
  },
};
