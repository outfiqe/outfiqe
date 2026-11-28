import { describe, expect, it } from "vitest";

import { FulfilmentMode } from "#generated/prisma/enums.js";

import type { DeliverableBrand } from "./flow.types.js";
import {
  buildBrandDeliveryCoverage,
  isDeliverableBrand,
  toHubFulfilmentAssignment,
} from "./flow.utils.js";

const valleyBrandId = "brand-valley";
const pokharaBrandId = "brand-pokhara";
const noLocationBrandId = "brand-without-location";

const valleyLocation = {
  id: "location-valley",
  brandId: valleyBrandId,
  countryCode: "NP",
  cityNormalized: "lalitpur",
};
const pokharaLocation = {
  id: "location-pokhara",
  brandId: pokharaBrandId,
  countryCode: "NP",
  cityNormalized: "pokhara",
};
const hubIdByCoverageKey = new Map([["NP:lalitpur", "hub-kathmandu"]]);
const cashCollectingPartner = {
  hubIdsDelivering: new Set(["hub-kathmandu"]),
  hubIdsCollectingCash: new Set(["hub-kathmandu"]),
};
const prepaidOnlyPartner = {
  hubIdsDelivering: new Set(["hub-kathmandu"]),
  hubIdsCollectingCash: new Set<string>(),
};
const noPartner = { hubIdsDelivering: new Set<string>(), hubIdsCollectingCash: new Set<string>() };

describe("buildBrandDeliveryCoverage", () => {
  it("delivers a brand whose pickup location a hub covers when a partner reaches the customer", () => {
    expect(
      buildBrandDeliveryCoverage(
        [valleyBrandId],
        [valleyLocation],
        hubIdByCoverageKey,
        cashCollectingPartner,
      ),
    ).toEqual([
      {
        brandId: valleyBrandId,
        isDeliverable: true,
        hubId: "hub-kathmandu",
        pickupLocationId: "location-valley",
        canCollectCash: true,
      },
    ]);
  });

  it("can't deliver a brand whose pickup location is outside every hub's pickup area", () => {
    expect(
      buildBrandDeliveryCoverage(
        [pokharaBrandId],
        [pokharaLocation],
        hubIdByCoverageKey,
        cashCollectingPartner,
      ),
    ).toEqual([{ brandId: pokharaBrandId, isDeliverable: false }]);
  });

  it("can't deliver a brand with no pickup location", () => {
    expect(
      buildBrandDeliveryCoverage(
        [noLocationBrandId],
        [],
        hubIdByCoverageKey,
        cashCollectingPartner,
      ),
    ).toEqual([{ brandId: noLocationBrandId, isDeliverable: false }]);
  });

  it("can't deliver when no delivery partner reaches the customer from the hub", () => {
    const [coverage] = buildBrandDeliveryCoverage(
      [valleyBrandId],
      [valleyLocation],
      hubIdByCoverageKey,
      noPartner,
    );

    expect(coverage?.isDeliverable).toBe(false);
  });

  it("delivers without cash on delivery when the only partner doesn't collect cash", () => {
    const [coverage] = buildBrandDeliveryCoverage(
      [valleyBrandId],
      [valleyLocation],
      hubIdByCoverageKey,
      prepaidOnlyPartner,
    );

    expect(coverage).toMatchObject({ isDeliverable: true, canCollectCash: false });
  });

  it("decides each brand of a mixed order separately, in the order given", () => {
    const coverage = buildBrandDeliveryCoverage(
      [pokharaBrandId, valleyBrandId],
      [valleyLocation, pokharaLocation],
      hubIdByCoverageKey,
      cashCollectingPartner,
    );

    expect(coverage.map(({ brandId, isDeliverable }) => [brandId, isDeliverable])).toEqual([
      [pokharaBrandId, false],
      [valleyBrandId, true],
    ]);
  });
});

describe("isDeliverableBrand", () => {
  it("tells deliverable brands apart from undeliverable ones", () => {
    expect(isDeliverableBrand({ brandId: valleyBrandId, isDeliverable: false })).toBe(false);
  });
});

describe("toHubFulfilmentAssignment", () => {
  it("sends a deliverable brand through Outfiqe delivery from its hub and pickup location", () => {
    const deliverableBrand: DeliverableBrand = {
      brandId: valleyBrandId,
      isDeliverable: true,
      hubId: "hub-kathmandu",
      pickupLocationId: "location-valley",
      canCollectCash: true,
    };

    expect(toHubFulfilmentAssignment(deliverableBrand)).toEqual({
      brandId: valleyBrandId,
      fulfilmentMode: FulfilmentMode.OUTFIQE_LOGISTICS,
      hubId: "hub-kathmandu",
      pickupLocationId: "location-valley",
    });
  });
});
