import { describe, expect, it } from "vitest";

import { PAGE_SKELETON_KIND, resolvePageSkeletonKind } from "./resolvePageSkeletonKind";

describe("resolvePageSkeletonKind", () => {
  it.each([
    ["/platform", PAGE_SKELETON_KIND.DASHBOARD],
    ["/crm", PAGE_SKELETON_KIND.DASHBOARD],
    ["/platform/metrics/3f2a", PAGE_SKELETON_KIND.DASHBOARD],
    ["/crm/pipeline", PAGE_SKELETON_KIND.KANBAN],
    ["/orders/9c1d", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/gamification/badges/new", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/gamification/badges/7b/edit", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/profile", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/orders", PAGE_SKELETON_KIND.LIST],
    ["/compliance", PAGE_SKELETON_KIND.LIST],
    ["/compliance/brands/4a", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/orders/refunds", PAGE_SKELETON_KIND.LIST],
    ["/orders/unavailable-items", PAGE_SKELETON_KIND.LIST],
    ["/gamification/badges", PAGE_SKELETON_KIND.LIST],
    ["/crm/customers", PAGE_SKELETON_KIND.LIST],
    ["/brand", PAGE_SKELETON_KIND.DASHBOARD],
    ["/brand/products", PAGE_SKELETON_KIND.LIST],
    ["/brand/products/9c1d", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/brand/orders", PAGE_SKELETON_KIND.LIST],
    ["/brand/orders/9c1d", PAGE_SKELETON_KIND.DETAIL_FORM],
    ["/brand/returns", PAGE_SKELETON_KIND.LIST],
    ["/brand/pickup-locations", PAGE_SKELETON_KIND.LIST],
    ["/brand/discounts", PAGE_SKELETON_KIND.LIST],
    ["/brand/size-standards", PAGE_SKELETON_KIND.LIST],
    ["/brand/tag-reviews", PAGE_SKELETON_KIND.LIST],
    ["/brand/outfit-offers", PAGE_SKELETON_KIND.LIST],
    ["/brand/earnings", PAGE_SKELETON_KIND.LIST],
    ["/brand/activity", PAGE_SKELETON_KIND.LIST],
    ["/brand/staff", PAGE_SKELETON_KIND.LIST],
    ["/team", PAGE_SKELETON_KIND.GENERIC],
    ["/somewhere-new", PAGE_SKELETON_KIND.GENERIC],
  ])("maps %s to the %s skeleton", (pathname, expectedKind) => {
    expect(resolvePageSkeletonKind(pathname)).toBe(expectedKind);
  });

  it("ignores the admin base path and a trailing slash", () => {
    expect(resolvePageSkeletonKind("/admin/orders/")).toBe(PAGE_SKELETON_KIND.LIST);
    expect(resolvePageSkeletonKind("/admin/platform")).toBe(PAGE_SKELETON_KIND.DASHBOARD);
  });

  it("keeps a customer detail page apart from the customers list", () => {
    expect(resolvePageSkeletonKind("/crm/customers/42")).toBe(PAGE_SKELETON_KIND.DETAIL_FORM);
    expect(resolvePageSkeletonKind("/crm/customers")).toBe(PAGE_SKELETON_KIND.LIST);
  });
});
