import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { mockBrandWorkspace } from "@test/brandWorkspaceMock";
import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";

import { CrmLockGuard } from "./CrmLockGuard";

vi.mock("@/features/auth/components/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "signed-in", user: { id: "user-1", hasPlatformAccess: false } },
  }),
}));

const UPGRADE_LOAD_DELAY_MS = 100;

const renderGuardedRoutes = (initialEntry: string) => {
  const onPaidPageMounted = vi.fn();
  const PaidPage = () => {
    useEffect(() => {
      onPaidPageMounted();
    }, []);
    return <p>Customer list</p>;
  };

  const rootRoute = createRootRoute({
    component: () => (
      <CrmLockGuard>
        <Outlet />
      </CrmLockGuard>
    ),
  });
  const paidRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/crm/customers",
    component: PaidPage,
  });
  const upgradeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/crm/upgrade",
    validateSearch: (search: Record<string, unknown>) => search,
    loader: () => new Promise((resolve) => setTimeout(resolve, UPGRADE_LOAD_DELAY_MS)),
    component: () => <p>Upgrade page</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([paidRoute, upgradeRoute]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  return { router, onPaidPageMounted };
};

describe("CrmLockGuard with a real router", () => {
  it("never mounts the paid page while the upgrade page is still loading", async () => {
    mockBrandWorkspace({ isSuperAdmin: true });
    const { router, onPaidPageMounted } = renderGuardedRoutes("/crm/customers");

    expect(await screen.findByText("Upgrade page")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/crm/upgrade");
    expect(router.state.location.search).toEqual({ feature: "customers" });
    expect(onPaidPageMounted).not.toHaveBeenCalled();
  });

  it("opens the paid page once the CRM is active", async () => {
    mockBrandWorkspace({ isSuperAdmin: true, advancedFeaturesEnabled: true });
    renderGuardedRoutes("/crm/customers");

    expect(await screen.findByText("Customer list")).toBeInTheDocument();
  });
});
