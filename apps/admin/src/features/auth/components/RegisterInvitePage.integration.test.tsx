import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { mswServer } from "@test/integration/msw/server";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as ApiClientModule from "@/lib/apiClient";

import { RegisterInvitePage } from "./RegisterInvitePage";

const API_BASE = "http://localhost:3000/api";

const setAccessToken = vi.fn();
const setSession = vi.fn();

vi.mock("@/lib/apiClient", async () => {
  const actual = await vi.importActual<typeof ApiClientModule>("@/lib/apiClient");
  return { ...actual, setAccessToken: (token: string | null) => setAccessToken(token) };
});

vi.mock("./AuthContext", () => ({
  useAuth: () => ({ state: { status: "signed-out", reason: "user-signed-out" }, setSession }),
}));

const validInvite = { email: "new-admin@yopmail.com", name: "New Admin" };

const usePublishedDocuments = (versions: { id: string; documentType: string }[]) =>
  mswServer.use(
    http.get(`${API_BASE}/policies/current`, () =>
      HttpResponse.json({ success: true, data: { versions } }),
    ),
  );

const renderPage = (initialPath: string) => {
  const rootRoute = createRootRoute();
  const registerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/register",
    validateSearch: (search: Record<string, unknown>) => ({
      token: typeof search.token === "string" ? search.token : "",
    }),
    component: RegisterInvitePage,
  });
  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => <div>Admin home</div>,
  });
  const routeTree = rootRoute.addChildren([registerRoute, homeRoute]);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
};

describe("RegisterInvitePage", () => {
  beforeEach(() => {
    setAccessToken.mockClear();
    setSession.mockClear();
    usePublishedDocuments([]);
  });

  it("shows an error when the link has no token", async () => {
    renderPage("/register");

    expect(await screen.findByText("This invite link is missing a token.")).toBeInTheDocument();
  });

  it("signs the new admin in and lands on the home page after registering", async () => {
    const registeredUser = {
      id: "user-1",
      name: "New Admin",
      email: validInvite.email,
      avatarUrl: null,
      role: "ADMIN",
      hasPlatformAccess: true,
      isCoFounder: false,
      hiddenPlatformNavKeys: [],
      platformPermissionKeys: [],
      crmHomeSubdomain: null,
    };
    mswServer.use(
      http.get(`${API_BASE}/auth/invite/admin`, () =>
        HttpResponse.json({ success: true, data: validInvite }),
      ),
      http.post(`${API_BASE}/auth/register/admin`, () =>
        HttpResponse.json({
          success: true,
          data: { accessToken: "fresh-access-token", user: registeredUser },
        }),
      ),
    );

    renderPage("/register?token=raw-token-value");

    expect(await screen.findByText(validInvite.email)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9812345678" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "correct-horse-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));

    await waitFor(() => expect(setAccessToken).toHaveBeenCalledWith("fresh-access-token"));
    expect(setSession).toHaveBeenCalledWith(registeredUser);
    expect(await screen.findByText("Admin home")).toBeInTheDocument();
  });

  it("validates the form before calling the API", async () => {
    mswServer.use(
      http.get(`${API_BASE}/auth/invite/admin`, () =>
        HttpResponse.json({ success: true, data: validInvite }),
      ),
    );

    renderPage("/register?token=raw-token-value");
    await screen.findByText(validInvite.email);

    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "123" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "correct-horse-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));
    expect(
      await screen.findByText("Enter a valid Nepali phone number starting with 98."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9812345678" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "different-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));
    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();

    expect(setAccessToken).not.toHaveBeenCalled();
  });

  it("shows inline messages, not a browser popup, and sends nothing for an empty form", async () => {
    let registerRequested = false;
    mswServer.use(
      http.get(`${API_BASE}/auth/invite/admin`, () =>
        HttpResponse.json({ success: true, data: validInvite }),
      ),
      http.post(`${API_BASE}/auth/register/admin`, () => {
        registerRequested = true;
        return HttpResponse.json({ success: true, data: {} });
      }),
    );

    renderPage("/register?token=raw-token-value");
    await screen.findByText(validInvite.email);

    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));

    expect(await screen.findByText("Enter your phone number.")).toBeInTheDocument();
    expect(screen.getByText("Enter a password.")).toBeInTheDocument();
    expect(screen.getByText("Confirm your password.")).toBeInTheDocument();
    expect(registerRequested).toBe(false);
  });

  it("shows the server's error message for an invalid invite", async () => {
    mswServer.use(
      http.get(
        `${API_BASE}/auth/invite/admin`,
        () =>
          new HttpResponse(
            JSON.stringify({
              success: false,
              message: "This invite link has expired or was already used.",
              code: "INVITE_INVALID",
            }),
            { status: 409 },
          ),
      ),
    );

    renderPage("/register?token=stale-token");

    expect(
      await screen.findByText("This invite link has expired or was already used."),
    ).toBeInTheDocument();
  });

  it("sends the accepted documents, and nothing until the box is ticked", async () => {
    const registrationBodies: unknown[] = [];
    usePublishedDocuments([{ id: "terms-1", documentType: "TERMS_OF_SERVICE" }]);
    mswServer.use(
      http.get(`${API_BASE}/auth/invite/admin`, () =>
        HttpResponse.json({ success: true, data: validInvite }),
      ),
      http.post(`${API_BASE}/auth/register/admin`, async ({ request }) => {
        registrationBodies.push(await request.json());
        return new HttpResponse(JSON.stringify({ success: false, message: "Try later." }), {
          status: 409,
        });
      }),
    );

    renderPage("/register?token=raw-token-value");
    const checkbox = await screen.findByRole("checkbox");
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("link", { name: "Terms of service" })).toHaveAttribute(
      "href",
      expect.stringContaining("/legal/"),
    );

    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9812345678" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "correct-horse-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));
    expect(
      await screen.findByText("Tick the box to accept before you continue."),
    ).toBeInTheDocument();
    expect(registrationBodies).toEqual([]);

    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Create admin account" }));

    await waitFor(() =>
      expect(registrationBodies).toEqual([
        expect.objectContaining({ acceptedPolicyVersionIds: ["terms-1"] }),
      ]),
    );
  });
});
