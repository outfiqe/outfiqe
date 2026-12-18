import { describe, expect, it } from "vitest";

import type { HubPickupRule, PartnerCoverageRule } from "./logistics.location-coverage.types.js";
import {
  comparePartnerRulesByPreference,
  filterPartnerRulesForPayment,
  listEligiblePartnerRules,
  pickOldestCoveringHubId,
  toPartnerChoice,
} from "./logistics.location-coverage.utils.js";

const MUNICIPALITY = "municipality";
const DISTRICT = "district";
const PROVINCE = "province";
const AREA = "area";
const CHAIN_FROM_AREA = [AREA, MUNICIPALITY, DISTRICT, PROVINCE];
const CHAIN_FROM_MUNICIPALITY = [MUNICIPALITY, DISTRICT, PROVINCE];

const OLDER_CREATED_AT = new Date("2026-01-01T00:00:00Z");
const NEWER_CREATED_AT = new Date("2026-02-01T00:00:00Z");

const hubRule = (overrides: Partial<HubPickupRule>): HubPickupRule => ({
  hubId: "hub-a",
  hubCreatedAt: OLDER_CREATED_AT,
  locationId: DISTRICT,
  isExcluded: false,
  ...overrides,
});

type PartnerRuleOverrides = Partial<Omit<PartnerCoverageRule, "partner">> & {
  partner?: Partial<PartnerCoverageRule["partner"]>;
};

const partnerRule = ({
  partner,
  ...ruleOverrides
}: PartnerRuleOverrides = {}): PartnerCoverageRule => {
  const partnerId = partner?.id ?? "partner-a";
  const hubId = ruleOverrides.hubId ?? "hub-a";
  return {
    hubId,
    locationId: DISTRICT,
    isExcluded: false,
    priority: 0,
    createdAt: OLDER_CREATED_AT,
    ...ruleOverrides,
    partner: {
      id: partnerId,
      name: "Courier",
      adapterKey: "MANUAL",
      isActive: true,
      supportsCod: true,
      activeAccounts: [{ id: `account-${partnerId}`, hubId }],
      ...partner,
    },
  };
};

describe("pickOldestCoveringHubId", () => {
  it("lets a district rule cover its municipalities", () => {
    expect(pickOldestCoveringHubId(CHAIN_FROM_MUNICIPALITY, [hubRule({})])).toBe("hub-a");
  });

  it("lets a municipality exclusion beat the district include", () => {
    const rules = [hubRule({}), hubRule({ locationId: MUNICIPALITY, isExcluded: true })];

    expect(pickOldestCoveringHubId(CHAIN_FROM_MUNICIPALITY, rules)).toBeNull();
  });

  it("lets an area include win back a place inside an excluded municipality", () => {
    const rules = [
      hubRule({}),
      hubRule({ locationId: MUNICIPALITY, isExcluded: true }),
      hubRule({ locationId: AREA }),
    ];

    expect(pickOldestCoveringHubId(CHAIN_FROM_AREA, rules)).toBe("hub-a");
    expect(pickOldestCoveringHubId(CHAIN_FROM_MUNICIPALITY, rules)).toBeNull();
  });

  it("does not cover a place with no rule on its chain", () => {
    const rules = [hubRule({ locationId: "elsewhere" })];

    expect(pickOldestCoveringHubId(CHAIN_FROM_MUNICIPALITY, rules)).toBeNull();
  });

  it("picks the oldest hub when several cover the place", () => {
    const rules = [
      hubRule({ hubId: "hub-new", hubCreatedAt: NEWER_CREATED_AT }),
      hubRule({ hubId: "hub-old" }),
    ];

    expect(pickOldestCoveringHubId(CHAIN_FROM_MUNICIPALITY, rules)).toBe("hub-old");
  });

  it("falls back to the next hub when the oldest one excludes the place", () => {
    const rules = [
      hubRule({ hubId: "hub-old" }),
      hubRule({ hubId: "hub-old", locationId: MUNICIPALITY, isExcluded: true }),
      hubRule({ hubId: "hub-new", hubCreatedAt: NEWER_CREATED_AT }),
    ];

    expect(pickOldestCoveringHubId(CHAIN_FROM_MUNICIPALITY, rules)).toBe("hub-new");
  });
});

describe("listEligiblePartnerRules", () => {
  it("judges each partner and hub pair on its own nearest rule", () => {
    const rules = [
      partnerRule(),
      partnerRule({ locationId: MUNICIPALITY, isExcluded: true }),
      partnerRule({ partner: { id: "partner-b" } }),
    ];

    const eligible = listEligiblePartnerRules(CHAIN_FROM_MUNICIPALITY, rules);

    expect(eligible.map(({ partner }) => partner.id)).toEqual(["partner-b"]);
  });

  it("ignores inactive partners and partners without an active account at the hub", () => {
    const rules = [
      partnerRule({ partner: { id: "inactive", isActive: false } }),
      partnerRule({ partner: { id: "no-account", activeAccounts: [] } }),
      partnerRule({
        partner: { id: "other-hub-account", activeAccounts: [{ id: "x", hubId: "hub-z" }] },
      }),
      partnerRule({ partner: { id: "fine" } }),
    ];

    const eligible = listEligiblePartnerRules(CHAIN_FROM_MUNICIPALITY, rules);

    expect(eligible.map(({ partner }) => partner.id)).toEqual(["fine"]);
  });
});

describe("partner payment filter and ordering", () => {
  it("keeps only cash-collecting partners when cash is needed", () => {
    const rules = [
      partnerRule({ partner: { id: "cash", supportsCod: true } }),
      partnerRule({ partner: { id: "prepaid-only", supportsCod: false } }),
    ];

    const cashPartnerIds = filterPartnerRulesForPayment(rules, true).map(
      ({ partner }) => partner.id,
    );

    expect(cashPartnerIds).toEqual(["cash"]);
    expect(filterPartnerRulesForPayment(rules, false)).toHaveLength(rules.length);
  });

  it("orders by priority, then rule age, then partner id", () => {
    const rules = [
      partnerRule({ partner: { id: "c" }, priority: 2 }),
      partnerRule({ partner: { id: "b" }, priority: 1, createdAt: NEWER_CREATED_AT }),
      partnerRule({ partner: { id: "a" }, priority: 1 }),
    ];

    const orderedIds = [...rules]
      .sort(comparePartnerRulesByPreference)
      .map(({ partner }) => partner.id);

    expect(orderedIds).toEqual(["a", "b", "c"]);
  });

  it("maps a rule to the partner choice shape with only that hub's accounts", () => {
    const rule = partnerRule({
      partner: {
        activeAccounts: [
          { id: "account-here", hubId: "hub-a" },
          { id: "account-there", hubId: "hub-z" },
        ],
      },
    });

    expect(toPartnerChoice(rule).partner.accounts).toEqual([{ id: "account-here" }]);
  });
});
