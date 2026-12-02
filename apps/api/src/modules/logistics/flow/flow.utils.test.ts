import { describe, expect, it } from "vitest";

import { FulfilmentMode } from "#generated/prisma/enums.js";

import type { DeliverableBrand } from "./flow.types.js";
import {
  buildBrandDeliveryCoverageForLocations,
  isDeliverableBrand,
  toHubFulfilmentAssignment,
} from "./flow.utils.js";

const valleyBrandId = "brand-valley";
const pokharaBrandId = "brand-pokhara";
const noLocationBrandId = "brand-without-location";

const valleyPickupPoints = new Map([
  [valleyBrandId, { pickupLocationId: "location-valley", locationId: "area-lalitpur" }],
]);
const pokharaPickupPoints = new Map([
  [pokharaBrandId, { pickupLocationId: "location-pokhara", locationId: "area-pokhara" }],
]);
const hubIdByLocationId = new Map([["area-lalitpur", "hub-kathmandu"]]);
const cashCollectingPartner = {
  hubIdsDelivering: new Set(["hub-kathmandu"]),
  hubIdsCollectingCash: new Set(["hub-kathmandu"]),
};
const prepaidOnlyPartner = {
  hubIdsDelivering: new Set(["hub-kathmandu"]),
  hubIdsCollectingCash: new Set<string>(),
};
const noPartner = { hubIdsDelivering: new Set<string>(), hubIdsCollectingCash: new Set<string>() };

describe("buildBrandDeliveryCoverageForLocations", () => {
  it("delivers a brand whose pickup location a hub covers when a partner reaches the customer", () => {
    expect(
      buildBrandDeliveryCoverageForLocations(
        [valleyBrandId],
        valleyPickupPoints,
        hubIdByLocationId,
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
      buildBrandDeliveryCoverageForLocations(
        [pokharaBrandId],
        pokharaPickupPoints,
        hubIdByLocationId,
        cashCollectingPartner,
      ),
    ).toEqual([{ brandId: pokharaBrandId, isDeliverable: false }]);
  });

  it("can't deliver a brand with no pickup location", () => {
    expect(
      buildBrandDeliveryCoverageForLocations(
        [noLocationBrandId],
        new Map(),
        hubIdByLocationId,
        cashCollectingPartner,
      ),
    ).toEqual([{ brandId: noLocationBrandId, isDeliverable: false }]);
  });

  it("can't deliver when no delivery partner reaches the customer from the hub", () => {
    const [coverage] = buildBrandDeliveryCoverageForLocations(
      [valleyBrandId],
      valleyPickupPoints,
      hubIdByLocationId,
      noPartner,
    );

    expect(coverage?.isDeliverable).toBe(false);
  });

  it("delivers without cash on delivery when the only partner doesn't collect cash", () => {
    const [coverage] = buildBrandDeliveryCoverageForLocations(
      [valleyBrandId],
      valleyPickupPoints,
      hubIdByLocationId,
      prepaidOnlyPartner,
    );

    expect(coverage).toMatchObject({ isDeliverable: true, canCollectCash: false });
  });

  it("decides each brand of a mixed order separately, in the order given", () => {
    const coverage = buildBrandDeliveryCoverageForLocations(
      [pokharaBrandId, valleyBrandId],
      new Map([...valleyPickupPoints, ...pokharaPickupPoints]),
      hubIdByLocationId,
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
