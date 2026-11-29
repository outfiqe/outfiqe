import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { toE164PhoneNumber } from "#lib/phone.utils.js";
import { AppError } from "#middlewares/error-handler.js";

import { coverageErrors } from "../delivery-coverage/coverage.errors.js";
import { logisticsCoverageService } from "../delivery-coverage/coverage.service.js";
import {
  diffCoverageRules,
  hasAnyRules,
  toCoverageRuleViews,
} from "../delivery-coverage/coverage.utils.js";
import { coverageRuleService } from "../delivery-coverage/coverage-rule.service.js";
import { logisticsErrors } from "../logistics.errors.js";
import { type HubRecord, logisticsHubRepository } from "./hub.repository.js";
import type { HubBody, SetHubPickupCoverageBody, SetHubPickupZonesBody } from "./hub.schemas.js";
import type {
  HubPickupCoverageDryRunResult,
  HubPickupCoverageResult,
  HubView,
} from "./hub.types.js";
import { toHubView } from "./hub.utils.js";

const requireHub = async (hubId: string) => {
  const hub = await logisticsHubRepository.findHubById(hubId);
  if (!hub) throw logisticsErrors.hubNotFound();
  return hub;
};

const toHubWriteFields = ({ phone, ...hub }: HubBody) => {
  const phoneE164 = toE164PhoneNumber(phone, hub.countryCode);
  if (!phoneE164) {
    throw new AppError(
      "INVALID_PHONE",
      "That phone number isn't valid for the hub's country.",
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  return { ...hub, phoneE164 };
};

const toHubViews = async (hubs: readonly HubRecord[]): Promise<HubView[]> => {
  const descriptionsByLocationId = await coverageRuleService.describeLocations(
    hubs.flatMap(({ pickupCoverage }) => pickupCoverage.map(({ locationId }) => locationId)),
  );
  return hubs.map((hub) =>
    toHubView(hub, toCoverageRuleViews(hub.pickupCoverage, descriptionsByLocationId)),
  );
};

const toSingleHubView = async (hub: HubRecord): Promise<HubView> => {
  const [hubView] = await toHubViews([hub]);
  return hubView ?? toHubView(hub, []);
};

export const logisticsHubService = {
  async listHubs(): Promise<HubView[]> {
    return toHubViews(await logisticsHubRepository.listHubs());
  },

  async createHub(body: HubBody): Promise<HubView> {
    return toSingleHubView(await logisticsHubRepository.createHub(toHubWriteFields(body)));
  },

  async updateHub(hubId: string, body: HubBody): Promise<HubView> {
    const currentHub = await requireHub(hubId);
    const hasPickupSetup =
      hasAnyRules(currentHub.pickupZones) || hasAnyRules(currentHub.pickupCoverage);
    const isMovingCountryWithZones = body.countryCode !== currentHub.countryCode && hasPickupSetup;
    if (isMovingCountryWithZones) {
      throw new AppError(
        "HUB_HAS_PICKUP_ZONES",
        "Remove the hub's pickup areas before moving it to another country.",
        HTTP_STATUS.CONFLICT,
      );
    }
    return toSingleHubView(await logisticsHubRepository.updateHub(hubId, toHubWriteFields(body)));
  },

  async setHubPickupZones(hubId: string, { deliveryZoneIds }: SetHubPickupZonesBody) {
    const hub = await requireHub(hubId);
    const matchingZoneCount = await logisticsHubRepository.countZonesInCountry(
      deliveryZoneIds,
      hub.countryCode,
    );
    if (matchingZoneCount !== deliveryZoneIds.length) {
      throw new AppError(
        "PICKUP_ZONE_NOT_IN_HUB_COUNTRY",
        "Every pickup area must be a delivery zone in the hub's country.",
        HTTP_STATUS.UNPROCESSABLE_ENTITY,
      );
    }

    const updatedHub = await prisma.$transaction(async (tx) => {
      await logisticsHubRepository.replaceHubPickupZones(tx, hubId, deliveryZoneIds);
      return logisticsHubRepository.findHubById(hubId, tx);
    });
    return toSingleHubView(updatedHub ?? hub);
  },

  async setHubPickupCoverage(
    hubId: string,
    { rules }: SetHubPickupCoverageBody,
    isDryRun: boolean,
  ): Promise<HubPickupCoverageResult | HubPickupCoverageDryRunResult> {
    const hub = await requireHub(hubId);
    await coverageRuleService.assertRulesAreValid({
      rules,
      countryCode: hub.countryCode,
      notInCountryError: coverageErrors.hubLocationNotInCountry,
    });
    const gaps = await logisticsCoverageService.findGapsIntroducedByHubPickupRules({ hub, rules });
    if (isDryRun) return { gaps };

    const updatedHub = await prisma.$transaction(async (tx) => {
      const storedRules = await logisticsHubRepository.findStoredPickupCoverage(tx, hubId);
      await logisticsHubRepository.applyPickupCoverageDiff(
        tx,
        hubId,
        diffCoverageRules(storedRules, rules),
      );
      return logisticsHubRepository.findHubById(hubId, tx);
    });
    return { hub: await toSingleHubView(updatedHub ?? hub), gaps };
  },
};
