import { describe, expect, it } from "vitest";

import type { PartnerCoverageRuleView } from "../api/coverageSchemas";
import { groupGapsByKind } from "./coverageGroups.utils";
import {
  applyLocationSelection,
  changeRule,
  type CoverageRuleDraft,
  toHubRuleBodies,
  toPartnerRuleBodies,
  toPartnerRuleDrafts,
  toSelectedLocations,
} from "./coverageRules.utils";

const godawari: CoverageRuleDraft = {
  locationId: "godawari",
  label: "Godawari, Lalitpur",
  isExcluded: false,
  priority: 2,
};
const jawalakhel: CoverageRuleDraft = {
  locationId: "jawalakhel",
  label: "Jawalakhel, Lalitpur",
  isExcluded: true,
  priority: 0,
};

describe("applyLocationSelection", () => {
  it("keeps the include/exclude and priority of places that stay selected", () => {
    const next = applyLocationSelection(
      [godawari, jawalakhel],
      [{ id: "jawalakhel", label: "Jawalakhel, Lalitpur" }],
    );

    expect(next).toEqual([jawalakhel]);
  });

  it("adds a newly selected place as included with the first priority", () => {
    const next = applyLocationSelection(
      [godawari],
      [
        { id: "godawari", label: "Godawari, Lalitpur" },
        { id: "kirtipur", label: "Kirtipur" },
      ],
    );

    expect(next[1]).toEqual({
      locationId: "kirtipur",
      label: "Kirtipur",
      isExcluded: false,
      priority: 0,
    });
  });
});

describe("changeRule", () => {
  it("changes only the matching place", () => {
    expect(changeRule([godawari, jawalakhel], "godawari", { isExcluded: true })).toEqual([
      { ...godawari, isExcluded: true },
      jawalakhel,
    ]);
  });
});

describe("rule conversions", () => {
  it("lists the chosen places as picker selections", () => {
    expect(toSelectedLocations([godawari])).toEqual([
      { id: "godawari", label: "Godawari, Lalitpur" },
    ]);
  });

  it("sends hub rules without a priority and partner rules with one", () => {
    expect(toHubRuleBodies([godawari])).toEqual([{ locationId: "godawari", isExcluded: false }]);
    expect(toPartnerRuleBodies([godawari])).toEqual([
      { locationId: "godawari", isExcluded: false, priority: 2 },
    ]);
  });

  it("starts a partner editor from only the chosen hub's rules", () => {
    const rules: PartnerCoverageRuleView[] = [
      {
        hubId: "hub-1",
        locationId: "godawari",
        label: "Godawari, Lalitpur",
        level: "MUNICIPALITY",
        isExcluded: false,
        priority: 2,
      },
      {
        hubId: "hub-2",
        locationId: "kirtipur",
        label: "Kirtipur",
        level: "MUNICIPALITY",
        isExcluded: false,
        priority: 0,
      },
    ];

    expect(toPartnerRuleDrafts(rules, "hub-1")).toEqual([godawari]);
  });
});

describe("groupGapsByKind", () => {
  it("drops kinds without gaps and keeps a stable kind order", () => {
    const gap = {
      locationId: null,
      hubId: null,
      brandId: null,
      label: "x",
      detail: "y",
    };

    const groups = groupGapsByKind([
      { ...gap, kind: "BRAND_PICKUP_UNCOVERED" },
      { ...gap, kind: "PRICED_BUT_UNSERVED" },
    ]);

    expect(groups.map(({ kind }) => kind)).toEqual([
      "PRICED_BUT_UNSERVED",
      "BRAND_PICKUP_UNCOVERED",
    ]);
  });
});
