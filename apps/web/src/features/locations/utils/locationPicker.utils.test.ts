import { describe, expect, it } from "vitest";

import type { LocationCity, LocationView } from "../schemas/locationSchemas";
import { findProvinceId, resolveProvinceId, toCityRows } from "./locationPicker.utils";

const buildCity = (id: string, shortName: string, districtName: string | null): LocationCity => ({
  id,
  name: shortName,
  shortName,
  label: districtName === null ? shortName : `${shortName}, ${districtName}`,
  districtName,
  isDeliverable: true,
});

describe("findProvinceId", () => {
  it("reads the province from the location's path", () => {
    const location: LocationView = {
      id: "city",
      level: "MUNICIPALITY",
      name: "Pokhara",
      shortName: "Pokhara",
      nameNe: null,
      label: "Pokhara, Kaski",
      path: [
        { id: "province-gandaki", level: "PROVINCE", shortName: "Gandaki" },
        { id: "district-kaski", level: "DISTRICT", shortName: "Kaski" },
      ],
    };

    expect(findProvinceId(location)).toBe("province-gandaki");
  });

  it("is null while the location is still loading", () => {
    expect(findProvinceId(undefined)).toBeNull();
  });
});

describe("resolveProvinceId", () => {
  it("prefers the shopper's choice while the value they chose it for is still current", () => {
    const choice = { anchorLocationId: "city-a", provinceId: "province-b" };

    expect(resolveProvinceId(choice, "city-a", "province-a")).toBe("province-b");
  });

  it("keeps the choice after the value was cleared", () => {
    const choice = { anchorLocationId: "city-a", provinceId: "province-b" };

    expect(resolveProvinceId(choice, null, null)).toBe("province-b");
  });

  it("falls back to the value's own province once the value changed from outside", () => {
    const choice = { anchorLocationId: "city-a", provinceId: "province-b" };

    expect(resolveProvinceId(choice, "city-z", "province-z")).toBe("province-z");
  });

  it("uses the value's province when nothing was chosen", () => {
    expect(resolveProvinceId(null, "city-a", "province-a")).toBe("province-a");
  });
});

describe("toCityRows", () => {
  const cities = [
    buildCity("1", "Godawari", "Lalitpur"),
    buildCity("2", "Godawari", "Kailali"),
    buildCity("3", "Kathmandu", "Kathmandu"),
  ];

  it("flags only the cities whose short name is shared", () => {
    const rows = toCityRows(cities, "");

    expect(rows.map(({ shouldShowDistrict }) => shouldShowDistrict)).toEqual([true, true, false]);
  });

  it("filters by the label, ignoring case and surrounding spaces", () => {
    const rows = toCityRows(cities, "  KAIL ");

    expect(rows.map(({ id }) => id)).toEqual(["2"]);
  });

  it("keeps the shared-name flag when the filter leaves one of them", () => {
    const rows = toCityRows(cities, "lalitpur");

    expect(rows).toHaveLength(1);
    expect(rows[0]?.shouldShowDistrict).toBe(true);
  });

  it("returns every city for an empty query", () => {
    expect(toCityRows(cities, "")).toHaveLength(cities.length);
  });
});
