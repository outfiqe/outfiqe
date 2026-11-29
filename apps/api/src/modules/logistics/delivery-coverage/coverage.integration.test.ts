import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { LocationLevel } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import { createRoleLimitedStaffSession } from "#test/integration/auth-helpers.js";
import {
  coverLocationsForPickup,
  createDeliveryPartnerCoveringLocations,
  createHub,
} from "#test/integration/hub-fixtures.js";
import { createStaffForHub } from "#test/integration/hub-operation-fixtures.js";
import {
  checkoutReadyLocationId,
  findSeededDistrict,
} from "#test/integration/location-fixtures.js";
import { createPurchasableProduct } from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { CoverageGapKind } from "./coverage.types.js";

const HUBS_PATH = "/api/logistics/admin/hubs";
const PARTNERS_PATH = "/api/logistics/admin/partners";
const GAPS_PATH = "/api/logistics/admin/coverage-gaps";
const UNKNOWN_ID = "00000000-0000-4000-8000-000000000009";
const DRY_RUN = "?dryRun=true";
const TWO_MUNICIPALITIES = 2;
const NO_ROWS = 0;
const PRODUCT_PRICE = 1000;

const findDistrictWithMunicipalities = async (districtName: string) => {
  const district = await findSeededDistrict(districtName);
  const [firstMunicipality, secondMunicipality] = await prisma.location.findMany({
    where: { parentId: district.id, level: LocationLevel.MUNICIPALITY },
    orderBy: { nameNormalized: "asc" },
    take: TWO_MUNICIPALITIES,
  });
  if (!firstMunicipality || !secondMunicipality) throw new Error("District needs municipalities");
  return { district, firstMunicipality, secondMunicipality };
};

const putHubCoverage = (
  authHeader: string,
  hubId: string,
  rules: { locationId: string; isExcluded: boolean }[],
  query = "",
) =>
  request(testApp)
    .put(`${HUBS_PATH}/${hubId}/pickup-coverage${query}`)
    .set("Authorization", authHeader)
    .send({ rules });

const putPartnerCoverage = (
  authHeader: string,
  partnerId: string,
  body: {
    hubId: string;
    rules: { locationId: string; isExcluded: boolean; priority: number }[];
  },
  query = "",
) =>
  request(testApp)
    .put(`${PARTNERS_PATH}/${partnerId}/coverage${query}`)
    .set("Authorization", authHeader)
    .send(body);

beforeEach(async () => {
  await redis.flushdb();
});

