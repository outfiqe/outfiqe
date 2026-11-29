import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { isUniqueConstraintError } from "#lib/prisma.utils.js";
import { AppError } from "#middlewares/error-handler.js";

import { coverageErrors } from "../delivery-coverage/coverage.errors.js";
import { logisticsCoverageService } from "../delivery-coverage/coverage.service.js";
import { diffCoverageRules, hasAnyRules } from "../delivery-coverage/coverage.utils.js";
import { coverageRuleService } from "../delivery-coverage/coverage-rule.service.js";
import { logisticsHubRepository } from "../hubs/hub.repository.js";
import { logisticsErrors } from "../logistics.errors.js";
import type { CoveragePartner } from "../logistics.location-coverage.types.js";
import { partnerAdapterRegistry } from "./adapters/partner-adapter.registry.js";
import {
  logisticsPartnerRepository,
  type PartnerRecord,
  type PartnerWriteFields,
} from "./partner.repository.js";
import type {
  PartnerAccountBody,
  PartnerBody,
  ReplacePartnerCoverageBody,
  ReplacePartnerZonesBody,
  SavePartnerStatusMapBody,
} from "./partner.schemas.js";
import type {
  PartnerCoverageDryRunResult,
  PartnerCoverageResult,
  PartnerView,
} from "./partner.types.js";
import { toPartnerView } from "./partner.utils.js";
import { normalizePartnerRawStatus } from "./partner-status.utils.js";

const hasNoDuplicates = (values: readonly string[]) => new Set(values).size === values.length;

const partnerNotFoundError = () => logisticsErrors.partnerNotFound();

const requirePartner = async (partnerId: string) => {
  const partner = await logisticsPartnerRepository.findPartnerById(partnerId);
  if (!partner) throw partnerNotFoundError();
  return partner;
};

const requireHubInPartnerCountry = async (hubId: string, countryCode: string) => {
  const hub = await logisticsHubRepository.findHubById(hubId);
  if (!hub) throw logisticsErrors.hubNotFound();
  if (hub.countryCode !== countryCode) {
    throw new AppError(
      "HUB_NOT_IN_PARTNER_COUNTRY",
      "This partner works in a different country from the hub.",
      HTTP_STATUS.UNPROCESSABLE_ENTITY,
    );
  }
  return hub;
};

const toPartnerWriteFields = (body: PartnerBody): PartnerWriteFields => ({
  ...body,
  ...partnerAdapterRegistry.describeCapabilities(body.adapterKey),
});

const withPartnerCodeConflictHandling = async <Result>(write: () => Promise<Result>) => {
  try {
    return await write();
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    throw new AppError(
      "PARTNER_CODE_TAKEN",
      "Another delivery partner already uses that code.",
      HTTP_STATUS.CONFLICT,
    );
  }
};

const toPartnerViews = async (partners: readonly PartnerRecord[]): Promise<PartnerView[]> => {
  const descriptionsByLocationId = await coverageRuleService.describeLocations(
    partners.flatMap(({ coverage }) => coverage.map(({ locationId }) => locationId)),
  );
  return partners.map((partner) => toPartnerView(partner, descriptionsByLocationId));
};

const toSinglePartnerView = async (partner: PartnerRecord): Promise<PartnerView> => {
  const [partnerView] = await toPartnerViews([partner]);
  return partnerView ?? toPartnerView(partner, new Map());
};

const reloadPartnerView = async (partnerId: string): Promise<PartnerView> =>
  toSinglePartnerView(await requirePartner(partnerId));

const toCoveragePartner = (partner: PartnerRecord): CoveragePartner => ({
  id: partner.id,
  name: partner.name,
  adapterKey: partner.adapterKey,
  isActive: partner.isActive,
  supportsCod: partner.supportsCod,
  activeAccounts: partner.accounts
    .filter(({ isActive }) => isActive)
    .map(({ id, hubId }) => ({ id, hubId })),
});

const requireAccountAtHub = (partner: PartnerRecord, hubId: string): void => {
  const hasAccountAtHub = partner.accounts.some((account) => account.hubId === hubId);
  if (!hasAccountAtHub) {
    throw new AppError(
      "PARTNER_HAS_NO_ACCOUNT_AT_HUB",
      "Add our merchant account with this partner for the hub first.",
      HTTP_STATUS.CONFLICT,
    );
  }
};

