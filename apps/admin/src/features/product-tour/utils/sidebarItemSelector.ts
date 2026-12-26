export const ADMIN_MENU_TOUR_ANCHOR = "admin-menu";

export const sidebarItemSelector = (sidebarItemId: string): string =>
  `[data-sidebar-item-id="${sidebarItemId}"], [data-tour-anchor="${ADMIN_MENU_TOUR_ANCHOR}"]`;