describe("hub pickup coverage endpoint", () => {
  it("replaces the hub's pickup rules and returns labelled coverage with the gaps it introduces", async () => {
    const staff = await createStaffForHub();
    const { district, firstMunicipality } = await findDistrictWithMunicipalities("Kathmandu");
    const hub = await createHub();

    const response = await putHubCoverage(staff.authHeader, hub.id, [
      { locationId: district.id, isExcluded: false },
      { locationId: firstMunicipality.id, isExcluded: true },
    ]);
    const replaced = await putHubCoverage(staff.authHeader, hub.id, [
      { locationId: district.id, isExcluded: false },
    ]);
    const listed = await request(testApp).get(HUBS_PATH).set("Authorization", staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.hub.pickupCoverage).toEqual([
      expect.objectContaining({
        locationId: district.id,
        level: LocationLevel.DISTRICT,
        isExcluded: false,
      }),
      expect.objectContaining({ locationId: firstMunicipality.id, isExcluded: true }),
    ]);
    expect(response.body.data.gaps).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.HUB_WITHOUT_DELIVERY, hubId: hub.id }),
    ]);
    expect(replaced.body.data.hub.pickupCoverage).toHaveLength(1);
    expect(listed.body.data.hubs[0].pickupCoverage).toHaveLength(1);
  });

  it("checks a change without saving it when dryRun is set", async () => {
    const staff = await createStaffForHub();
    const { district } = await findDistrictWithMunicipalities("Kathmandu");
    const hub = await createHub();

    const response = await putHubCoverage(
      staff.authHeader,
      hub.id,
      [{ locationId: district.id, isExcluded: false }],
      DRY_RUN,
    );

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.hub).toBeUndefined();
    expect(response.body.data.gaps).toEqual([
      expect.objectContaining({ kind: CoverageGapKind.HUB_WITHOUT_DELIVERY }),
    ]);
    expect(await prisma.hubPickupCoverage.count({ where: { hubId: hub.id } })).toBe(NO_ROWS);
  });

  it("refuses unknown places, exclusions without coverage and repeated places", async () => {
    const staff = await createStaffForHub();
    const { district, firstMunicipality } = await findDistrictWithMunicipalities("Kathmandu");
    const hub = await createHub();

    const unknownPlace = await putHubCoverage(staff.authHeader, hub.id, [
      { locationId: UNKNOWN_ID, isExcluded: false },
    ]);
    const exclusionOnly = await putHubCoverage(staff.authHeader, hub.id, [
      { locationId: firstMunicipality.id, isExcluded: true },
    ]);
    const repeated = await putHubCoverage(staff.authHeader, hub.id, [
      { locationId: district.id, isExcluded: false },
      { locationId: district.id, isExcluded: false },
    ]);
    const unknownHub = await putHubCoverage(staff.authHeader, UNKNOWN_ID, []);

    expect(unknownPlace.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(unknownPlace.body.code).toBe("PICKUP_LOCATION_NOT_IN_HUB_COUNTRY");
    expect(exclusionOnly.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(exclusionOnly.body.code).toBe("EXCLUSION_WITHOUT_COVERAGE");
    expect(repeated.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(unknownHub.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("is limited to staff who manage logistics", async () => {
    const viewer = await createRoleLimitedStaffSession("platform:logistics:read");
    const hub = await createHub();

    const viewerWrite = await putHubCoverage(viewer.authHeader, hub.id, []);

    expect(viewerWrite.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

describe("partner delivery coverage endpoint", () => {
  it("saves rules for one hub, keeps priorities and returns labelled coverage", async () => {
    const staff = await createStaffForHub();
    const { district, firstMunicipality } = await findDistrictWithMunicipalities("Lalitpur");
    const hub = await createHub();
    const partner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [],
    });

    const response = await putPartnerCoverage(staff.authHeader, partner.id, {
      hubId: hub.id,
      rules: [
        { locationId: district.id, isExcluded: false, priority: 3 },
        { locationId: firstMunicipality.id, isExcluded: true, priority: 0 },
      ],
    });
    const fetched = await request(testApp)
      .get(`${PARTNERS_PATH}/${partner.id}`)
      .set("Authorization", staff.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.partner.coverage).toEqual([
      expect.objectContaining({
        hubId: hub.id,
        locationId: firstMunicipality.id,
        isExcluded: true,
        priority: 0,
      }),
      expect.objectContaining({
        hubId: hub.id,
        locationId: district.id,
        isExcluded: false,
        priority: 3,
        level: LocationLevel.DISTRICT,
      }),
    ]);
    expect(fetched.body.data.coverage).toHaveLength(TWO_MUNICIPALITIES);
  });

  it("reports the priced area a removal would leave unserved, and saves nothing on dryRun", async () => {
    const staff = await createStaffForHub();
    const { district } = await findDistrictWithMunicipalities("Lalitpur");
    await prisma.deliveryZone.create({
      data: {
        name: "Valley",
        standardDeliveryFee: 100,
        freeDeliveryThreshold: 5000,
        codHandlingFee: 0,
        locations: { create: [{ locationId: district.id }] },
      },
    });
    const hub = await createHub();
    const partner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
    });

    const dryRun = await putPartnerCoverage(
      staff.authHeader,
      partner.id,
      { hubId: hub.id, rules: [] },
      DRY_RUN,
    );

    expect(dryRun.body.data.gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.PRICED_BUT_UNSERVED,
        locationId: district.id,
        label: expect.stringContaining("Lalitpur"),
      }),
    ]);
    expect(await prisma.deliveryPartnerCoverage.count({ where: { partnerId: partner.id } })).toBe(
      1,
    );

    const saved = await putPartnerCoverage(staff.authHeader, partner.id, {
      hubId: hub.id,
      rules: [],
    });

    expect(saved.body.data.gaps).toHaveLength(1);
    expect(await prisma.deliveryPartnerCoverage.count({ where: { partnerId: partner.id } })).toBe(
      NO_ROWS,
    );
  });

  it("refuses a hub without our account, unknown places, bad priorities and exclusions without coverage", async () => {
    const staff = await createStaffForHub();
    const viewer = await createRoleLimitedStaffSession("platform:logistics:read");
    const { district, firstMunicipality } = await findDistrictWithMunicipalities("Lalitpur");
    const hub = await createHub();
    const otherHub = await createHub();
    const partner = await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [district.id],
    });
    const validRule = { locationId: district.id, isExcluded: false, priority: 0 };

    const noAccount = await putPartnerCoverage(staff.authHeader, partner.id, {
      hubId: otherHub.id,
      rules: [validRule],
    });
    const unknownPlace = await putPartnerCoverage(staff.authHeader, partner.id, {
      hubId: hub.id,
      rules: [{ ...validRule, locationId: UNKNOWN_ID }],
    });
    const badPriority = await putPartnerCoverage(staff.authHeader, partner.id, {
      hubId: hub.id,
      rules: [{ ...validRule, priority: 101 }],
    });
    const exclusionOnly = await putPartnerCoverage(staff.authHeader, partner.id, {
      hubId: hub.id,
      rules: [{ locationId: firstMunicipality.id, isExcluded: true, priority: 0 }],
    });
    const viewerWrite = await putPartnerCoverage(viewer.authHeader, partner.id, {
      hubId: hub.id,
      rules: [validRule],
    });

    expect(noAccount.body.code).toBe("PARTNER_HAS_NO_ACCOUNT_AT_HUB");
    expect(unknownPlace.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(unknownPlace.body.code).toBe("PARTNER_LOCATION_NOT_IN_COUNTRY");
    expect(badPriority.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(exclusionOnly.body.code).toBe("EXCLUSION_WITHOUT_COVERAGE");
    expect(viewerWrite.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});

describe("coverage gaps endpoint", () => {
  it("lists priced areas nobody serves, areas without cash, and hubs without delivery", async () => {
    const viewer = await createRoleLimitedStaffSession("platform:logistics:read");
    const { district: unservedDistrict } = await findDistrictWithMunicipalities("Kathmandu");
    const { district: prepaidDistrict } = await findDistrictWithMunicipalities("Lalitpur");
    await prisma.deliveryZone.create({
      data: {
        name: "Priced",
        standardDeliveryFee: 100,
        freeDeliveryThreshold: 5000,
        codHandlingFee: 0,
        locations: { create: [{ locationId: unservedDistrict.id }] },
      },
    });
    const hub = await createHub();
    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [prepaidDistrict.id],
      supportsCod: false,
    });
    const hubWithoutDelivery = await createHub();
    await coverLocationsForPickup(hubWithoutDelivery.id, [unservedDistrict.id]);

    const response = await request(testApp)
      .get(`${GAPS_PATH}?countryCode=NP`)
      .set("Authorization", viewer.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.PRICED_BUT_UNSERVED,
        locationId: unservedDistrict.id,
      }),
      expect.objectContaining({
        kind: CoverageGapKind.SERVED_WITHOUT_CASH,
        locationId: prepaidDistrict.id,
      }),
      expect.objectContaining({
        kind: CoverageGapKind.HUB_WITHOUT_DELIVERY,
        hubId: hubWithoutDelivery.id,
        label: hubWithoutDelivery.name,
      }),
    ]);
  });

  it("lists a brand whose default pickup address no hub collects from, until a hub does", async () => {
    const viewer = await createRoleLimitedStaffSession("platform:logistics:read");
    const { brand } = await createPurchasableProduct(PRODUCT_PRICE);

    const uncovered = await request(testApp)
      .get(`${GAPS_PATH}?countryCode=NP`)
      .set("Authorization", viewer.authHeader);
    const hub = await createHub();
    await coverLocationsForPickup(hub.id, [await checkoutReadyLocationId()]);
    await createDeliveryPartnerCoveringLocations({
      hubId: hub.id,
      locationIds: [await checkoutReadyLocationId()],
    });
    const covered = await request(testApp)
      .get(`${GAPS_PATH}?countryCode=NP`)
      .set("Authorization", viewer.authHeader);

    expect(uncovered.body.data.gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.BRAND_PICKUP_UNCOVERED,
        brandId: brand.id,
        label: brand.name,
      }),
    ]);
    expect(covered.body.data.gaps).toEqual([]);
  });

  it("lists a brand whose default pickup address isn't tied to a place", async () => {
    const viewer = await createRoleLimitedStaffSession("platform:logistics:read");
    const { brand } = await createPurchasableProduct(PRODUCT_PRICE);
    await prisma.brandPickupLocation.updateMany({
      where: { brandId: brand.id },
      data: { locationId: null },
    });

    const response = await request(testApp)
      .get(`${GAPS_PATH}?countryCode=NP`)
      .set("Authorization", viewer.authHeader);

    expect(response.body.data.gaps).toEqual([
      expect.objectContaining({
        kind: CoverageGapKind.BRAND_PICKUP_UNCOVERED,
        brandId: brand.id,
        locationId: null,
      }),
    ]);
  });

  it("is empty when nothing is configured and closed to staff without logistics access", async () => {
    const viewer = await createRoleLimitedStaffSession("platform:logistics:read");
    const outsider = await createRoleLimitedStaffSession();

    const empty = await request(testApp).get(GAPS_PATH).set("Authorization", viewer.authHeader);
    const refused = await request(testApp).get(GAPS_PATH).set("Authorization", outsider.authHeader);

    expect(empty.body.data.gaps).toEqual([]);
    expect(refused.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});
