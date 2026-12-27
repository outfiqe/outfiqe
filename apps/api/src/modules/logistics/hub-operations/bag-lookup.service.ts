import { formatParcelCode } from "@outfiqe/utils";

import { PickupStatus } from "#generated/prisma/enums.js";

import { logisticsShipmentRepository } from "../shipments/shipment.repository.js";
import type { OrderToPackView } from "../shipments/shipment.types.js";
import { toOrderToPackView } from "../shipments/shipment.utils.js";
import { type BagForLookup, logisticsHubOperationRepository } from "./hub-operation.repository.js";
import type { BagLookupQuery } from "./hub-operation.schemas.js";
import type { BagLookupView } from "./hub-operation.types.js";
import { codeNotRecognisedError, requireBagOfHub, resolveScannedBag } from "./scanned-bag.js";

const findOrderWaitingToPack = async (
  { id, orderId, pickupStatus, shipmentId }: BagForLookup,
  hubId: string,
): Promise<OrderToPackView | null> => {
  if (pickupStatus !== PickupStatus.AT_HUB || shipmentId !== null) return null;
  const order = await logisticsShipmentRepository.findOrderToPack(orderId);
  if (!order) return null;
  const orderToPack = toOrderToPackView(order, hubId);
  const isWaiting = orderToPack.pickupsAtHub.some((pickup) => pickup.fulfilmentGroupId === id);
  return isWaiting ? orderToPack : null;
};

const toBagLookupView = (
  bag: BagForLookup,
  orderToPack: OrderToPackView | null,
): BagLookupView => ({
  fulfilmentGroupId: bag.id,
  orderId: bag.orderId,
  placedAt: bag.order.createdAt.toISOString(),
  brandName: bag.brand.name,
  bagTagCode: bag.bagTag?.code ?? null,
  pickupStatus: bag.pickupStatus,
  items: bag.items.map(({ qty, refundedQty, product, size }) => ({
    productName: product.name,
    sizeLabel: size.label,
    qty,
    refundedQty,
  })),
  parcel: bag.shipment
    ? {
        shipmentId: bag.shipment.id,
        trackingCode: bag.shipment.trackingCode,
        displayTrackingCode: formatParcelCode(bag.shipment.trackingCode),
        status: bag.shipment.status,
        deliveredAt: bag.shipment.deliveredAt?.toISOString() ?? null,
      }
    : null,
  isWaitingToPack: orderToPack !== null,
  orderToPack,
});

export const logisticsBagLookupService = {
  async lookUpBag({ hubId, code }: BagLookupQuery): Promise<BagLookupView> {
    const scannedBag = await resolveScannedBag(code);
    const bag = scannedBag
      ? await logisticsHubOperationRepository.findBagForLookup(scannedBag)
      : null;
    if (!bag) throw codeNotRecognisedError();
    requireBagOfHub(bag, hubId);
    return toBagLookupView(bag, await findOrderWaitingToPack(bag, hubId));
  },
};
