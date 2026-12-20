import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useRouter } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthStatus, CreatorStatus, UserRole } from "@/features/auth/types";

import type {
  MuseApplication,
  MuseEligibility,
  MyMuseApplicationState,
} from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_METHOD,
  MUSE_APPLICATION_STATUS,
  MUSE_APPLY_BLOCK_REASON,
  type MuseApplicationStatusValue,
} from "../constants/museApplication.constants";
import { ProfilePathToMuseCard } from "./ProfilePathToMuseCard";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/features/auth/context/AuthContext", () => ({ useAuth: vi.fn() }));

const APPLICATIONS_PATH = "/api/muse-applications";
const MY_APPLICATION_PATH = `${APPLICATIONS_PATH}/me`;
const ELIGIBILITY_PATH = `${APPLICATIONS_PATH}/eligibility`;
const APPLY_BUTTON_NAME = "Apply to become a muse";
const PATH_HEADING_NAME = "Path to muse";

const buildApplication = (
  status: MuseApplicationStatusValue,
  overrides: Partial<MuseApplication> = {},
): MuseApplication => ({
  id: "application-1",
  method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
  status,
  socialPlatform: null,
  socialHandle: null,
  socialProfileUrl: null,
  introduction: "",
  whyMuse: "",
  styleInterests: [],
  contentExperience: null,
  preferredChannel: null,
  termsVersion: MUSE_TERMS_VERSION,
  marketingOptIn: false,
  submittedAt: "2026-12-01T00:00:00.000Z",
  decidedAt: null,
  decisionReason: null,
  moreInfoRequest: null,
  reapplyAllowedAt: null,
  images: [],
  ...overrides,
});

const NO_APPLICATION: MyMuseApplicationState = {
  application: null,
  canApply: true,
  cannotApplyReason: null,
};

const buildInReviewState = (status: MuseApplicationStatusValue): MyMuseApplicationState => ({
  application: buildApplication(status),
  canApply: false,
  cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ACTIVE_APPLICATION,
});

const buildEligibility = (overrides: Partial<MuseEligibility> = {}): MuseEligibility => ({
  isEligible: true,
  isInvited: true,
  inviteExpiresAt: "2027-01-20T00:00:00.000Z",
  isAlreadyMuse: false,
  audienceMet: true,
  criteria: {
    followers: { current: 620, required: 500, met: true },
    qualifiedViews: { current: 4000, required: 10000, windowDays: 30, met: false },
    accountAge: { currentDays: 90, requiredDays: 30, met: true },
    activeWeeks: { current: 5, required: 4, windowWeeks: 8, met: true },
    cleanRecord: { met: true, restrictedUntil: null, lastViolationAt: null },
  },
  ...overrides,
});

const INVITED_ONLY = buildEligibility({
  isEligible: false,
  audienceMet: false,
  criteria: {
    ...buildEligibility().criteria,
    followers: { current: 120, required: 500, met: false },
    activeWeeks: { current: 2, required: 4, windowWeeks: 8, met: false },
  },
});
const CLOSED = buildEligibility({ ...INVITED_ONLY, isInvited: false, inviteExpiresAt: null });

const envelope = (responseData: unknown) =>
  HttpResponse.json({ success: true, message: "OK", data: responseData });

const failure = () =>
  HttpResponse.json({ success: false, message: "Down", code: "INTERNAL_ERROR" }, { status: 500 });

const mockAuth = ({ isShopper = true, isCreator = false } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    state: {
      status: AuthStatus.AUTHENTICATED,
      user: {
        id: "user-1",
        name: "Ava Martinez",
        email: "ava@outfiqe.test",
        avatarUrl: null,
        role: isShopper ? UserRole.CUSTOMER : UserRole.BRAND_OWNER,
        isCreator,
        creatorStatus: CreatorStatus.NONE,
      },
      accessToken: "token",
    },
    dispatch: vi.fn(),
    isAuthenticated: true,
    isAuthResolved: true,
    isBrandOwner: !isShopper,
    isStaff: false,
    isCreator,
    isShopper,
    isWorkAccount: false,
    isRider: false,
    hasCrmAccess: false,
    logout: vi.fn(),
    updateUser: vi.fn(),
  });
};

