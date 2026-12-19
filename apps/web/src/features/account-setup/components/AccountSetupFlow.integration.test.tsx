import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthStatus, CreatorStatus, UserRole, type UserSession } from "@/features/auth/types";

import { AccountSetupFlow } from "./AccountSetupFlow";

const routerMock = vi.hoisted(() => ({ replace: vi.fn(), nextParam: null as string | null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: routerMock.replace }),
  useSearchParams: () =>
    new URLSearchParams(routerMock.nextParam ? { next: routerMock.nextParam } : {}),
}));
vi.mock("@/features/auth/context/AuthContext", () => ({ useAuth: vi.fn() }));

const googleUser: UserSession = {
  id: "user-1",
  name: "Sita Rai",
  handle: "sita_rai",
  email: "sita@outfiqe.test",
  avatarUrl: null,
  role: UserRole.CUSTOMER,
  isCreator: false,
  creatorStatus: CreatorStatus.NONE,
  accountSetupRequired: true,
};

const dispatch = vi.fn();
const updateUser = vi.fn();

const setupResponseUser = {
  id: "user-1",
  name: "Sita Rai",
  handle: "sita_rai",
  email: "sita@outfiqe.test",
  phone: null,
  avatarUrl: null,
  role: "CUSTOMER",
  isCreator: false,
  creatorStatus: "NONE",
  hasPassword: false,
  accountSetupRequired: false,
};

const stubPolicies = () =>
  mswServer.use(
    http.get("/api/policies/current", () =>
      HttpResponse.json({
        success: true,
        message: "Current documents.",
        data: {
          versions: [
            { id: "terms-version", documentType: "TERMS_OF_SERVICE", title: "Terms" },
            { id: "privacy-version", documentType: "PRIVACY_POLICY", title: "Privacy" },
            { id: "guidelines-version", documentType: "COMMUNITY_GUIDELINES", title: "Guidelines" },
          ],
        },
      }),
    ),
    http.get("/api/users/handle-availability", () =>
      HttpResponse.json({ success: true, message: "ok", data: { available: true } }),
    ),
  );

const renderFlow = () => render(<AccountSetupFlow />, { wrapper: createQueryClientWrapper() });

const goToAgreements = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  return screen.findByRole("checkbox", { name: /Terms of Use/ });
};

beforeEach(() => {
  routerMock.replace.mockReset();
  routerMock.nextParam = null;
  dispatch.mockReset();
  updateUser.mockReset();
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: true,
    isAuthResolved: true,
    isBrandOwner: false,
    isStaff: false,
    isCreator: false,
    isShopper: true,
    isRider: false,
    isWorkAccount: false,
    hasCrmAccess: false,
    state: { user: googleUser, accessToken: "token", status: AuthStatus.AUTHENTICATED },
    dispatch,
    logout: vi.fn(),
    updateUser,
  });
  stubPolicies();
});

describe("AccountSetupFlow", () => {
  it("prefills the profile step from the account", () => {
    renderFlow();

    expect(screen.getByRole("heading", { name: "Your profile" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Sita Rai");
    expect(screen.getByLabelText("Username")).toHaveValue("sita_rai");
    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
  });

  it("blocks the first step on an empty name or a malformed username", async () => {
    renderFlow();

    await userEvent.clear(screen.getByLabelText("Name"));
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Name"), "Sita");
    await userEvent.clear(screen.getByLabelText("Username"));
    await userEvent.type(screen.getByLabelText("Username"), "1bad name");
    expect(screen.getByRole("status")).toHaveTextContent("3-20 characters");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("flags a taken username", async () => {
    mswServer.use(
      http.get("/api/users/handle-availability", () =>
        HttpResponse.json({ success: true, message: "ok", data: { available: false } }),
      ),
    );
    renderFlow();

    await userEvent.clear(screen.getByLabelText("Username"));
    await userEvent.type(screen.getByLabelText("Username"), "taken_one");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("That username is already taken"),
    );
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("asks for the single agreement checkbox and submits the accepted versions", async () => {
    let submittedBody: unknown;
    mswServer.use(
      http.post("/api/auth/account-setup", async ({ request }) => {
        submittedBody = await request.json();
        return HttpResponse.json({
          success: true,
          message: "Your account is set up.",
          data: { accessToken: "fresh-token", user: setupResponseUser },
        });
      }),
    );
    routerMock.nextParam = "/checkout";
    renderFlow();

    const checkbox = await goToAgreements();
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Tick the box to accept");
    expect(submittedBody).toBeUndefined();

    await userEvent.click(checkbox);
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));

    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/checkout"));
    expect(submittedBody).toEqual({
      name: "Sita Rai",
      handle: "sita_rai",
      acceptedPolicyVersionIds: ["terms-version", "privacy-version", "guidelines-version"],
    });
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ payload: expect.objectContaining({ accessToken: "fresh-token" }) }),
    );
  });

  it("ignores an unsafe next destination and goes home", async () => {
    mswServer.use(
      http.post("/api/auth/account-setup", () =>
        HttpResponse.json({
          success: true,
          message: "ok",
          data: { accessToken: "fresh-token", user: setupResponseUser },
        }),
      ),
    );
    routerMock.nextParam = "https://evil.example";
    renderFlow();

    await userEvent.click(await goToAgreements());
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));

    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
  });

  it("returns to the profile step when the username was taken meanwhile", async () => {
    mswServer.use(
      http.post("/api/auth/account-setup", () =>
        HttpResponse.json(
          { success: false, code: "HANDLE_TAKEN", message: "That username is already taken." },
          { status: 409 },
        ),
      ),
    );
    renderFlow();

    await userEvent.click(await goToAgreements());
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));

    expect(await screen.findByRole("heading", { name: "Your profile" })).toBeInTheDocument();
    expect(screen.getByText("That username is already taken.")).toBeInTheDocument();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("shows a generic error on the agreements step when setup fails", async () => {
    mswServer.use(
      http.post("/api/auth/account-setup", () =>
        HttpResponse.json(
          { success: false, code: "INTERNAL_ERROR", message: "Boom." },
          { status: 500 },
        ),
      ),
    );
    renderFlow();

    await userEvent.click(await goToAgreements());
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));

    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Agreements" })).toBeInTheDocument();
  });

  it("treats an already-complete setup as done", async () => {
    mswServer.use(
      http.post("/api/auth/account-setup", () =>
        HttpResponse.json(
          { success: false, code: "ACCOUNT_SETUP_ALREADY_COMPLETE", message: "Done." },
          { status: 409 },
        ),
      ),
    );
    renderFlow();

    await userEvent.click(await goToAgreements());
    await userEvent.click(screen.getByRole("button", { name: "Finish" }));

    await waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/"));
    expect(updateUser).toHaveBeenCalledWith({ accountSetupRequired: false });
  });

  it("lets the user go back from the agreements step", async () => {
    renderFlow();

    await goToAgreements();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(screen.getByRole("heading", { name: "Your profile" })).toBeInTheDocument();
  });
});
