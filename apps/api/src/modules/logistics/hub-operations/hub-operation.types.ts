import type {
  DeliveryPartnerConnection,
  PartnerBookingStatus,
  PickupStatus,
  ShipmentStatus,
} from "#generated/prisma/enums.js";

import type { OrderToPackView } from "../shipments/shipment.types.js";

export type PickupShelfView = {
  isInUse: boolean;
  isBagWaitingToPack: boolean;
  spotNumber: number | null;
  bagsAtHub: number;
  bagsExpected: number;
};

export type PickupCheckInView = {
  fulfilmentGroupId: string;
  orderId: string;
  brandName: string;
  bagTagCode: string;
  pickupStatus: PickupStatus | null;
  expectedUnits: number;
  countedUnits: number;
  hasCountMismatch: boolean;
  shelf: PickupShelfView;
};

export type BagLookupView = {
  fulfilmentGroupId: string;
  orderId: string;
  placedAt: string;
  brandName: string;
  bagTagCode: string | null;
  pickupStatus: PickupStatus | null;
  items: { productName: string; sizeLabel: string; qty: number; refundedQty: number }[];
  parcel: {
    shipmentId: string;
    trackingCode: string;
    displayTrackingCode: string;
    status: ShipmentStatus;
    deliveredAt: string | null;
  } | null;
  isWaitingToPack: boolean;
  orderToPack: OrderToPackView | null;
};

export type PickupInspectionView = {
  fulfilmentGroupId: string;
  orderId: string;
  failedUnits: number;
  refundId: string | null;
  pickupStatus: PickupStatus | null;
};

export type ParcelBookingSummary = {
  bookingId: string;
  partnerId: string;
  partnerName: string;
  status: PartnerBookingStatus;
  connection: DeliveryPartnerConnection;
  merchantReference: string;
  partnerReference: string | null;
  partnerTrackingUrl: string | null;
  failureReason: string | null;
};

export type PackedParcelView = {
  shipmentId: string;
  trackingCode: string;
  status: ShipmentStatus;
  codAmountToCollect: number;
  fulfilmentGroupIds: string[];
  booking: ParcelBookingSummary | null;
};

export type ParcelHandoverView = {
  shipmentId: string;
  trackingCode: string;
  status: ShipmentStatus;
};

export type ParcelLabelView = {
  shipmentId: string;
  trackingCode: string;
  displayTrackingCode: string;
  orderId: string;
  status: ShipmentStatus;
  currency: string;
  codAmountToCollect: number;
  isLabelUpToDate: boolean;
  labelPrintedAt: string | null;
  weightGrams: number;
  parcelCount: number;
  packedAt: string;
  recipient: {
    fullName: string;
    phone: string;
    address: string;
    city: string;
    landmark: string | null;
  };
  sender: { name: string; address: string; city: string; phone: string };
  partner: {
    name: string;
    partnerReference: string | null;
    partnerLabelUrl: string | null;
    status: PartnerBookingStatus;
  } | null;
};
