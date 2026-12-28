import type { StatusDescription } from "../record-list/recordList.types";
import {
  OUTFIQE_FULFILMENT_MODE,
  PICKUP_STATUS_DESCRIPTION,
  RETURN_AUTO_CONFIRMED_LABEL,
  RETURN_STATUS_LABEL,
  SHIPMENT_STATUS_DESCRIPTION,
} from "./brandDashboard.constants";
import type {
  BrandPickupLocationCardLocation,
  BrandProductDiscount,
  BrandReturnRowLine,
  BrandReturnRowReturn,
  BrandSaleRowSale,
  BrandShipmentStatusSource,
  BrandTagRejection,
} from "./brandDashboard.types";

const BASIS_POINTS_PER_PERCENT = 100;
const NO_UNITS = 0;
const SINGLE_ITEM = 1;
const MAP_LINK_BASE = "https://www.google.com/maps/search/?api=1&query=";

export const formatRupees = (amount: number): string => `Rs. ${amount.toLocaleString()}`;

export const describeItemCount = (count: number): string =>
  `${count.toLocaleString()} ${count === SINGLE_ITEM ? "item" : "items"}`;

export const describeShipmentStatus = ({
  status,
  fulfilmentMode,
  pickupStatus,
}: BrandShipmentStatusSource): StatusDescription => {
  const pickupDescription = pickupStatus ? PICKUP_STATUS_DESCRIPTION[pickupStatus] : undefined;
  return fulfilmentMode === OUTFIQE_FULFILMENT_MODE && pickupDescription
    ? pickupDescription
    : SHIPMENT_STATUS_DESCRIPTION[status];
};

export const describeDiscountSize = ({
  discountType,
  percentBasisPoints,
  fixedAmount,
}: BrandProductDiscount): string =>
  discountType === "PERCENT"
    ? `${(percentBasisPoints ?? 0) / BASIS_POINTS_PER_PERCENT}% off`
    : `${formatRupees(fixedAmount ?? 0)} off`;

export const describeReturnLine = ({
  sizeLabel,
  resellableQty,
  damagedQty,
}: Pick<BrandReturnRowLine, "sizeLabel" | "resellableQty" | "damagedQty">): string =>
  [
    `Size ${sizeLabel}`,
    resellableQty > NO_UNITS ? `${resellableQty} fine` : null,
    damagedQty > NO_UNITS ? `${damagedQty} damaged` : null,
  ]
    .filter(Boolean)
    .join(" · ");

export const describeReturnStatus = ({
  status,
  isAutoConfirmed,
}: Pick<BrandReturnRowReturn, "status" | "isAutoConfirmed">): StatusDescription => {
  if (status !== "CONFIRMED") return { label: RETURN_STATUS_LABEL[status], tone: "neutral" };
  return {
    label: isAutoConfirmed ? RETURN_AUTO_CONFIRMED_LABEL : RETURN_STATUS_LABEL.CONFIRMED,
    tone: "positive",
  };
};

export const describeSaleBreakdown = ({
  grossAmount,
  platformFee,
  netAmount,
}: Pick<BrandSaleRowSale, "grossAmount" | "platformFee" | "netAmount">): string =>
  `Sold for ${formatRupees(grossAmount)} · Outfiqe fee ${formatRupees(platformFee)} · You earn ${formatRupees(netAmount)}`;

export const buildMapPinHref = ({
  latitude,
  longitude,
}: Pick<BrandPickupLocationCardLocation, "latitude" | "longitude">): string | null =>
  latitude === null || longitude === null ? null : `${MAP_LINK_BASE}${latitude},${longitude}`;

export const buildTagRejection = (
  reason: BrandTagRejection["reason"],
  note: string,
): BrandTagRejection | null => {
  const trimmedNote = note.trim();
  if (trimmedNote) return { reason, note: trimmedNote };
  return reason === "OTHER" ? null : { reason };
};
