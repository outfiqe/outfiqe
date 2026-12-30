import { normalizeParcelCode } from "@outfiqe/utils";

import type { Prisma } from "#generated/prisma/client.js";
import { isUuid, toUuidPrefixRange } from "#lib/uuid.utils.js";

const ORDER_REFERENCE_MARKER = "#";
const CODE_SEPARATOR_PATTERN = /[\s-]/g;

const toTrackingCodeFragment = (searchText: string): string =>
  normalizeParcelCode(searchText) ?? searchText.toUpperCase().replace(CODE_SEPARATOR_PATTERN, "");

const toOrderIdMatches = (searchText: string): Prisma.ShipmentWhereInput[] => {
  if (isUuid(searchText)) return [{ orderId: searchText.toLowerCase() }];
  const orderIdRange = toUuidPrefixRange(searchText);
  return orderIdRange ? [{ orderId: orderIdRange }] : [];
};

export const toParcelSearchWhere = (searchText: string): Prisma.ShipmentWhereInput => {
  const searchTerm = searchText.replace(ORDER_REFERENCE_MARKER, "").trim();
  const trackingCodeFragment = toTrackingCodeFragment(searchTerm);
  const textMatch = { contains: searchTerm, mode: "insensitive" } as const;

  return {
    OR: [
      ...(trackingCodeFragment ? [{ trackingCode: { contains: trackingCodeFragment } }] : []),
      ...toOrderIdMatches(searchTerm),
      { order: { fullName: textMatch } },
      { bookings: { some: { partnerReference: textMatch } } },
    ],
  };
};
