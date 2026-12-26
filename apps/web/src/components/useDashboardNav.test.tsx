import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";
import { UserRole } from "@/features/auth/types";
import { useCommissionEligibility } from "@/features/creator-dashboard/earnings/hooks/useCommissionEligibility";
import { useFeatureFlag } from "@/shared/hooks/useFeatureFlag";
import { useTenantHost } from "@/shared/hooks/useTenantHost";

import { useDashboardNav } from "./useDashboardNav";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));
vi.mock("@/shared/hooks/useTenantHost", () => ({ useTenantHost: vi.fn() }));
vi.mock("@/shared/hooks/useFeatureFlag", () => ({ useFeatureFlag: vi.fn() }));
vi.mock("@/features/creator-dashboard/earnings/hooks/useCommissionEligibility", () => ({
  useCommissionEligibility: vi.fn(),
}));

const mockAuth = (role: UserRole, isCreator = false, brandId?: string) => {
  vi.mocked(useAuth).mockReturnValue({
    state: { user: { role, brandId } },
    hasCrmAccess: false,
    isCreator,
  } as ReturnType<typeof useAuth>);
};

const navIdsFor = (role: UserRole) => {
  mockAuth(role);
  const { result } = renderHook(() => useDashboardNav());
  return result.current.navItems.map((item) => item.id);
};

beforeEach(() => {
  vi.mocked(useTenantHost).mockReturnValue(false);
  vi.mocked(useFeatureFlag).mockReturnValue(false);
  vi.mocked(useCommissionEligibility).mockReturnValue({ canEarn: false });
});

describe("useDashboardNav", () => {
  it("does not offer the Addresses section to a brand-owner account", () => {
    mockAuth(UserRole.BRAND_OWNER);

    const { result } = renderHook(() => useDashboardNav());

    expect(result.current.accountLabel).toBe("Brand account");
    expect(result.current.navItems.map((item) => item.id)).not.toContain("addresses");
  });

  it("keeps the Addresses section for a shopper account", () => {
    expect(navIdsFor(UserRole.CUSTOMER)).toContain("addresses");
  });

  it("has no Language settings item for any kind of account", () => {
    expect(navIdsFor(UserRole.CUSTOMER)).not.toContain("language");
    expect(navIdsFor(UserRole.BRAND_OWNER)).not.toContain("language");
  });

  it("offers My measurements to shoppers and creators but not to brand accounts", () => {
    expect(navIdsFor(UserRole.CUSTOMER)).toContain("measurements");
    expect(navIdsFor(UserRole.BRAND_OWNER)).not.toContain("measurements");
  });

  it("hides My Builds while Outfit Build is switched off for the person", () => {
    expect(navIdsFor(UserRole.CUSTOMER)).not.toContain("builds");
  });

  it("shows My Builds right after Overview once Outfit Build is on for the person", () => {
    vi.mocked(useFeatureFlag).mockReturnValue(true);

    const [firstNavId, secondNavId] = navIdsFor(UserRole.CUSTOMER);

    expect(useFeatureFlag).toHaveBeenCalledWith("outfit_builder");
    expect([firstNavId, secondNavId]).toEqual(["overview", "builds"]);
  });

  it("adds Offers after My Builds for brands and approved creators, not for plain shoppers", () => {
    vi.mocked(useFeatureFlag).mockReturnValue(true);

    expect(navIdsFor(UserRole.BRAND_OWNER).slice(0, 3)).toEqual(["overview", "builds", "offers"]);
    expect(navIdsFor(UserRole.CUSTOMER)).not.toContain("offers");

    mockAuth(UserRole.CUSTOMER, true);
    const { result } = renderHook(() => useDashboardNav());
    expect(result.current.navItems.map((item) => item.id)).toContain("offers");
  });

  it("shows Pickup locations to every brand, since Outfiqe collects every order", () => {
    expect(navIdsFor(UserRole.BRAND_OWNER)).toContain("pickup-locations");
    expect(navIdsFor(UserRole.CUSTOMER)).not.toContain("pickup-locations");
  });

  it("gives brands the Returns and Discounts pages next to Orders", () => {
    const brandNavIds = navIdsFor(UserRole.BRAND_OWNER);

    expect(
      brandNavIds.slice(brandNavIds.indexOf("orders"), brandNavIds.indexOf("orders") + 3),
    ).toEqual(["orders", "returns", "discounts"]);
    expect(navIdsFor(UserRole.CUSTOMER)).not.toContain("returns");
    expect(navIdsFor(UserRole.CUSTOMER)).not.toContain("discounts");
  });

  it("gives staff their own menu, with no shopper pages", () => {
    mockAuth(UserRole.ADMIN);

    const { result } = renderHook(() => useDashboardNav());

    expect(result.current.accountLabel).toBe("Staff account");
    expect(result.current.navItems.map((item) => item.id)).toEqual([
      "admin-panel",
      "chat-settings",
      "security",
    ]);
  });

  it("shows My Builds right after the Admin panel link for staff once Outfit Build is on", () => {
    vi.mocked(useFeatureFlag).mockReturnValue(true);

    const [firstNavId, secondNavId] = navIdsFor(UserRole.ADMIN);

    expect(firstNavId).toBe("admin-panel");
    expect(secondNavId).toBe("builds");
  });

  it("keeps the muse menu for staff who are also creators", () => {
    mockAuth(UserRole.ADMIN, true);

    const { result } = renderHook(() => useDashboardNav());

    expect(result.current.accountLabel).toBe("Muse account");
  });

  it("does not give the staff menu to staff who belong to a brand", () => {
    mockAuth(UserRole.ADMIN, false, "brand-1");

    const { result } = renderHook(() => useDashboardNav());

    expect(result.current.accountLabel).not.toBe("Staff account");
  });

  it("gives riders their own menu: visits, earnings, security, privacy and support", () => {
    vi.mocked(useFeatureFlag).mockReturnValue(true);
    mockAuth(UserRole.RIDER);

    const { result } = renderHook(() => useDashboardNav());

    expect(result.current.navItems.map((item) => item.href)).toEqual([
      "/rider",
      "/rider/earnings",
      "/settings/security",
      "/settings/privacy",
      "/support",
    ]);
    expect(result.current.accountLabel).toBe("Rider account");
    expect(result.current.navSectionId).toBe("rider");
  });

  it("keeps Earnings and Withdraw away from shoppers who haven't earned anything", () => {
    const navIds = navIdsFor(UserRole.CUSTOMER);

    expect(navIds).not.toContain("earnings");
    expect(navIds).not.toContain("withdraw");
  });

  it("offers Earnings and Withdraw, but not Share, to a shopper who earned from a build", () => {
    vi.mocked(useCommissionEligibility).mockReturnValue({ canEarn: true });

    const navIds = navIdsFor(UserRole.CUSTOMER);

    expect(navIds).toContain("earnings");
    expect(navIds).toContain("withdraw");
    expect(navIds).not.toContain("share");
  });
});
