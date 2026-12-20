import { FormBanner } from "@outfiqe/design-system";
import type { ReactNode } from "react";

import { PagePendingSkeleton } from "@/components/PagePendingSkeleton";

import type { BrandPermissionKey } from "../constants/brandPermission.constants";
import { useBrandWorkspaceAccess } from "../hooks/useBrandWorkspaceAccess";
import { BrandSectionNoAccess } from "./BrandSectionNoAccess";

type BrandPermissionGateProps = {
  permission: BrandPermissionKey;
  children: ReactNode;
};

export const BrandPermissionGate = ({ permission, children }: BrandPermissionGateProps) => {
  const { isBrandWorkspace, isAwaitingBrandOwner, isLoading, isError, can } =
    useBrandWorkspaceAccess();

  if (isLoading) return <PagePendingSkeleton />;
  if (isError) {
    return <FormBanner>We couldn&apos;t check your access right now. Please try again.</FormBanner>;
  }
  if (isAwaitingBrandOwner) {
    return <BrandSectionNoAccess isBrandWorkspace isAwaitingBrandOwner />;
  }
  if (!can(permission)) return <BrandSectionNoAccess isBrandWorkspace={isBrandWorkspace} />;

  return <>{children}</>;
};
