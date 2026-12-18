import { describe, expect, it } from "vitest";

import {
  addLocationSelection,
  buildLocationLabel,
  isLocationSelected,
  removeLocationSelection,
} from "./locationTree.utils";

const GODAWARI = { id: "municipality-godawari", label: "Godawari, Lalitpur" };
const PATAN = { id: "municipality-patan", label: "Patan, Lalitpur" };

describe("locationTree selection helpers", () => {
  it("adds a place once and ignores a repeat", () => {
    const onePlace = addLocationSelection([], GODAWARI);

    expect(onePlace).toEqual([GODAWARI]);
    expect(addLocationSelection(onePlace, GODAWARI)).toBe(onePlace);
  });

  it("removes only the named place", () => {
    expect(removeLocationSelection([GODAWARI, PATAN], GODAWARI.id)).toEqual([PATAN]);
  });

  it("tells whether a place is selected", () => {
    expect(isLocationSelected([GODAWARI], GODAWARI.id)).toBe(true);
    expect(isLocationSelected([GODAWARI], PATAN.id)).toBe(false);
  });
});

describe("buildLocationLabel", () => {
  const bagmati = { level: "PROVINCE", shortName: "Bagmati" } as const;
  const lalitpur = { level: "DISTRICT", shortName: "Lalitpur" } as const;

  it("names a municipality after its district", () => {
    expect(
      buildLocationLabel({ level: "MUNICIPALITY", shortName: "Godawari" }, [bagmati, lalitpur]),
    ).toBe("Godawari, Lalitpur");
  });

  it("keeps a municipality named like its district as one name", () => {
    expect(
      buildLocationLabel({ level: "MUNICIPALITY", shortName: "Lalitpur" }, [bagmati, lalitpur]),
    ).toBe("Lalitpur");
  });

  it("uses the plain name for provinces and districts", () => {
    expect(buildLocationLabel(bagmati, [])).toBe("Bagmati");
    expect(buildLocationLabel(lalitpur, [bagmati])).toBe("Lalitpur");
  });
});
