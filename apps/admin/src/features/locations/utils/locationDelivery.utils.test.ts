import { describe, expect, it } from "vitest";

import type { LocationChild } from "../api/locationsSchemas";
import {
  describeDeliveryState,
  findDeliveryBlockingAncestor,
  hasDeliverySwitch,
} from "./locationDelivery.utils";

const place = (overrides: Partial<LocationChild> = {}): LocationChild => ({
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  name: "Godawari Municipality",
  shortName: "Godawari",
  nameNe: null,
  hasChildren: true,
  isActive: true,
  isDeliveryEnabled: true,
  isDeliverable: true,
  ...overrides,
});

const switchedOffProvince = place({
  id: "province-bagmati",
  level: "PROVINCE",
  shortName: "Bagmati",
  isDeliveryEnabled: false,
  isDeliverable: false,
});

describe("hasDeliverySwitch", () => {
  it("covers provinces, districts and municipalities but not areas", () => {
    expect(hasDeliverySwitch("PROVINCE")).toBe(true);
    expect(hasDeliverySwitch("DISTRICT")).toBe(true);
    expect(hasDeliverySwitch("MUNICIPALITY")).toBe(true);
    expect(hasDeliverySwitch("AREA")).toBe(false);
  });
});

describe("findDeliveryBlockingAncestor", () => {
  it("returns the first ancestor whose own switch is off", () => {
    const trail = [place({ level: "PROVINCE" }), switchedOffProvince];
    expect(findDeliveryBlockingAncestor(trail)).toBe(switchedOffProvince);
  });

  it("returns null when every ancestor is on or there are none", () => {
    expect(findDeliveryBlockingAncestor([place({ level: "PROVINCE" })])).toBeNull();
    expect(findDeliveryBlockingAncestor([])).toBeNull();
  });
});

describe("describeDeliveryState", () => {
  it("says delivery is on for an effective place", () => {
    expect(describeDeliveryState(place(), null)).toBe("Delivery on");
  });

  it("says delivery is off when the place's own switch is off", () => {
    const switchedOff = place({ isDeliveryEnabled: false, isDeliverable: false });
    expect(describeDeliveryState(switchedOff, switchedOffProvince)).toBe("Delivery off");
  });

  it("names the ancestor that turns an enabled place off", () => {
    const blocked = place({ isDeliverable: false });
    expect(describeDeliveryState(blocked, switchedOffProvince)).toBe("Off because Bagmati is off");
  });

  it("falls back to a generic name when the blocking ancestor is unknown", () => {
    const blocked = place({ isDeliverable: false });
    expect(describeDeliveryState(blocked, null)).toBe("Off because a place above is off");
  });
});
