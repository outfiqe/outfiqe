export const ADMIN_MENU_TOUR_ANCHOR = "admin-menu";

const sidebarItemAttribute = (sidebarItemId: string): string =>
  `[data-sidebar-item-id="${sidebarItemId}"]`;

export const sidebarItemSelector = (sidebarItemId: string, groupItemId?: string): string => {
  const closedGroupSelectors = groupItemId
    ? [`${sidebarItemAttribute(groupItemId)}:not(:has(> ul:not([hidden])))`]
    : [];

  return [
    sidebarItemAttribute(sidebarItemId),
    ...closedGroupSelectors,
    `[data-tour-anchor="${ADMIN_MENU_TOUR_ANCHOR}"]`,
  ].join(", ");
};
