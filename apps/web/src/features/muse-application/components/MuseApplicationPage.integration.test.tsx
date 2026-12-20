import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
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
import { MuseApplicationPage } from "./MuseApplicationPage";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/features/auth/context/AuthContext", () => ({ useAuth: vi.fn() }));

const APPLICANT = { id: "user-1", name: "Ava Martinez", email: "ava@outfiqe.test" };
const APPLICANT_NOTE = "I style thrifted pieces for friends and family.";
const EDITED_NOTE = "I restyle vintage pieces and share the looks.";
const APPLICATIONS_PATH = "/api/muse-applications";
const MY_APPLICATION_PATH = `${APPLICATIONS_PATH}/me`;
const ELIGIBILITY_PATH = `${APPLICATIONS_PATH}/eligibility`;
const SUBMIT_DELAY_MS = 300;
const APPLY_BUTTON_NAME = "Apply to become a muse";
const SEND_BUTTON_NAME = "Send application";
const TERMS_CHECKBOX_NAME = /I accept the Outfiqe muse terms/;

const updateUser = vi.fn();
const refresh = vi.fn();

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
  introduction: APPLICANT_NOTE,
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

const LEGACY_SOCIAL_PROFILE: Partial<MuseApplication> = {
  method: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
  socialPlatform: "INSTAGRAM",
  socialHandle: "ava.styles",
  socialProfileUrl: "https://www.instagram.com/ava.styles/",
};

const FORM_STATE: MyMuseApplicationState = {
  application: null,
  canApply: true,
  cannotApplyReason: null,
};

const buildInReviewState = (
  overrides: Partial<MuseApplication> = {},
  status: MuseApplicationStatusValue = MUSE_APPLICATION_STATUS.PENDING_REVIEW,
): MyMuseApplicationState => ({
  application: buildApplication(status, overrides),
  canApply: false,
  cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ACTIVE_APPLICATION,
});

