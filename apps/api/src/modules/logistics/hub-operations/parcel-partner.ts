import { HTTP_STATUS } from "#constants/http.constants.js";
import { DeliveryPartnerConnection } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";

import { logisticsLocationCoverage } from "../logistics.location-coverage.js";
import { partnerAdapterRegistry } from "../partners/adapters/partner-adapter.registry.js";

export type ParcelPartnerChoice = {
  partnerId: string;
  partnerName: string;
  partnerAccountId: string;
  connection: DeliveryPartnerConnection;
};

type ParcelPartnerRequest = {
  hubId: string;
  locationId: string | null;
  requiresCod: boolean;
  requestedPartnerId: string | null;
};

const connectionFor = (adapterKey: string): DeliveryPartnerConnection =>
  partnerAdapterRegistry.describeCapabilities(adapterKey).supportsBooking
    ? DeliveryPartnerConnection.API
    : DeliveryPartnerConnection.MANUAL;

export const logisticsParcelPartner = {
  async listEligiblePartners({
    hubId,
    locationId,
    requiresCod,
  }: Omit<ParcelPartnerRequest, "requestedPartnerId">): Promise<ParcelPartnerChoice[]> {
    if (locationId === null) return [];
    const partnerChoices = await logisticsLocationCoverage.listPartnerChoicesForLocation({
      hubId,
      locationId,
      requiresCod,
    });
    return partnerChoices.flatMap(({ partner }) => {
      const [account] = partner.accounts;
      return account
        ? [
            {
              partnerId: partner.id,
              partnerName: partner.name,
              partnerAccountId: account.id,
              connection: connectionFor(partner.adapterKey),
            },
          ]
        : [];
    });
  },

  async choosePartner(request: ParcelPartnerRequest): Promise<ParcelPartnerChoice | null> {
    const eligiblePartners = await logisticsParcelPartner.listEligiblePartners(request);
    const [preferredPartner] = eligiblePartners;
    if (request.requestedPartnerId === null) return preferredPartner ?? null;

    const requestedPartner = eligiblePartners.find(
      ({ partnerId }) => partnerId === request.requestedPartnerId,
    );
    if (!requestedPartner) {
      throw new AppError(
        "PARTNER_NOT_AVAILABLE",
        "That partner doesn't deliver this parcel from this hub. Pick another one.",
        HTTP_STATUS.CONFLICT,
      );
    }
    return requestedPartner;
  },
};
