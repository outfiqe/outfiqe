import { PICKUP_CODE_LENGTH } from "@outfiqe/utils";

import {
  PLATFORM_DEFAULT_COUNTRY_CODE,
  PLATFORM_DEFAULT_COUNTRY_SETTINGS,
} from "#constants/country.constants.js";
import { PickupStatus } from "#generated/prisma/enums.js";
import { toE164PhoneNumber } from "#lib/phone.utils.js";
import { generateRandomCode } from "#lib/random-code.utils.js";
import { calendarDateToUtcMidnight } from "#lib/working-days.utils.js";
import { deliveryZoneService } from "#modules/delivery-zones/delivery-zone.service.js";
import { logisticsFlowService } from "#modules/logistics/flow/flow.service.js";

import type { FulfilmentGroupSpec } from "../order.types.js";
import { toCheckoutHubAssignments } from "./checkout.delivery-coverage.js";

type CheckoutFulfilmentInput = {
  brandIds: string[];
  locationId: string;
  phone: string;
  orderPlacedAt: Date;
  requiresCashOnDelivery: boolean;
};

export type CheckoutFulfilmentPlan = {
  countryCode: string;
  currency: string;
  phoneE164: string | null;
  promisedDeliveryFrom: Date | null;
  promisedDeliveryBy: Date | null;
  fulfilmentGroupSpecs: FulfilmentGroupSpec[];
};

export const planCheckoutFulfilment = async ({
  brandIds,
  locationId,
  phone,
  orderPlacedAt,
  requiresCashOnDelivery,
}: CheckoutFulfilmentInput): Promise<CheckoutFulfilmentPlan> => {
  const countryCode = PLATFORM_DEFAULT_COUNTRY_CODE;
  const [deliveryCoverage, deliveryEstimate] = await Promise.all([
    logisticsFlowService.resolveDeliveryCoverageForBrands({
      brandIds,
      deliveryLocationId: locationId,
    }),
    deliveryZoneService.estimateDeliveryWindowForLocation(locationId, orderPlacedAt),
  ]);
  const assignments = toCheckoutHubAssignments(deliveryCoverage, requiresCashOnDelivery);

  return {
    countryCode,
    currency: PLATFORM_DEFAULT_COUNTRY_SETTINGS.currency,
    phoneE164: toE164PhoneNumber(phone, countryCode),
    promisedDeliveryFrom: deliveryEstimate
      ? calendarDateToUtcMidnight(deliveryEstimate.earliestDate)
      : null,
    promisedDeliveryBy: deliveryEstimate
      ? calendarDateToUtcMidnight(deliveryEstimate.latestDate)
      : null,
    fulfilmentGroupSpecs: assignments.map((assignment) => ({
      ...assignment,
      pickupStatus: PickupStatus.AWAITING_BRAND,
      pickupStatusChangedAt: orderPlacedAt,
      pickupCode: generateRandomCode(PICKUP_CODE_LENGTH),
    })),
  };
};
