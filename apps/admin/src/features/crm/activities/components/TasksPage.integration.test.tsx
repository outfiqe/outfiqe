import { Toaster } from "@outfiqe/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { expectBlocked, findUsableButton } from "@test/blockedControls";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { TasksPage } from "./TasksPage";

const API_BASE = "http://localhost:3000/api";

const mockCommon = (viewer: Record<string, unknown> = {}) => {
  mswServer.use(
    http.get(`${API_BASE}/crm/organization`, () =>
      HttpResponse.json({
        success: true,
        data: {
          id: "o-1",
          name: "Meridian",
          plan: "trial",
          trialEndsAt: null,
          linkedBrandId: "brand-1",
          superAdminMembershipId: "m-1",
          viewerIsSuperAdmin: true,
          viewerPermissionKeys: [],
          pendingOwnershipTransfer: null,
          advancedFeaturesEnabled: true,
          ...viewer,
        },
      }),
    ),
    http.get(`${API_BASE}/crm/tasks/counts`, () =>
      HttpResponse.json({
        success: true,
        data: { all: 0, overdue: 0, today: 0, upcoming: 0 },
      }),
    ),
    http.get(`${API_BASE}/crm/tasks/assignees`, () =>
      HttpResponse.json({ success: true, data: [{ id: "mem-1", userName: "Bipin Karki" }] }),
    ),
    http.get(`${API_BASE}/crm/members`, () =>
      HttpResponse.json({
        success: true,
        data: [
          {
            id: "mem-1",
            userId: "u-1",
            userName: "Bipin Karki",
            userEmail: "b@x.test",
            roleId: "r-1",
            roleName: "Admin",
            status: "ACTIVE",
            isSuperAdmin: true,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      }),
    ),
  );
};

const renderTasksPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rootRoute = createRootRoute({ component: TasksPage });
  const children = [
    "/crm",
    "/crm/partners",
    "/crm/customers",
    "/crm/pipeline",
    "/crm/tasks",
    "/crm/support",
    "/crm/reports",
    "/crm/roles",
    "/crm/audit",
    "/crm/billing",
  ].map((path) => createRoute({ getParentRoute: () => rootRoute, path }));
  const router = createRouter({
    routeTree: rootRoute.addChildren(children),
    history: createMemoryHistory({ initialEntries: ["/crm/tasks"] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return router;
};

describe("TasksPage", () => {
  it("lists tasks and flags an overdue one", async () => {
    mockCommon();
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              id: "t-1",
              organizationId: "o-1",
              title: "Chase invoice",
              description: null,
              dueAt: "2020-01-01T00:00:00.000Z",
              status: "OPEN",
              assigneeMembershipId: "mem-1",
              assigneeName: "Bipin Karki",
              createdByMembershipId: "mem-1",
              partnerCreatorId: null,
              customerUserId: null,
              dealId: null,
              completedAt: null,
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      ),
    );

    renderTasksPage();

    expect(await screen.findByText("Chase invoice")).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Tasks" })).getByText("Overdue"),
    ).toBeInTheDocument();
    expect(screen.getByText(/your team.s to-do list/i)).toBeInTheDocument();
  });

  it("asks the API for overdue open tasks and keeps the choice in the link", async () => {
    mockCommon();
    const seenQueries: URLSearchParams[] = [];
    mswServer.use(
      http.get(`${API_BASE}/crm/members`, () => HttpResponse.json({ success: true, data: [] })),
      http.get(`${API_BASE}/crm/tasks`, ({ request }) => {
        seenQueries.push(new URL(request.url).searchParams);
        return HttpResponse.json({ success: true, data: [] });
      }),
    );

    const router = renderTasksPage();
    await userEvent.click(await screen.findByRole("button", { name: "Overdue" }));

    expect(await screen.findByText("Nothing is overdue. Nice work.")).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toMatchObject({ due: "overdue" }));
    const overdueQuery = seenQueries.at(-1);
    expect(overdueQuery?.get("status")).toBe("OPEN");
    expect(overdueQuery?.get("dueTo")).toBeTruthy();
    expect(overdueQuery?.get("dueFrom")).toBeNull();
  });

  it("searches through the API and shows how many tasks each due chip holds", async () => {
    mockCommon();
    const searchedTerms: (string | null)[] = [];
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, ({ request }) => {
        searchedTerms.push(new URL(request.url).searchParams.get("q"));
        return HttpResponse.json({ success: true, data: [] });
      }),
      http.get(`${API_BASE}/crm/tasks/counts`, ({ request }) => {
        const { searchParams } = new URL(request.url);
        const isSearching = searchParams.get("q") === "restock";
        const hasDayBounds = searchParams.has("todayStart") && searchParams.has("todayEnd");
        return HttpResponse.json({
          success: true,
          data: { all: isSearching ? 2 : 9, overdue: hasDayBounds ? 1 : 0, today: 0, upcoming: 1 },
        });
      }),
    );
    renderTasksPage();
    expect(await screen.findByRole("button", { name: "All (9)" })).toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Search tasks" }), "restock");

    expect(await screen.findByText('No tasks match "restock".')).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "All (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overdue (1)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();
    expect(searchedTerms.at(-1)).toBe("restock");
  });

  it("toggles a task to done", async () => {
    mockCommon();
    let patchBody: unknown;
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, () =>
        HttpResponse.json({
          success: true,
          data: [
            {
              id: "t-2",
              organizationId: "o-1",
              title: "Send brief",
              description: null,
              dueAt: "2030-01-01T00:00:00.000Z",
              status: "OPEN",
              assigneeMembershipId: "mem-1",
              assigneeName: "Bipin Karki",
              createdByMembershipId: "mem-1",
              partnerCreatorId: null,
              customerUserId: null,
              dealId: null,
              completedAt: null,
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        }),
      ),
      http.patch(`${API_BASE}/crm/tasks/t-2`, async ({ request }) => {
        patchBody = await request.json();
        return HttpResponse.json({ success: true, data: {} });
      }),
    );

    renderTasksPage();
    const user = userEvent.setup({ delay: null });

    await user.click(await screen.findByLabelText(/Mark Send brief done/));

    await waitFor(() => expect(patchBody).toEqual({ status: "DONE" }));
  });

  it("creates a task from the New task modal", async () => {
    mockCommon();
    let createBody: unknown;
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, () => HttpResponse.json({ success: true, data: [] })),
      http.post(`${API_BASE}/crm/tasks`, async ({ request }) => {
        createBody = await request.json();
        return HttpResponse.json(
          {
            success: true,
            data: {
              id: "t-9",
              organizationId: "o-1",
              title: "Prep deck",
              description: null,
              dueAt: "2026-09-30T00:00:00.000Z",
              status: "OPEN",
              assigneeMembershipId: "mem-1",
              assigneeName: "Bipin Karki",
              createdByMembershipId: "mem-1",
              partnerCreatorId: null,
              customerUserId: null,
              dealId: null,
              completedAt: null,
              createdAt: "2026-09-01T00:00:00.000Z",
            },
          },
          { status: 201 },
        );
      }),
    );

    renderTasksPage();
    const user = userEvent.setup({ delay: null });

    expect(await screen.findByText(/No tasks yet/)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "New task" }));
    await user.type(await screen.findByLabelText("Title"), "Prep deck");
    await user.click(screen.getByRole("button", { name: "Create task" }));

    await waitFor(() =>
      expect(createBody).toMatchObject({ title: "Prep deck", assigneeMembershipId: "mem-1" }),
    );
    expect(await screen.findByText("Task created.")).toBeInTheDocument();
  });

  it("lets a role without the team list add a task and pick a teammate", async () => {
    mockCommon({ viewerIsSuperAdmin: false, viewerPermissionKeys: ["tasks:read", "tasks:write"] });
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, () => HttpResponse.json({ success: true, data: [] })),
    );
    renderTasksPage();

    await userEvent.click(await findUsableButton("New task"));

    expect(await screen.findByRole("option", { name: "Bipin Karki" })).toBeInTheDocument();
  });

  it("disables New task for a role that can only read tasks", async () => {
    mockCommon({ viewerIsSuperAdmin: false, viewerPermissionKeys: ["tasks:read", "members:read"] });
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, () => HttpResponse.json({ success: true, data: [] })),
    );
    renderTasksPage();

    await screen.findByText(/No tasks yet/);
    expectBlocked("New task");
  });

  it("shows an inline message, not a browser popup, when a task has no title", async () => {
    mockCommon();
    const createRequested = vi.fn();
    mswServer.use(
      http.get(`${API_BASE}/crm/tasks`, () => HttpResponse.json({ success: true, data: [] })),
      http.post(`${API_BASE}/crm/tasks`, () => {
        createRequested();
        return HttpResponse.json({ success: true, data: {} }, { status: 201 });
      }),
    );

    renderTasksPage();
    const user = userEvent.setup({ delay: null });

    await user.click(await findUsableButton("New task"));
    await user.click(await screen.findByRole("button", { name: "Create task" }));

    expect(await screen.findByText("Enter a title for the task.")).toBeInTheDocument();
    expect(createRequested).not.toHaveBeenCalled();
  });
});
