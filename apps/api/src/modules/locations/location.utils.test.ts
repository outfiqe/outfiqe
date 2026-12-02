import { describe, expect, it } from "vitest";

import { LocalLevelCategory, LocationLevel } from "#generated/prisma/enums.js";

import type { LocationPathEntry } from "./location.types.js";
import {
  normalizeLocationName,
  pickNearestAssignment,
  toLocationCityView,
  toLocationLabel,
  toLocationView,
  toShortName,
} from "./location.utils.js";

const province: LocationPathEntry = {
  id: "p",
  level: LocationLevel.PROVINCE,
  shortName: "Bagmati",
};
const district: LocationPathEntry = {
  id: "d",
  level: LocationLevel.DISTRICT,
  shortName: "Lalitpur",
};

describe("toShortName", () => {
  it.each([
    ["Kathmandu Metropolitan City", LocalLevelCategory.METROPOLITAN_CITY, "Kathmandu"],
    ["Pokhara Sub-Metropolitan City", LocalLevelCategory.SUB_METROPOLITAN_CITY, "Pokhara"],
    ["Godawari Municipality", LocalLevelCategory.MUNICIPALITY, "Godawari"],
    ["Bareng Rural Municipality", LocalLevelCategory.RURAL_MUNICIPALITY, "Bareng"],
  ])("strips the category suffix from %s", (name, category, expected) => {
    expect(toShortName(name, category)).toBe(expected);
  });

  it("keeps the name when there is no category", () => {
    expect(toShortName("Lalitpur", null)).toBe("Lalitpur");
  });

  it("keeps a name that does not end with its category suffix", () => {
    expect(toShortName("Godawari", LocalLevelCategory.MUNICIPALITY)).toBe("Godawari");
  });
});

describe("normalizeLocationName", () => {
  it("lower-cases and trims", () => {
    expect(normalizeLocationName("  Godawari ")).toBe("godawari");
  });
});

describe("toLocationLabel", () => {
  it("joins the short name and its district", () => {
    expect(toLocationLabel("Godawari", [province, district])).toBe("Godawari, Lalitpur");
  });

  it("labels an area with its district", () => {
    const municipality: LocationPathEntry = {
      id: "m",
      level: LocationLevel.MUNICIPALITY,
      shortName: "Lalitpur",
    };
    expect(toLocationLabel("Patan", [province, district, municipality])).toBe("Patan, Lalitpur");
  });

  it("doesn't repeat a district that shares the place's name", () => {
    expect(toLocationLabel(district.shortName, [province, district])).toBe(district.shortName);
  });

  it("uses the short name alone when no district is above it", () => {
    expect(toLocationLabel("Lalitpur", [province])).toBe("Lalitpur");
    expect(toLocationLabel("Bagmati", [])).toBe("Bagmati");
  });
});

describe("toLocationView", () => {
  it("builds the path from the ancestors in order and skips unknown ones", () => {
    const pathEntriesById = new Map([
      [province.id, province],
      [district.id, district],
    ]);

    const view = toLocationView(
      {
        id: "m",
        level: LocationLevel.MUNICIPALITY,
        name: "Godawari Municipality",
        shortName: "Godawari",
        nameNe: null,
        ancestorIds: ["p", "missing", "d"],
      },
      pathEntriesById,
    );

    expect(view.path).toEqual([province, district]);
    expect(view.label).toBe("Godawari, Lalitpur");
  });
});

describe("pickNearestAssignment", () => {
  const assignments = new Map([
    ["district", "district-rule"],
    ["self", "self-rule"],
  ]);

  it("returns null when nothing in the chain has an assignment", () => {
    expect(pickNearestAssignment(["self", "district"], new Map())).toBeNull();
  });

  it("prefers the location's own assignment", () => {
    expect(pickNearestAssignment(["self", "district", "province"], assignments)).toBe("self-rule");
  });

  it("falls back to the nearest ancestor", () => {
    expect(pickNearestAssignment(["other", "district", "province"], assignments)).toBe(
      "district-rule",
    );
  });
});

describe("toLocationCityView", () => {
  const bharatpur = {
    id: "city-1",
    name: "Bharatpur Metropolitan City",
    shortName: "Bharatpur",
    nameNe: null,
    districtId: "district-1",
    districtName: "Chitwan",
    isDeliverable: false,
  };

  it("labels the city with its district and keeps the delivery flag", () => {
    expect(toLocationCityView(bharatpur)).toEqual({
      id: "city-1",
      name: "Bharatpur Metropolitan City",
      shortName: "Bharatpur",
      label: "Bharatpur, Chitwan",
      districtName: "Chitwan",
      isDeliverable: false,
    });
  });

  it("falls back to the short name when the city has no district", () => {
    const view = toLocationCityView({ ...bharatpur, districtId: null, districtName: null });

    expect(view.label).toBe("Bharatpur");
  });
});
