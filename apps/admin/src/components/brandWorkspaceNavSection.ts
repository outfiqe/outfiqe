import type { SidebarIcon, SidebarNavItem, SidebarNavSection } from "@outfiqe/components";
import { LayoutGrid, Sparkles, TrendingUp, Truck, UserRound, Users, Wallet } from "lucide-react";

import type { Organization } from "@/features/crm/api/crmSchemas";
import { findCrmFeatureForPath } from "@/features/crm/upgrade/utils/crmFeature.utils";

import {
  isBrandCrmLocked,
  isCrmSubItemVisible,
  isFeatureOnForItem,
  shouldShowCrmSectionToMember,
} from "./AdminSidebar.utils";
import { BRAND_SUB_ITEMS, CRM_SUB_ITEMS, toNavItem } from "./adminSidebarNavItems";

export const BRAND_WORKSPACE_SECTION_ID = "workspace";
const BRAND_WORKSPACE_SECTION_LABEL = "Workspace";
const CRM_OVERVIEW_ITEM_ID = "crm-overview";
const CRM_OVERVIEW_WORKSPACE_LABEL = "CRM overview";
const PAID_FEATURE_BADGE = "Pro";
const SINGLE_ITEM = 1;

export const BRAND_WORKSPACE_UNGROUPED_ITEM_IDS: readonly string[] = [
  "brand-overview",
  "brand-orders",
];

type BrandWorkspaceGroup = {
  key: string;
  label: string;
  icon: SidebarIcon;
  itemIds: readonly string[];
};

export const BRAND_WORKSPACE_GROUPS: readonly BrandWorkspaceGroup[] = [
  {
    key: "catalogue",
    label: "Catalogue",
    icon: LayoutGrid,
    itemIds: ["brand-products", "brand-size-standards", "brand-discounts"],
  },
  {
    key: "fulfilment",
    label: "Fulfilment",
    icon: Truck,
    itemIds: ["brand-returns", "brand-pickup-locations"],
  },
  {
    key: "creators",
    label: "Creators",
    icon: Sparkles,
    itemIds: ["brand-tag-reviews", "brand-outfit-offers", "crm-partners"],
  },
  { key: "finance", label: "Finance", icon: Wallet, itemIds: ["brand-earnings", "crm-billing"] },
  {
    key: "team",
    label: "Team",
    icon: Users,
    itemIds: ["brand-staff", "crm-roles", "brand-activity", "crm-audit"],
  },
  {
    key: "customers",
    label: "Customers",
    icon: UserRound,
    itemIds: ["crm-customers", "crm-contacts", "crm-support"],
  },
  {
    key: "sales",
    label: "Sales",
    icon: TrendingUp,
    itemIds: [CRM_OVERVIEW_ITEM_ID, "crm-pipeline", "crm-tasks", "crm-reports"],
  },
];

const toGroupNodeId = (groupKey: string): string => `brand-workspace-group-${groupKey}`;

export const findBrandWorkspaceGroupNodeId = (itemId: string): string | undefined => {
  const owningGroup = BRAND_WORKSPACE_GROUPS.find(({ itemIds }) => itemIds.includes(itemId));
  return owningGroup && toGroupNodeId(owningGroup.key);
};

type WorkspaceEntry = { navItem: SidebarNavItem; isLocked: boolean };

const listVisibleBrandEntries = (
  crmOrganization: Organization,
  enabledFeatureKeys: readonly string[],
): WorkspaceEntry[] =>
  BRAND_SUB_ITEMS.filter(
    (brandItem) =>
      isFeatureOnForItem(brandItem, enabledFeatureKeys) &&
      isCrmSubItemVisible(brandItem, crmOrganization),
  ).map((brandItem) => ({ navItem: toNavItem(brandItem), isLocked: false }));

const listVisibleCrmEntries = (crmOrganization: Organization): WorkspaceEntry[] => {
  const isLocked = isBrandCrmLocked(crmOrganization, false);
  const permittedCrmItems = CRM_SUB_ITEMS.filter((crmItem) =>
    isCrmSubItemVisible(crmItem, crmOrganization),
  );
  const canOpenCrmOverview =
    !isLocked && shouldShowCrmSectionToMember(crmOrganization, permittedCrmItems);

  return permittedCrmItems.flatMap((crmItem): WorkspaceEntry[] => {
    const navItem = toNavItem(crmItem);
    if (crmItem.id === CRM_OVERVIEW_ITEM_ID) {
      return canOpenCrmOverview
        ? [{ navItem: { ...navItem, label: CRM_OVERVIEW_WORKSPACE_LABEL }, isLocked: false }]
        : [];
    }
    const isPaidFeatureLocked = isLocked && findCrmFeatureForPath(crmItem.href) !== undefined;
    if (isPaidFeatureLocked && !crmOrganization.viewerIsSuperAdmin) return [];
    return [{ navItem, isLocked: isPaidFeatureLocked }];
  });
};

const toStandaloneNavItem = ({ navItem, isLocked }: WorkspaceEntry): SidebarNavItem =>
  isLocked ? { ...navItem, isLocked, badge: PAID_FEATURE_BADGE } : navItem;

const toGroupNodes = (
  { key, label, icon }: BrandWorkspaceGroup,
  entries: readonly WorkspaceEntry[],
): SidebarNavItem[] => {
  const [firstEntry] = entries;
  if (!firstEntry) return [];
  if (entries.length === SINGLE_ITEM) return [toStandaloneNavItem(firstEntry)];

  const isWholeGroupLocked = entries.every(({ isLocked }) => isLocked);
  return [
    {
      id: toGroupNodeId(key),
      label,
      icon,
      href: firstEntry.navItem.href,
      ...(isWholeGroupLocked && { isLocked: true, badge: PAID_FEATURE_BADGE }),
      items: isWholeGroupLocked
        ? entries.map(({ navItem, isLocked }) => ({ ...navItem, isLocked }))
        : entries.map(toStandaloneNavItem),
    },
  ];
};

export const buildBrandWorkspaceSection = (
  crmOrganization: Organization,
  enabledFeatureKeys: readonly string[],
): SidebarNavSection | null => {
  const entriesById = new Map(
    [
      ...listVisibleBrandEntries(crmOrganization, enabledFeatureKeys),
      ...listVisibleCrmEntries(crmOrganization),
    ].map((entry) => [entry.navItem.id, entry]),
  );
  const pickEntries = (itemIds: readonly string[]): WorkspaceEntry[] =>
    itemIds.flatMap((itemId) => entriesById.get(itemId) ?? []);

  const sectionItems = [
    ...pickEntries(BRAND_WORKSPACE_UNGROUPED_ITEM_IDS).map(toStandaloneNavItem),
    ...BRAND_WORKSPACE_GROUPS.flatMap((group) => toGroupNodes(group, pickEntries(group.itemIds))),
  ];

  return sectionItems.length > 0
    ? { id: BRAND_WORKSPACE_SECTION_ID, label: BRAND_WORKSPACE_SECTION_LABEL, items: sectionItems }
    : null;
};
