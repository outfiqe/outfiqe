import { Sidebar, type SidebarNavigationAdapter, SidebarSkeleton } from "@outfiqe/components";

import { AdminModuleSearch } from "./AdminModuleSearch";
import { AdminSidebarAccount } from "./AdminSidebarAccount";
import {
  ADMIN_NAV_ARIA_LABEL,
  ADMIN_NAV_SKELETON_ROW_COUNT,
  useAdminNavigation,
} from "./useAdminNavigation";

export const AdminNavMenuContent = ({ navigation }: { navigation: SidebarNavigationAdapter }) => {
  const { isReady, user, navSections, accountLabel } = useAdminNavigation();

  if (!isReady) {
    return (
      <SidebarSkeleton
        ariaLabel={ADMIN_NAV_ARIA_LABEL}
        rowCount={ADMIN_NAV_SKELETON_ROW_COUNT}
        fillContainer
      />
    );
  }

  return (
    <Sidebar
      sections={navSections}
      navigation={navigation}
      ariaLabel={ADMIN_NAV_ARIA_LABEL}
      header={
        user && <AdminSidebarAccount user={user} accountLabel={accountLabel} collapsed={false} />
      }
      toolbar={user && <AdminModuleSearch sections={navSections} />}
      fillContainer
    />
  );
};