const buildLegacyOutfitPhotosOverrides = (): Partial<MuseApplication> => ({
  method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
  images: [
    { id: "image-1", url: "https://cdn.test/1.jpg", sortOrder: 0 },
    { id: "image-2", url: "https://cdn.test/2.jpg", sortOrder: 1 },
    { id: "image-3", url: "https://cdn.test/3.jpg", sortOrder: 2 },
  ],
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

const ELIGIBLE_ONLY = buildEligibility({ isInvited: false, inviteExpiresAt: null });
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

let currentState: MyMuseApplicationState = FORM_STATE;
let currentEligibility: MuseEligibility = buildEligibility();

const envelope = (responseData: unknown) =>
  HttpResponse.json({ success: true, message: "OK", data: responseData });

const readJsonBody = async (request: Request): Promise<Record<string, unknown>> => {
  const requestBody: unknown = await request.json();
  return typeof requestBody === "object" && requestBody !== null ? { ...requestBody } : {};
};

const renderPage = (
  state: MyMuseApplicationState,
  eligibility: MuseEligibility = buildEligibility(),
) => {
  currentState = state;
  currentEligibility = eligibility;
  mswServer.use(
    http.get(MY_APPLICATION_PATH, () => envelope(currentState)),
    http.get(ELIGIBILITY_PATH, () => envelope(currentEligibility)),
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MuseApplicationPage />
    </QueryClientProvider>,
  );
};

const openConfirmModal = async (user: UserEvent) => {
  await user.click(await screen.findByRole("button", { name: APPLY_BUTTON_NAME }));
  await screen.findByRole("button", { name: SEND_BUTTON_NAME });
};

const acceptTerms = (user: UserEvent) =>
  user.click(screen.getByRole("checkbox", { name: TERMS_CHECKBOX_NAME }));

const confirmWithdrawal = async (user: UserEvent) => {
  await screen.findByText("Withdraw your application?");
  const withdrawButtons = screen.getAllByRole("button", { name: "Withdraw application" });
  const confirmButton = withdrawButtons[withdrawButtons.length - 1];
  if (!confirmButton) throw new Error("The confirm button is not on the page.");
  await user.click(confirmButton);
};

beforeEach(() => {
  updateUser.mockClear();
  refresh.mockClear();
  vi.mocked(useRouter).mockReturnValue({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh,
    prefetch: vi.fn(),
    bfcacheId: "test-bfcache-id",
  });
  vi.mocked(useAuth).mockReturnValue({
    state: {
      status: AuthStatus.AUTHENTICATED,
      user: {
        id: APPLICANT.id,
        name: APPLICANT.name,
        email: APPLICANT.email,
        avatarUrl: null,
        role: UserRole.CUSTOMER,
        isCreator: false,
        creatorStatus: CreatorStatus.NONE,
      },
      accessToken: "token",
    },
    dispatch: vi.fn(),
    isAuthenticated: true,
    isAuthResolved: true,
    isBrandOwner: false,
    isStaff: false,
    isCreator: false,
    isShopper: true,
    isWorkAccount: false,
    isRider: false,
    hasCrmAccess: false,
    logout: vi.fn(),
    updateUser,
  });
});

describe("MuseApplicationPage status views", () => {
  it("shows the status card with the submitted date and profile while the application is in review", async () => {
    renderPage(buildInReviewState());

    expect(await screen.findByText("We're reviewing your application")).toBeInTheDocument();
    expect(screen.getByText(/Sent on 1 December 2026/)).toBeInTheDocument();
    expect(screen.getByText(APPLICANT_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
  });

  it("still shows the social profile of an application sent before the change", async () => {
    renderPage(buildInReviewState(LEGACY_SOCIAL_PROFILE));

    expect(
      await screen.findByRole("link", { name: "https://www.instagram.com/ava.styles/" }),
    ).toHaveAttribute("target", "_blank");
  });

  it("still shows the photos of an application sent before the change", async () => {
    renderPage(
      buildInReviewState(buildLegacyOutfitPhotosOverrides(), MUSE_APPLICATION_STATUS.UNDER_REVIEW),
    );

    expect(await screen.findByText("Outfit photos (3)")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /Outfit photo/ })).toHaveLength(3);
  });

  it("shows the team's request and the earlier note when more information is needed", async () => {
    renderPage(
      buildInReviewState(
        { moreInfoRequest: "Please post a few more looks." },
        MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED,
      ),
    );

    expect(await screen.findByText("Please post a few more looks.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Anything you'd like the team to know/)).toHaveValue(
      APPLICANT_NOTE,
    );
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("tells a rejected applicant the reason and when they can apply again", async () => {
    renderPage({
      application: buildApplication(MUSE_APPLICATION_STATUS.REJECTED, {
        decisionReason: "We couldn't find enough fashion posts.",
        reapplyAllowedAt: "2027-01-05T00:00:00.000Z",
      }),
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.REAPPLY_COOLDOWN,
    });

    expect(await screen.findByText("We couldn't find enough fashion posts.")).toBeInTheDocument();
    expect(screen.getByText("You can apply again from 5 January 2027.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
  });

  it("shows the apply button again, with the earlier reason, once a rejection's waiting period is over", async () => {
    renderPage({
      application: buildApplication(MUSE_APPLICATION_STATUS.REJECTED, {
        decisionReason: "Not enough posts.",
      }),
      canApply: true,
      cannotApplyReason: null,
    });

    expect(await screen.findByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
    expect(screen.getByText(/Your last application wasn't approved/)).toBeInTheDocument();
  });

  it("links an approved muse to their dashboard", async () => {
    renderPage({
      application: buildApplication(MUSE_APPLICATION_STATUS.APPROVED),
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.ALREADY_A_MUSE,
    });

    expect(await screen.findByText("You're a muse")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your muse dashboard" })).toHaveAttribute(
      "href",
      "/overview",
    );
  });

  it("shows the apply button after a withdrawn application", async () => {
    renderPage({
      application: buildApplication(MUSE_APPLICATION_STATUS.WITHDRAWN),
      canApply: true,
      cannotApplyReason: null,
    });

    expect(await screen.findByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
  });

  it("explains that team and brand accounts cannot apply", async () => {
    renderPage({
      application: null,
      canApply: false,
      cannotApplyReason: MUSE_APPLY_BLOCK_REASON.STAFF_OR_BRAND_ACCOUNT,
    });

    expect(await screen.findByText("This isn't for your account")).toBeInTheDocument();
  });

  it("offers a retry when the application cannot be loaded", async () => {
    mswServer.use(
      http.get(MY_APPLICATION_PATH, () =>
        HttpResponse.json(
          { success: false, message: "Down", code: "INTERNAL_ERROR" },
          { status: 500 },
        ),
      ),
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MuseApplicationPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/couldn't load your application/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("withdrawing an application", () => {
  it("asks for confirmation in a modal and withdraws once confirmed", async () => {
    const user = userEvent.setup();
    renderPage(buildInReviewState());
    mswServer.use(
      http.post(`${MY_APPLICATION_PATH}/withdraw`, () => {
        const withdrawnApplication = buildApplication(MUSE_APPLICATION_STATUS.WITHDRAWN);
        currentState = {
          application: withdrawnApplication,
          canApply: true,
          cannotApplyReason: null,
        };
        return envelope(withdrawnApplication);
      }),
    );

    await user.click(await screen.findByRole("button", { name: "Withdraw application" }));
    await confirmWithdrawal(user);

    expect(await screen.findByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
    expect(updateUser).toHaveBeenCalledWith({ creatorStatus: "NONE" });
  });

  it("keeps the application when the applicant changes their mind", async () => {
    const user = userEvent.setup();
    renderPage(buildInReviewState());

    await user.click(await screen.findByRole("button", { name: "Withdraw application" }));
    await user.click(await screen.findByRole("button", { name: "Keep my application" }));

    await waitFor(() =>
      expect(screen.queryByText("Withdraw your application?")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("We're reviewing your application")).toBeInTheDocument();
  });

  it("shows a friendly message when the withdrawal fails", async () => {
    const user = userEvent.setup();
    renderPage(buildInReviewState());
    mswServer.use(
      http.post(`${MY_APPLICATION_PATH}/withdraw`, () =>
        HttpResponse.json(
          { success: false, message: "Nope", code: "APPLICATION_NOT_WITHDRAWABLE" },
          { status: 409 },
        ),
      ),
    );

    await user.click(await screen.findByRole("button", { name: "Withdraw application" }));
    await confirmWithdrawal(user);

    expect(
      await screen.findByText("This application has already been decided or withdrawn."),
    ).toBeInTheDocument();
  });
});

describe("applying in one step", () => {
  it("shows the apply button, the path to muse and the eligible banner for an eligible member", async () => {
    renderPage(FORM_STATE, ELIGIBLE_ONLY);

    expect(await screen.findByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
    expect(screen.getByText(/reached the requirements, so you can apply now/)).toBeInTheDocument();
    expect(screen.queryByText(/invited to apply/)).not.toBeInTheDocument();
  });

  it("opens a short confirm with an optional note and keeps Send disabled until the terms are accepted", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);

    await openConfirmModal(user);

    expect(screen.getByLabelText(/Anything you'd like the team to know/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Outfiqe muse terms" })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(screen.getByRole("button", { name: SEND_BUTTON_NAME })).toBeDisabled();

    await acceptTerms(user);

    expect(screen.getByRole("button", { name: SEND_BUTTON_NAME })).toBeEnabled();
  });

  it("sends the note and the terms version, then shows the confirmation with the status card", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    await openConfirmModal(user);
    await user.type(screen.getByLabelText(/Anything you'd like the team to know/), APPLICANT_NOTE);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    expect(
      await screen.findByText("Application sent. We'll email you once it's reviewed."),
    ).toBeInTheDocument();
    expect(screen.getByText("We're reviewing your application")).toBeInTheDocument();
    expect(submittedBody).toEqual({
      introduction: APPLICANT_NOTE,
      termsVersion: MUSE_TERMS_VERSION,
      acceptsTerms: true,
      marketingOptIn: false,
    });
    expect(updateUser).toHaveBeenCalledWith({ creatorStatus: "PENDING" });
    expect(refresh).toHaveBeenCalled();
  });

  it("sends an application with no note", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(
          buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW, { introduction: "" }),
        );
      }),
    );
    await openConfirmModal(user);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    await screen.findByText("We're reviewing your application");
    expect(submittedBody).toMatchObject({ introduction: "", acceptsTerms: true });
  });

  it("offers an unticked marketing opt-in and sends it when ticked", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    await openConfirmModal(user);
    const marketingCheckbox = screen.getByRole("checkbox", {
      name: /Get first pick of brand campaigns\./,
    });
    expect(marketingCheckbox).not.toBeChecked();
    expect(marketingCheckbox).toBeEnabled();
    await acceptTerms(user);
    await user.click(marketingCheckbox);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    await screen.findByText("We're reviewing your application");
    expect(submittedBody).toMatchObject({ marketingOptIn: true });
  });

  it("locks the send button while the application is being sent", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    mswServer.use(
      http.post(APPLICATIONS_PATH, async () => {
        await delay(SUBMIT_DELAY_MS);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    await openConfirmModal(user);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    expect(await screen.findByRole("button", { name: "Sending…" })).toBeDisabled();
    await screen.findByText("We're reviewing your application");
  });

  it("shows the waiting-period date inside the confirm when the server says the applicant must wait", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    mswServer.use(
      http.post(APPLICATIONS_PATH, () =>
        HttpResponse.json(
          {
            success: false,
            message: "Wait",
            code: "REAPPLY_COOLDOWN",
            details: { reapplyAllowedAt: "2027-01-05T00:00:00.000Z" },
          },
          { status: 409 },
        ),
      ),
    );
    await openConfirmModal(user);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    expect(await screen.findByText("You can apply again from 5 January 2027.")).toBeInTheDocument();
  });

  it("shows a friendly message and keeps the confirm open when the terms changed", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    mswServer.use(
      http.post(APPLICATIONS_PATH, () =>
        HttpResponse.json(
          { success: false, message: "Old", code: "TERMS_OUTDATED" },
          { status: 409 },
        ),
      ),
    );
    await openConfirmModal(user);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    expect(await screen.findByText(/muse terms were just updated/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: SEND_BUTTON_NAME })).toBeEnabled();
  });

  it("falls back to the status card when an application already exists", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    mswServer.use(
      http.post(APPLICATIONS_PATH, () => {
        currentState = buildInReviewState();
        return HttpResponse.json(
          { success: false, message: "Exists", code: "ACTIVE_APPLICATION_EXISTS" },
          { status: 409 },
        );
      }),
    );
    await openConfirmModal(user);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    expect(await screen.findByText("We're reviewing your application")).toBeInTheDocument();
  });

  it("closes the application when the server says the member is not eligible any more", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    mswServer.use(
      http.post(APPLICATIONS_PATH, () => {
        currentEligibility = CLOSED;
        return HttpResponse.json(
          { success: false, message: "No", code: "MUSE_NOT_ELIGIBLE" },
          { status: 403 },
        );
      }),
    );
    await openConfirmModal(user);
    await acceptTerms(user);

    await user.click(screen.getByRole("button", { name: SEND_BUTTON_NAME }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
  });

  it("lets an invited member who has not qualified apply the same way and shows the invitation expiry", async () => {
    renderPage(FORM_STATE, INVITED_ONLY);

    expect(await screen.findByText("You've been invited to apply.")).toBeInTheDocument();
    expect(screen.getByText("This invitation is open until 20 January 2027.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
  });

  it("shows the path to muse and no apply button when the member has not reached the requirements", async () => {
    renderPage(FORM_STATE, CLOSED);

    expect(await screen.findByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
    expect(
      screen.getByText(/application opens as soon as you reach the requirements/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
    expect(screen.queryByText(/invited to apply/)).not.toBeInTheDocument();
  });

  it("tells a member who is already a muse instead of showing the button", async () => {
    renderPage(FORM_STATE, buildEligibility({ isAlreadyMuse: true }));

    expect(await screen.findByText("You're already a muse")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: APPLY_BUTTON_NAME })).not.toBeInTheDocument();
  });

  it("offers a retry when eligibility cannot be loaded", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    mswServer.use(
      http.get(
        ELIGIBILITY_PATH,
        () =>
          HttpResponse.json(
            { success: false, message: "Down", code: "INTERNAL_ERROR" },
            { status: 500 },
          ),
        { once: true },
      ),
    );

    await user.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("button", { name: APPLY_BUTTON_NAME })).toBeInTheDocument();
  });
});

describe("changing an application the team asked about", () => {
  it("sends only the note, then shows the status card", async () => {
    const user = userEvent.setup();
    renderPage(
      buildInReviewState(
        { moreInfoRequest: "Please post a few more looks." },
        MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED,
      ),
    );
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.patch(MY_APPLICATION_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(
          buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW, { introduction: EDITED_NOTE }),
        );
      }),
    );
    const noteField = await screen.findByLabelText(/Anything you'd like the team to know/);
    await user.clear(noteField);
    await user.type(noteField, EDITED_NOTE);

    await user.click(screen.getByRole("button", { name: "Send updated application" }));

    expect(await screen.findByText("We're reviewing your application")).toBeInTheDocument();
    expect(submittedBody).toEqual({ introduction: EDITED_NOTE });
    expect(updateUser).toHaveBeenCalledWith({ creatorStatus: "PENDING" });
  });

  it("lets the applicant resend without a note", async () => {
    const user = userEvent.setup();
    renderPage(
      buildInReviewState({ introduction: "" }, MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED),
    );
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.patch(MY_APPLICATION_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(
          buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW, { introduction: "" }),
        );
      }),
    );

    await user.click(await screen.findByRole("button", { name: "Send updated application" }));

    await screen.findByText("We're reviewing your application");
    expect(submittedBody).toEqual({ introduction: "" });
  });

  it("shows a friendly message when the application can no longer be edited", async () => {
    const user = userEvent.setup();
    renderPage(buildInReviewState({}, MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED));
    mswServer.use(
      http.patch(MY_APPLICATION_PATH, () =>
        HttpResponse.json(
          { success: false, message: "No", code: "APPLICATION_NOT_EDITABLE" },
          { status: 409 },
        ),
      ),
    );

    await user.click(await screen.findByRole("button", { name: "Send updated application" }));

    expect(
      await screen.findByText(/only change an application when we've asked you for more/),
    ).toBeInTheDocument();
  });
});
