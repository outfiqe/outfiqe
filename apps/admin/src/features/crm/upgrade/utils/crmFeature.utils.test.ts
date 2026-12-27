import { describe, expect, it } from "vitest";

import {
  findCrmFeatureForPath,
  readCrmFeature,
  resolveSidebarPathname,
  toCrmUpgradeHref,
} from "./crmFeature.utils";

describe("CRM feature lookup", () => {
  it("accepts only known feature names", () => {
    expect(readCrmFeature("pipeline")).toBe("pipeline");
    expect(readCrmFeature("billing")).toBeUndefined();
    expect(readCrmFeature(["pipeline"])).toBeUndefined();
    expect(readCrmFeature(undefined)).toBeUndefined();
  });

  it("matches a feature page and its deeper pages only", () => {
    expect(findCrmFeatureForPath("/crm/support/ticket-1")).toBe("support");
    expect(findCrmFeatureForPath("/crm")).toBeUndefined();
    expect(findCrmFeatureForPath("/crm/tasksheet")).toBeUndefined();
    expect(toCrmUpgradeHref("/crm")).toBe("/crm/upgrade");
  });

  it("treats the upgrade page as the explained feature's page for the sidebar", () => {
    expect(resolveSidebarPathname("/crm/upgrade", "reports")).toBe("/crm/reports");
    expect(resolveSidebarPathname("/crm/upgrade", "unknown")).toBe("/crm/upgrade");
    expect(resolveSidebarPathname("/crm/billing", "reports")).toBe("/crm/billing");
  });
});
