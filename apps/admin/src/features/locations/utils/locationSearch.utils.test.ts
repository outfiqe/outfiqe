import { describe, expect, it } from "vitest";

import type { LocationView } from "../api/locationsSchemas";
import { describeWhereLocationSits, findProvinceIdOfTrail } from "./locationSearch.utils";

const godawari: LocationView = {
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  name: "Godawari Municipality",
  shortName: "Godawari",
  nameNe: null,
  label: "Godawari, Lalitpur",
  path: [
    { id: "province-bagmati", level: "PROVINCE", shortName: "Bagmati" },
    { id: "district-lalitpur", level: "DISTRICT", shortName: "Lalitpur" },
  ],
};

describe("describeWhereLocationSits", () => {
  it("lists the district before the province", () => {
    expect(describeWhereLocationSits(godawari)).toBe("Lalitpur, Bagmati");
  });

  it("leaves the place's own path in order", () => {
    describeWhereLocationSits(godawari);

    expect(godawari.path[0]?.shortName).toBe("Bagmati");
  });
});

describe("findProvinceIdOfTrail", () => {
  it("is null at the top level", () => {
    expect(findProvinceIdOfTrail([])).toBeNull();
  });

  it("is the first place of the trail", () => {
    expect(findProvinceIdOfTrail([{ id: "province-bagmati" }, { id: "district-lalitpur" }])).toBe(
      "province-bagmati",
    );
  });
});