export const logisticsPartnerService = {
  async listPartners(): Promise<PartnerView[]> {
    return toPartnerViews(await logisticsPartnerRepository.listPartners());
  },

  async getPartner(partnerId: string): Promise<PartnerView> {
    return reloadPartnerView(partnerId);
  },

  async createPartner(body: PartnerBody): Promise<PartnerView> {
    const partner = await withPartnerCodeConflictHandling(() =>
      logisticsPartnerRepository.createPartner(toPartnerWriteFields(body)),
    );
    return toSinglePartnerView(partner);
  },

  async updatePartner(partnerId: string, body: PartnerBody): Promise<PartnerView> {
    const currentPartner = await requirePartner(partnerId);
    const isMovingCountryWithSetup =
      body.countryCode !== currentPartner.countryCode &&
      (hasAnyRules(currentPartner.accounts) ||
        hasAnyRules(currentPartner.zones) ||
        hasAnyRules(currentPartner.coverage));
    if (isMovingCountryWithSetup) {
      throw new AppError(
        "PARTNER_HAS_HUB_SETUP",
        "Remove this partner's hub accounts and areas before moving it to another country.",
        HTTP_STATUS.CONFLICT,
      );
    }
    const partner = await withPartnerCodeConflictHandling(() =>
      logisticsPartnerRepository.updatePartner(partnerId, toPartnerWriteFields(body)),
    );
    return toSinglePartnerView(partner);
  },

  async savePartnerAccount(
    partnerId: string,
    hubId: string,
    body: PartnerAccountBody,
  ): Promise<PartnerView> {
    const partner = await requirePartner(partnerId);
    await requireHubInPartnerCountry(hubId, partner.countryCode);
    await logisticsPartnerRepository.upsertPartnerAccount(partnerId, hubId, body);
    return reloadPartnerView(partnerId);
  },

  async replacePartnerZones(
    partnerId: string,
    { hubId, zones }: ReplacePartnerZonesBody,
  ): Promise<PartnerView> {
    const partner = await requirePartner(partnerId);
    await requireHubInPartnerCountry(hubId, partner.countryCode);
    requireAccountAtHub(partner, hubId);
    const deliveryZoneIds = zones.map(({ deliveryZoneId }) => deliveryZoneId);
    const matchingZoneCount = await logisticsHubRepository.countZonesInCountry(
      deliveryZoneIds,
      partner.countryCode,
    );
    if (matchingZoneCount !== deliveryZoneIds.length) {
      throw new AppError(
        "PARTNER_ZONE_NOT_IN_COUNTRY",
        "Every area must be a delivery zone in the partner's country.",
        HTTP_STATUS.UNPROCESSABLE_ENTITY,
      );
    }
    await prisma.$transaction((tx) =>
      logisticsPartnerRepository.replacePartnerZonesForHub(tx, { partnerId, hubId, zones }),
    );
    return reloadPartnerView(partnerId);
  },

  async replacePartnerCoverage(
    partnerId: string,
    { hubId, rules }: ReplacePartnerCoverageBody,
    isDryRun: boolean,
  ): Promise<PartnerCoverageResult | PartnerCoverageDryRunResult> {
    const partner = await requirePartner(partnerId);
    await requireHubInPartnerCountry(hubId, partner.countryCode);
    requireAccountAtHub(partner, hubId);
    await coverageRuleService.assertRulesAreValid({
      rules,
      countryCode: partner.countryCode,
      notInCountryError: coverageErrors.partnerLocationNotInCountry,
    });
    const gaps = await logisticsCoverageService.findGapsIntroducedByPartnerRules({
      partner: toCoveragePartner(partner),
      countryCode: partner.countryCode,
      hubId,
      rules,
    });
    if (isDryRun) return { gaps };

    await prisma.$transaction(async (tx) => {
      const storedRules = await logisticsPartnerRepository.findStoredCoverageForHub(tx, {
        partnerId,
        hubId,
      });
      await logisticsPartnerRepository.applyCoverageDiff(
        tx,
        { partnerId, hubId },
        diffCoverageRules(storedRules, rules),
      );
    });
    return { partner: await reloadPartnerView(partnerId), gaps };
  },

  async savePartnerStatusMap(
    partnerId: string,
    { mappings }: SavePartnerStatusMapBody,
  ): Promise<PartnerView> {
    await requirePartner(partnerId);
    const normalizedMappings = mappings.map((mapping) => ({
      ...mapping,
      rawStatus: normalizePartnerRawStatus(mapping.rawStatus),
    }));
    if (!hasNoDuplicates(normalizedMappings.map(({ rawStatus }) => rawStatus))) {
      throw new AppError(
        "DUPLICATE_PARTNER_STATUS",
        "Each of the partner's status words can only be mapped once.",
        HTTP_STATUS.UNPROCESSABLE_ENTITY,
      );
    }
    await prisma.$transaction((tx) =>
      logisticsPartnerRepository.replacePartnerStatusMap(tx, partnerId, normalizedMappings),
    );
    return reloadPartnerView(partnerId);
  },
};