const renderCard = (
  state: MyMuseApplicationState | "error",
  eligibility: MuseEligibility | "error" = buildEligibility(),
) => {
  mswServer.use(
    http.get(MY_APPLICATION_PATH, () => (state === "error" ? failure() : envelope(state))),
    http.get(ELIGIBILITY_PATH, () => (eligibility === "error" ? failure() : envelope(eligibility))),
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProfilePathToMuseCard />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  mockAuth();
  vi.mocked(useRouter).mockReturnValue({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
    bfcacheId: "test-bfcache-id",
  });
});

describe("ProfilePathToMuseCard", () => {
  it("shows a loading status while the application state loads", () => {
    renderCard(NO_APPLICATION);

    expect(screen.getByRole("status", { name: "Loading your path to muse" })).toBeInTheDocument();
  });

  it("shows progress and a link to all requirements when the member has not qualified", async () => {
    renderCard(NO_APPLICATION, CLOSED);

    expect(await screen.findByRole("heading", { name: PATH_HEADING_NAME })).toBeInTheDocument();
    expect(
      await screen.findByRole("progressbar", { name: "Weeks with a post" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See all requirements" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
  });

  it("offers the apply button when eligible and opens the same confirm", async () => {
    const user = userEvent.setup();
    renderCard(NO_APPLICATION, buildEligibility({ isInvited: false, inviteExpiresAt: null }));

    await user.click(await screen.findByRole("button", { name: APPLY_BUTTON_NAME }));

    expect(await screen.findByRole("button", { name: "Send application" })).toBeDisabled();
  });

  it("offers the apply button to an invited member who has not qualified", async () => {
    renderCard(NO_APPLICATION, INVITED_ONLY);

    expect(
      await screen.findByText("You've been invited to apply to become a muse."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
  });

  it("shows the status and a link to the application while it is in review", async () => {
    renderCard(buildInReviewState(MUSE_APPLICATION_STATUS.PENDING_REVIEW));

    expect(
      await screen.findByText(/reviewing your application, sent on 1 December 2026/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View application" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
  });

  it("asks the member to respond when the team needs more information", async () => {
    renderCard(buildInReviewState(MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED));

    expect(await screen.findByRole("link", { name: "Respond to the team" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
  });

  it("tells a rejected member when they can apply again", async () => {
    renderCard({
      application: buildApplication(MUSE_APPLICATION_STATUS.REJECTED, {
        reapplyAllowedAt: "2027-01-05T00:00:00.000Z",
      }),
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.REAPPLY_COOLDOWN,
    });

    expect(await screen.findByText(/You can apply again from 5 January 2027/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
  });

  it("falls back to a quiet link when the application state cannot be loaded", async () => {
    renderCard("error");

    expect(await screen.findByRole("link", { name: "Open your muse application" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
  });

  it("falls back to a quiet link when eligibility cannot be loaded", async () => {
    renderCard(NO_APPLICATION, "error");

    expect(await screen.findByRole("link", { name: "Open your muse application" })).toHaveAttribute(
      "href",
      "/muse/apply",
    );
  });

  it("renders nothing for a member who is already a muse", async () => {
    renderCard(NO_APPLICATION, buildEligibility({ isAlreadyMuse: true }));

    await screen.findByRole("status");
    await vi.waitFor(() => expect(screen.queryByRole("heading")).not.toBeInTheDocument());
  });

  it("renders nothing for team and brand accounts", async () => {
    renderCard({
      application: null,
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.STAFF_OR_BRAND_ACCOUNT,
    });

    await vi.waitFor(() => expect(screen.queryByRole("heading")).not.toBeInTheDocument());
  });

  it("renders nothing for brand owners and approved muses without asking the API", () => {
    mockAuth({ isShopper: false });
    const { container } = renderCard(NO_APPLICATION);
    expect(container).toBeEmptyDOMElement();

    mockAuth({ isCreator: true });
    const { container: creatorContainer } = renderCard(NO_APPLICATION);
    expect(creatorContainer).toBeEmptyDOMElement();
  });
});
