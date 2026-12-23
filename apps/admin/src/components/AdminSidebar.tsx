import {
  Sidebar,
  SidebarSkeleton,
  sidebarWidthClass,
  useSidebarCollapse,
} from "@outfiqe/components";
import { cn } from "@outfiqe/design-system";

import { AdminModuleSearch } from "./AdminModuleSearch";
import { AdminSidebarAccount } from "./AdminSidebarAccount";
import {
  ADMIN_NAV_ARIA_LABEL,
  ADMIN_NAV_SKELETON_ROW_COUNT,
  useAdminNavigation,
} from "./useAdminNavigation";
import { useTanStackSidebarNavigation } from "./useTanStackSidebarNavigation";

const SIDEBAR_COLLAPSE_STORAGE_KEY = "outfiqe:admin-sidebar-collapsed";

export const AdminSidebar = () => {
  const navigation = useTanStackSidebarNavigation();
  const { collapsed, toggle } = useSidebarCollapse(SIDEBAR_COLLAPSE_STORAGE_KEY);
  const { isReady, user, navSections, accountLabel } = useAdminNavigation();

  if (!isReady) {
    return (
      <SidebarSkeleton
        ariaLabel={ADMIN_NAV_ARIA_LABEL}
        collapsed={collapsed}
        rowCount={ADMIN_NAV_SKELETON_ROW_COUNT}
        className={cn("shrink-0", sidebarWidthClass(collapsed))}
      />
    );
  }

  return (
    <Sidebar
      sections={navSections}
      navigation={navigation}
      ariaLabel={ADMIN_NAV_ARIA_LABEL}
      collapsed={collapsed}
      onToggleCollapse={toggle}
      header={
        user && (
          <AdminSidebarAccount user={user} accountLabel={accountLabel} collapsed={collapsed} />
        )
      }
      toolbar={user && <AdminModuleSearch sections={navSections} />}
      className={`shrink-0 ${sidebarWidthClass(collapsed)}`}
    />
  );
};
