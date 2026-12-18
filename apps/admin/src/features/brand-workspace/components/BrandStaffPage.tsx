import { FormBanner } from "@outfiqe/design-system";
import { Link } from "@tanstack/react-router";

import { PagePendingSkeleton } from "@/components/PagePendingSkeleton";
import { CrmPageHeader } from "@/features/crm/components/CrmPageHeader";
import { InviteSection } from "@/features/crm/components/InviteSection";
import { MembersSection } from "@/features/crm/components/MembersSection";
import { useCrmPermissions } from "@/features/crm/hooks/useCrmPermissions";

import { useBrandWorkspaceAccess } from "../hooks/useBrandWorkspaceAccess";
import { BrandSeatUsage } from "./BrandSeatUsage";
import { BrandSectionNoAccess } from "./BrandSectionNoAccess";

const STAFF_PAGE_DESCRIPTION =
  "The people who work for your brand and what each of them can do. Staff use their own Outfiqe shopper account.";
const READ_ONLY_NOTE = "Only the brand owner can invite staff or change who has access.";

export const BrandStaffPage = () => {
  const { organization } = useCrmPermissions();
  const { isBrandWorkspace, isWorkspaceOwner, canReadStaff, isLoading, isError } =
    useBrandWorkspaceAccess();

  if (isLoading) return <PagePendingSkeleton />;
  if (isError) {
    return <FormBanner>We couldn&apos;t check your access right now. Please try again.</FormBanner>;
  }
  if (!organization || !(isWorkspaceOwner || canReadStaff)) {
    return <BrandSectionNoAccess isBrandWorkspace={isBrandWorkspace} />;
  }

  const { viewerIsSuperAdmin, viewerPermissionKeys, pendingOwnershipTransfer } = organization;

  return (
    <div className="space-y-8">
      <CrmPageHeader
        title="Staff"
        description={STAFF_PAGE_DESCRIPTION}
        actions={
          <Link
            to="/crm/roles"
            className="text-sm font-medium text-foreground underline underline-offset-4"
          >
            Roles
          </Link>
        }
      />

      {isWorkspaceOwner ? (
        <BrandSeatUsage />
      ) : (
        <p className="text-sm text-muted-foreground">{READ_ONLY_NOTE}</p>
      )}

      <MembersSection
        viewerIsSuperAdmin={viewerIsSuperAdmin}
        viewerPermissionKeys={viewerPermissionKeys}
        hasPendingOwnershipTransfer={pendingOwnershipTransfer !== null}
        isBrandWorkspace
      />

      {isWorkspaceOwner && (
        <InviteSection
          viewerIsSuperAdmin={viewerIsSuperAdmin}
          viewerPermissionKeys={viewerPermissionKeys}
          isBrandWorkspace
        />
      )}
    </div>
  );
};
