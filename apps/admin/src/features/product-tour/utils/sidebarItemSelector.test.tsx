import { Sidebar, type SidebarNavSection } from "@outfiqe/components";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buildBrandWorkspaceSection } from "@/components/brandWorkspaceNavSection";

import { CRM_DASHBOARD_TOUR_STEPS } from "../constants/crmDashboardTour";

const activeOwnerSection = buildBrandWorkspaceSection(
  {
    id: "org-1",
    name: "Meridian",
    plan: "GROWTH",
    trialEndsAt: null,
    linkedBrandId: "brand-1",
    superAdminMembershipId: "member-1",
    viewerIsSuperAdmin: true,
    viewerPermissionKeys: [],
    pendingOwnershipTransfer: null,
    advancedFeaturesEnabled: true,
  },
  [],
);

const SECTIONS: SidebarNavSection[] = activeOwnerSection ? [activeOwnerSection] : [];

const ITEM_STEPS = CRM_DASHBOARD_TOUR_STEPS.filter(
  ({ id }) => !["welcome", "search", "finish"].includes(id),
);

const renderSidebar = (pathname: string, collapsed = false) =>
  render(
    <Sidebar
      sections={SECTIONS}
      navigation={{ pathname, navigate: vi.fn() }}
      ariaLabel="Admin"
      collapsed={collapsed}
    />,
  );

const shownAnchorIds = (anchorSelector: string | undefined) =>
  Array.from(document.querySelectorAll(anchorSelector ?? "none"))
    .filter((anchor) => !anchor.closest("[hidden]"))
    .map((anchor) => anchor.getAttribute("data-sidebar-item-id"));

const anchorOf = (stepId: string) =>
  CRM_DASHBOARD_TOUR_STEPS.find(({ id }) => id === stepId)?.anchorSelector;

describe("CRM tour anchors in the grouped sidebar", () => {
  it("points at the closed group that holds a page", () => {
    renderSidebar("/brand");

    expect(shownAnchorIds(anchorOf("customers"))).toEqual(["brand-workspace-group-customers"]);
    expect(shownAnchorIds(anchorOf("partners"))).toEqual(["brand-workspace-group-creators"]);
  });

  it("points at the page itself once its group is open", () => {
    renderSidebar("/crm/customers");

    expect(shownAnchorIds(anchorOf("customers"))).toEqual(["crm-customers"]);
  });

  it.each([false, true])(
    "gives every sidebar step something on screen (collapsed rail: %s)",
    (collapsed) => {
      renderSidebar("/brand", collapsed);

      for (const { anchorSelector } of ITEM_STEPS) {
        expect(shownAnchorIds(anchorSelector)).toHaveLength(1);
      }
    },
  );

  it("falls back to the menu button when the sidebar is not on screen", () => {
    const { container } = render(<button type="button" data-tour-anchor="admin-menu" />);

    for (const { anchorSelector } of ITEM_STEPS) {
      expect(container.querySelector(anchorSelector ?? "none")).not.toBeNull();
    }
  });
});
