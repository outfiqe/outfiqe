import { createFileRoute, Outlet } from "@tanstack/react-router";

import { AppShell } from "@/components/AppShell";
import { CrmLockGuard } from "@/components/CrmLockGuard";
import { PlatformSectionGuard } from "@/components/PlatformSectionGuard";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export const Route = createFileRoute("/_authenticated")({
  pendingComponent: () => null,
  component: () => (
    <ProtectedRoute>
      <AppShell>
        <PlatformSectionGuard>
          <CrmLockGuard>
            <Outlet />
          </CrmLockGuard>
        </PlatformSectionGuard>
      </AppShell>
    </ProtectedRoute>
  ),
});
