import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useRouter } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { AuthStatus, CreatorStatus, UserRole } from "@/features/auth/types";
import { uploadImagesThroughPipeline } from "@/shared/api/uploadsApi";

import type {
  MuseApplication,
  MuseEligibility,
  MyMuseApplicationState,
} from "../api/museApplicationSchemas";
import {
  MUSE_APPLICATION_METHOD,
  MUSE_APPLICATION_STATUS,
  MUSE_APPLY_BLOCK_REASON,
  MUSE_DRAFT_STORAGE_KEY_PREFIX,
  type MuseApplicationStatusValue,
} from "../constants/museApplication.constants";
import { MuseApplicationPage } from "./MuseApplicationPage";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
vi.mock("@/features/auth/context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/shared/api/uploadsApi", () => ({
  uploadImagesThroughPipeline: vi.fn(),
  uploadsApi: {},
}));

const APPLICANT = { id: "user-1", name: "Ava Martinez", email: "ava@outfiqe.test" };
const DRAFT_STORAGE_KEY = `${MUSE_DRAFT_STORAGE_KEY_PREFIX}${APPLICANT.id}`;
const INTRODUCTION = "I style thrifted pieces for friends and family.";
const EDITED_INTRODUCTION = "I restyle vintage pieces and share the looks.";
const WHY_MUSE = "I want to show real people wearing real clothes.";
const APPLICATIONS_PATH = "/api/muse-applications";
const MY_APPLICATION_PATH = `${APPLICATIONS_PATH}/me`;
const ELIGIBILITY_PATH = `${APPLICATIONS_PATH}/eligibility`;
const AUTOSAVE_WAIT_MS = 3000;
const OVERSIZED_PHOTO_BYTES = 6 * 1024 * 1024;
const SUBMIT_DELAY_MS = 300;

const updateUser = vi.fn();
const refresh = vi.fn();

const buildApplication = (
  status: MuseApplicationStatusValue,
  overrides: Partial<MuseApplication> = {},
): MuseApplication => ({
  id: "application-1",
  method: MUSE_APPLICATION_METHOD.SOCIAL_PROFILE,
  status,
  socialPlatform: "INSTAGRAM",
  socialHandle: "ava.styles",
  socialProfileUrl: "https://www.instagram.com/ava.styles/",
  introduction: INTRODUCTION,
  whyMuse: WHY_MUSE,
  styleInterests: ["minimal"],
  contentExperience: null,
  preferredChannel: null,
  termsVersion: "2026-12-04",
  marketingOptIn: false,
  submittedAt: "2026-12-01T00:00:00.000Z",
  decidedAt: null,
  decisionReason: null,
  moreInfoRequest: null,
  reapplyAllowedAt: null,
  images: [],
  ...overrides,
});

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

const buildOutfitPhotosOverrides = (
  overrides: Partial<MuseApplication> = {},
): Partial<MuseApplication> => ({
  method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
  socialPlatform: null,
  socialProfileUrl: null,
  images: [
    { id: "image-1", url: "https://cdn.test/1.jpg", sortOrder: 0 },
    { id: "image-2", url: "https://cdn.test/2.jpg", sortOrder: 1 },
    { id: "image-3", url: "https://cdn.test/3.jpg", sortOrder: 2 },
  ],
  ...overrides,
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
      <MuseApplicationPage applicant={APPLICANT} />
    </QueryClientProvider>,
  );
};

const buildPhoto = (name: string) => new File(["photo"], name, { type: "image/jpeg" });

const findPhotoInput = (): HTMLInputElement => {
  const photoInput = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!photoInput) throw new Error("The photo input is not on the page.");
  return photoInput;
};

const fillSharedAnswers = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Tell us about yourself"), INTRODUCTION);
  await user.type(screen.getByLabelText("Why do you want to be a muse?"), WHY_MUSE);
  await user.click(screen.getByRole("button", { name: "Minimal" }));
};

const fillSocialProfile = async (user: UserEvent) => {
  await user.type(screen.getByLabelText("Username or profile link"), "@ava.styles");
  await user.click(screen.getByRole("checkbox", { name: "My profile is public." }));
  await user.click(
    screen.getByRole("checkbox", { name: "It has fashion posts our team can look at." }),
  );
  await user.click(screen.getByRole("checkbox", { name: "This profile is mine." }));
};

const tickRequiredConsents = async (user: UserEvent) => {
  await user.click(screen.getByRole("checkbox", { name: "I accept the Outfiqe muse terms." }));
  await user.click(
    screen.getByRole("checkbox", { name: /Everything I've written in this application is true/ }),
  );
  await user.click(screen.getByRole("checkbox", { name: /I have the right to use the photos/ }));
  await user.click(screen.getByRole("checkbox", { name: /Outfiqe may review this application/ }));
};

const clickReview = (user: UserEvent) =>
  user.click(screen.getByRole("button", { name: "Review your application" }));

const completeSocialApplication = async (user: UserEvent) => {
  await screen.findByLabelText("Tell us about yourself");
  await fillSocialProfile(user);
  await fillSharedAnswers(user);
  await tickRequiredConsents(user);
};

const confirmWithdrawal = async (user: UserEvent) => {
  await screen.findByText("Withdraw your application?");
  const withdrawButtons = screen.getAllByRole("button", { name: "Withdraw application" });
  const confirmButton = withdrawButtons[withdrawButtons.length - 1];
  if (!confirmButton) throw new Error("The confirm button is not on the page.");
  await user.click(confirmButton);
};

const waitForUploadsToFinish = () =>
  waitFor(() => expect(screen.queryByText("Uploading")).not.toBeInTheDocument());

beforeEach(() => {
  window.localStorage.clear();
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
  vi.mocked(uploadImagesThroughPipeline).mockReset();
  vi.mocked(uploadImagesThroughPipeline).mockImplementation(async ([file]) => [
    { url: `https://cdn.test/${file?.name}`, imageAssetId: `asset-${file?.name}` },
  ]);
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});

describe("MuseApplicationPage status views", () => {
  it("shows the status card with the submitted date and profile while the application is in review", async () => {
    renderPage(buildInReviewState());

    expect(await screen.findByText("We're reviewing your application")).toBeInTheDocument();
    expect(screen.getByText(/Sent on 1 December 2026/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "https://www.instagram.com/ava.styles/" }),
    ).toHaveAttribute("target", "_blank");
    expect(
      screen.queryByRole("button", { name: "Review your application" }),
    ).not.toBeInTheDocument();
  });

  it("shows photo thumbnails for an outfit photos application under review", async () => {
    renderPage(
      buildInReviewState(buildOutfitPhotosOverrides(), MUSE_APPLICATION_STATUS.UNDER_REVIEW),
    );

    expect(await screen.findByText("Outfit photos (3)")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /Outfit photo/ })).toHaveLength(3);
  });

  it("shows the team's request and a prefilled form when more information is needed", async () => {
    renderPage(
      buildInReviewState(
        { moreInfoRequest: "Please link a profile with more posts." },
        MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED,
      ),
    );

    expect(await screen.findByText("Please link a profile with more posts.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tell us about yourself")).toHaveValue(INTRODUCTION);
    expect(screen.queryByRole("radio", { name: "Outfit photos" })).not.toBeInTheDocument();
    expect(screen.queryByText("Before you send it")).not.toBeInTheDocument();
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
    expect(
      screen.queryByRole("button", { name: "Review your application" }),
    ).not.toBeInTheDocument();
  });

  it("shows the form again, with the earlier reason, once a rejection's waiting period is over", async () => {
    renderPage({
      application: buildApplication(MUSE_APPLICATION_STATUS.REJECTED, {
        decisionReason: "Not enough posts.",
      }),
      canApply: true,
      cannotApplyReason: null,
    });

    expect(
      await screen.findByRole("button", { name: "Review your application" }),
    ).toBeInTheDocument();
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

  it("shows the form after a withdrawn application", async () => {
    renderPage({
      application: buildApplication(MUSE_APPLICATION_STATUS.WITHDRAWN),
      canApply: true,
      cannotApplyReason: null,
    });

    expect(
      await screen.findByRole("button", { name: "Review your application" }),
    ).toBeInTheDocument();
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
        <MuseApplicationPage applicant={APPLICANT} />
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

    expect(
      await screen.findByRole("button", { name: "Review your application" }),
    ).toBeInTheDocument();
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

describe("the application form", () => {
  it("shows who is applying instead of asking for a name and email", async () => {
    renderPage(FORM_STATE);

    expect(
      await screen.findByText("Applying as Ava Martinez (ava@outfiqe.test)"),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
  });

  it("keeps the shared answers when switching between the two ways to apply", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    await user.type(await screen.findByLabelText("Tell us about yourself"), INTRODUCTION);
    expect(screen.getByText("Your social profile")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Outfit photos" }));

    expect(screen.getByText("Your outfit photos")).toBeInTheDocument();
    expect(screen.queryByText("Your social profile")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Tell us about yourself")).toHaveValue(INTRODUCTION);
  });

  it("shows the profile link it resolved while typing a username", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);

    await user.type(await screen.findByLabelText("Username or profile link"), "@ava.styles");

    expect(
      screen.getByRole("link", { name: "https://www.instagram.com/ava.styles/" }),
    ).toBeInTheDocument();
  });

  it("rejects a profile that does not fit the platform", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);

    await user.type(await screen.findByLabelText("Username or profile link"), "not a profile!!");
    await clickReview(user);

    expect(
      await screen.findByText("That doesn't look like a valid username or link for this platform."),
    ).toBeInTheDocument();
  });

  it("requires each of the four consents and does not require the marketing one", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    await screen.findByLabelText("Tell us about yourself");
    await fillSocialProfile(user);
    await fillSharedAnswers(user);

    await clickReview(user);

    expect(await screen.findByText("Accept the muse terms to continue.")).toBeInTheDocument();
    expect(screen.getByText("Confirm that your answers are true to continue.")).toBeInTheDocument();
    expect(
      screen.getByText("Confirm you have the rights to your photos and content to continue."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Agree to the review of your application to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Check your application")).not.toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: /feature my approved content in its marketing/ }),
    ).not.toBeChecked();
  });

  it("opens the terms summary with a link to the full terms in a new tab", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);

    await user.click(await screen.findByRole("button", { name: "Read the muse terms" }));

    expect(await screen.findByText("Outfiqe muse terms")).toBeInTheDocument();
    const fullTermsLink = screen.getByRole("link", { name: "Read the full terms" });
    expect(fullTermsLink).toHaveAttribute("href", "/legal/creator-terms");
    expect(fullTermsLink).toHaveAttribute("target", "_blank");
  });

  it("goes to the review step with the marketing opt-in left off, and can go back to edit", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    await completeSocialApplication(user);

    await clickReview(user);

    expect(await screen.findByText("Check your application")).toBeInTheDocument();
    expect(screen.getByText("Not opted in.")).toBeInTheDocument();
    expect(screen.getByText(INTRODUCTION)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(await screen.findByLabelText("Tell us about yourself")).toHaveValue(INTRODUCTION);
  });

  it("sends the application and then shows the confirmation with the status card", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    await completeSocialApplication(user);
    await user.click(
      screen.getByRole("checkbox", { name: /feature my approved content in its marketing/ }),
    );
    await clickReview(user);

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    expect(
      await screen.findByText("Application sent. We'll email you once it's reviewed."),
    ).toBeInTheDocument();
    expect(screen.getByText("We're reviewing your application")).toBeInTheDocument();
    expect(submittedBody).toMatchObject({
      method: "SOCIAL_PROFILE",
      socialPlatform: "INSTAGRAM",
      socialProfile: "@ava.styles",
      introduction: INTRODUCTION,
      whyMuse: WHY_MUSE,
      styleInterests: ["minimal"],
      acceptsTerms: true,
      confirmsAccuracy: true,
      confirmsContentRights: true,
      consentsToReview: true,
      marketingOptIn: true,
    });
    expect(updateUser).toHaveBeenCalledWith({ creatorStatus: "PENDING" });
    expect(window.localStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("locks the submit button while the application is being sent", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    let submitCount = 0;
    mswServer.use(
      http.post(APPLICATIONS_PATH, async () => {
        submitCount += 1;
        await new Promise((resolve) => setTimeout(resolve, SUBMIT_DELAY_MS));
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    await completeSocialApplication(user);
    await clickReview(user);

    const submitButton = await screen.findByRole("button", { name: "Submit application" });
    await user.click(submitButton);
    await user.click(submitButton);

    await screen.findByText("We're reviewing your application");
    expect(submitCount).toBe(1);
  });

  it("shows the waiting-period date when the server says the applicant must wait", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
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
    await completeSocialApplication(user);
    await clickReview(user);

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    expect(await screen.findByText("You can apply again from 5 January 2027.")).toBeInTheDocument();
  });

  it("falls back to the status card when an application already exists", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    mswServer.use(
      http.post(APPLICATIONS_PATH, () => {
        currentState = buildInReviewState();
        return HttpResponse.json(
          { success: false, message: "Exists", code: "ACTIVE_APPLICATION_EXISTS" },
          { status: 409 },
        );
      }),
    );
    await completeSocialApplication(user);
    await clickReview(user);

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    expect(await screen.findByText("We're reviewing your application")).toBeInTheDocument();
  });

  it("returns to the form with a clear message when the server rejects a photo", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    mswServer.use(
      http.post(APPLICATIONS_PATH, () =>
        HttpResponse.json(
          { success: false, message: "Bad photo", code: "PHOTO_UNUSABLE" },
          { status: 422 },
        ),
      ),
    );
    await screen.findByLabelText("Tell us about yourself");
    await user.click(screen.getByRole("radio", { name: "Outfit photos" }));
    await fillSharedAnswers(user);
    await tickRequiredConsents(user);
    await user.upload(findPhotoInput(), [
      buildPhoto("a.jpg"),
      buildPhoto("b.jpg"),
      buildPhoto("c.jpg"),
    ]);
    await waitForUploadsToFinish();
    await clickReview(user);

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    expect(
      await screen.findByText(
        "One of your photos didn't upload properly. Remove it and add it again.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review your application" })).toBeInTheDocument();
  });
});

describe("outfit photos", () => {
  const openOutfitPhotos = async (user: UserEvent) => {
    renderPage(FORM_STATE);
    await screen.findByLabelText("Tell us about yourself");
    await user.click(screen.getByRole("radio", { name: "Outfit photos" }));
  };

  it("asks for at least three photos before moving on", async () => {
    const user = userEvent.setup();
    await openOutfitPhotos(user);
    await fillSharedAnswers(user);
    await tickRequiredConsents(user);
    await user.upload(findPhotoInput(), [buildPhoto("a.jpg"), buildPhoto("b.jpg")]);
    await waitForUploadsToFinish();

    await clickReview(user);

    expect(await screen.findByText("Add 3 to 5 photos.")).toBeInTheDocument();
    expect(screen.queryByText("Check your application")).not.toBeInTheDocument();

    await user.upload(findPhotoInput(), [buildPhoto("c.jpg")]);
    await waitForUploadsToFinish();
    await clickReview(user);

    expect(await screen.findByText("Check your application")).toBeInTheDocument();
  });

  it("sends only the asset ids of photos that uploaded", async () => {
    const user = userEvent.setup();
    await openOutfitPhotos(user);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    vi.mocked(uploadImagesThroughPipeline).mockRejectedValueOnce(new Error("network"));
    await fillSharedAnswers(user);
    await tickRequiredConsents(user);

    await user.upload(findPhotoInput(), [
      buildPhoto("broken.jpg"),
      buildPhoto("a.jpg"),
      buildPhoto("b.jpg"),
      buildPhoto("c.jpg"),
    ]);
    await screen.findByText("Upload failed");
    await user.click(screen.getByRole("button", { name: "Remove Outfit photo 1" }));
    await clickReview(user);
    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    await screen.findByText("We're reviewing your application");
    expect(submittedBody).toMatchObject({
      method: "OUTFIT_PHOTOS",
      imageAssetIds: ["asset-a.jpg", "asset-b.jpg", "asset-c.jpg"],
    });
  });

  it("marks a photo that failed to upload and lets the applicant retry it", async () => {
    const user = userEvent.setup();
    await openOutfitPhotos(user);
    vi.mocked(uploadImagesThroughPipeline).mockRejectedValueOnce(new Error("network"));

    await user.upload(findPhotoInput(), [buildPhoto("a.jpg")]);

    expect(await screen.findByText("Upload failed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(screen.queryByText("Upload failed")).not.toBeInTheDocument());
    expect(uploadImagesThroughPipeline).toHaveBeenCalledTimes(2);
  });

  it("lets the applicant remove a photo", async () => {
    const user = userEvent.setup();
    await openOutfitPhotos(user);
    await user.upload(findPhotoInput(), [buildPhoto("a.jpg"), buildPhoto("b.jpg")]);
    await waitFor(() => expect(screen.getByText(/2 of 5 added/)).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Remove Outfit photo 1" }));

    expect(screen.getByText(/1 of 5 added/)).toBeInTheDocument();
  });

  it("stops at five photos and says so when more are added", async () => {
    const user = userEvent.setup();
    await openOutfitPhotos(user);
    await user.upload(
      findPhotoInput(),
      ["a", "b", "c", "d", "e"].map((photoName) => buildPhoto(`${photoName}.jpg`)),
    );
    await waitFor(() => expect(screen.getByText(/5 of 5 added/)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Add photos" })).not.toBeInTheDocument();

    await user.upload(findPhotoInput(), [buildPhoto("f.jpg")]);

    expect(await screen.findByText("You can add up to 5 photos.")).toBeInTheDocument();
    expect(screen.getByText(/5 of 5 added/)).toBeInTheDocument();
  });

  it("refuses files that are not JPG, PNG or WebP, or are too big", async () => {
    const user = userEvent.setup({ applyAccept: false });
    await openOutfitPhotos(user);
    const oversizedPhoto = buildPhoto("huge.jpg");
    Object.defineProperty(oversizedPhoto, "size", { value: OVERSIZED_PHOTO_BYTES });

    await user.upload(findPhotoInput(), [
      new File(["x"], "doc.pdf", { type: "application/pdf" }),
      oversizedPhoto,
    ]);

    expect(await screen.findByText("doc.pdf isn't a JPG, PNG or WebP photo.")).toBeInTheDocument();
    expect(screen.getByText("huge.jpg is bigger than 5 MB.")).toBeInTheDocument();
    expect(uploadImagesThroughPipeline).not.toHaveBeenCalled();
  });

  it("blocks adding the same file twice", async () => {
    const user = userEvent.setup();
    await openOutfitPhotos(user);
    const samePhoto = buildPhoto("a.jpg");
    await user.upload(findPhotoInput(), [samePhoto]);
    await waitFor(() => expect(screen.getByText(/1 of 5 added/)).toBeInTheDocument());

    await user.upload(findPhotoInput(), [samePhoto]);

    expect(await screen.findByText("a.jpg is already added.")).toBeInTheDocument();
    expect(uploadImagesThroughPipeline).toHaveBeenCalledTimes(1);
  });
});

describe("changing an application the team asked about", () => {
  it("sends the answers without consents or the method, then shows the status card", async () => {
    const user = userEvent.setup();
    renderPage(
      buildInReviewState(
        { moreInfoRequest: "Tell us more about your style." },
        MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED,
      ),
    );
    let patchedBody: Record<string, unknown> = {};
    mswServer.use(
      http.patch(MY_APPLICATION_PATH, async ({ request }) => {
        patchedBody = await readJsonBody(request);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );
    const introductionField = await screen.findByLabelText("Tell us about yourself");
    await user.clear(introductionField);
    await user.type(introductionField, EDITED_INTRODUCTION);

    await clickReview(user);
    await user.click(await screen.findByRole("button", { name: "Send updated application" }));

    expect(
      await screen.findByText("Application sent. We'll email you once it's reviewed."),
    ).toBeInTheDocument();
    expect(patchedBody).toMatchObject({
      introduction: EDITED_INTRODUCTION,
      socialPlatform: "INSTAGRAM",
      profileIsPublic: true,
    });
    expect(patchedBody).not.toHaveProperty("acceptsTerms");
    expect(patchedBody).not.toHaveProperty("method");
  });

  it("keeps the current photos unless the applicant replaces them", async () => {
    const user = userEvent.setup();
    renderPage(
      buildInReviewState(
        buildOutfitPhotosOverrides({ moreInfoRequest: "The photos are too dark." }),
        MUSE_APPLICATION_STATUS.MORE_INFO_REQUIRED,
      ),
    );
    let patchedBody: Record<string, unknown> = {};
    mswServer.use(
      http.patch(MY_APPLICATION_PATH, async ({ request }) => {
        patchedBody = await readJsonBody(request);
        return envelope(buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW));
      }),
    );

    expect(await screen.findAllByRole("img", { name: /Your submitted photo/ })).toHaveLength(3);
    await clickReview(user);
    await user.click(await screen.findByRole("button", { name: "Send updated application" }));

    await screen.findByText("We're reviewing your application");
    expect(patchedBody).not.toHaveProperty("imageAssetIds");
  });
});

describe("the draft", () => {
  it("saves answers but not consents as the applicant types", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE);
    await user.type(await screen.findByLabelText("Tell us about yourself"), INTRODUCTION);
    await user.click(screen.getByRole("checkbox", { name: "I accept the Outfiqe muse terms." }));

    await waitFor(() => expect(window.localStorage.getItem(DRAFT_STORAGE_KEY)).not.toBeNull(), {
      timeout: AUTOSAVE_WAIT_MS,
    });
    const storedDraft = window.localStorage.getItem(DRAFT_STORAGE_KEY) ?? "";
    expect(storedDraft).toContain(INTRODUCTION);
    expect(storedDraft).not.toContain("acceptsTerms");
  });

  it("restores a saved draft and lets the applicant clear it", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        method: "SOCIAL_PROFILE",
        socialPlatform: "TIKTOK",
        socialProfile: "@ava",
        introduction: INTRODUCTION,
        whyMuse: "",
        styleInterests: ["boho"],
        contentExperience: "",
        preferredChannel: "",
        photos: [],
      }),
    );
    renderPage(FORM_STATE);

    expect(await screen.findByLabelText("Tell us about yourself")).toHaveValue(INTRODUCTION);
    expect(screen.getByLabelText("Platform")).toHaveValue("TIKTOK");
    expect(screen.getByRole("button", { name: "Boho" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/We restored the answers you started earlier/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear draft" }));

    expect(screen.getByLabelText("Tell us about yourself")).toHaveValue("");
    expect(screen.queryByText(/We restored the answers/)).not.toBeInTheDocument();
    await waitFor(() => expect(window.localStorage.getItem(DRAFT_STORAGE_KEY)).toBeNull());
  });

  it("restores uploaded photos from a draft", async () => {
    window.localStorage.setItem(
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        method: "OUTFIT_PHOTOS",
        socialPlatform: "INSTAGRAM",
        socialProfile: "",
        introduction: "",
        whyMuse: "",
        styleInterests: [],
        contentExperience: "",
        preferredChannel: "",
        photos: [{ assetId: "asset-1", url: "https://cdn.test/1.jpg" }],
      }),
    );
    renderPage(FORM_STATE);

    expect(await screen.findByRole("img", { name: "Outfit photo 1" })).toBeInTheDocument();
    expect(screen.getByText(/1 of 5 added/)).toBeInTheDocument();
  });

  it("starts with an empty form when the stored draft is corrupt", async () => {
    window.localStorage.setItem(DRAFT_STORAGE_KEY, "{not json");
    renderPage(FORM_STATE);

    expect(await screen.findByLabelText("Tell us about yourself")).toHaveValue("");
    expect(screen.queryByText(/We restored the answers/)).not.toBeInTheDocument();
  });

  it("keeps one person's draft away from another", async () => {
    window.localStorage.setItem(
      `${MUSE_DRAFT_STORAGE_KEY_PREFIX}someone-else`,
      JSON.stringify({ version: 1, introduction: "not mine" }),
    );
    renderPage(FORM_STATE);

    expect(await screen.findByLabelText("Tell us about yourself")).toHaveValue("");
  });
});

describe("MuseApplicationPage apply gating", () => {
  it("shows the path to muse and no form when the member has not reached the requirements", async () => {
    renderPage(FORM_STATE, CLOSED);

    expect(await screen.findByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
    expect(
      screen.getByText(/application opens as soon as you reach the requirements/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Tell us about yourself")).not.toBeInTheDocument();
    expect(screen.queryByText(/invited to apply/)).not.toBeInTheDocument();
  });

  it("opens the form with only the Outfiqe profile method and an optional social link when eligible", async () => {
    renderPage(FORM_STATE, ELIGIBLE_ONLY);

    expect(await screen.findByLabelText("Tell us about yourself")).toBeInTheDocument();
    expect(screen.getByText(/reached the requirements, so you can apply now/)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText("Your social profile (optional)")).toBeInTheDocument();
    expect(screen.queryByText("Photos")).not.toBeInTheDocument();
    expect(screen.queryByText(/invited to apply/)).not.toBeInTheDocument();
  });

  it("submits an Outfiqe profile application without photos or a social profile", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(
          buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW, {
            method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
            socialPlatform: null,
            socialProfileUrl: null,
          }),
        );
      }),
    );
    await screen.findByLabelText("Tell us about yourself");
    await fillSharedAnswers(user);
    await tickRequiredConsents(user);
    await clickReview(user);
    expect(await screen.findByText("Your Outfiqe profile and looks")).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    expect(
      await screen.findByText("Applied with your Outfiqe profile and looks."),
    ).toBeInTheDocument();
    expect(submittedBody).toMatchObject({ method: MUSE_APPLICATION_METHOD.ON_PLATFORM });
    expect(submittedBody).not.toHaveProperty("socialProfile");
    expect(submittedBody).not.toHaveProperty("imageAssetIds");
  });

  it("includes the social profile in an Outfiqe profile application when one is added", async () => {
    const user = userEvent.setup();
    renderPage(FORM_STATE, ELIGIBLE_ONLY);
    let submittedBody: Record<string, unknown> = {};
    mswServer.use(
      http.post(APPLICATIONS_PATH, async ({ request }) => {
        submittedBody = await readJsonBody(request);
        return envelope(
          buildApplication(MUSE_APPLICATION_STATUS.PENDING_REVIEW, {
            method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
          }),
        );
      }),
    );
    await screen.findByLabelText("Tell us about yourself");
    await fillSocialProfile(user);
    await fillSharedAnswers(user);
    await tickRequiredConsents(user);
    await clickReview(user);

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    await screen.findByText("We're reviewing your application");
    expect(submittedBody).toMatchObject({
      method: MUSE_APPLICATION_METHOD.ON_PLATFORM,
      socialProfile: "@ava.styles",
      ownsProfile: true,
    });
  });

  it("shows the invitation, its expiry and the profile and photo methods for an invited member who has not qualified", async () => {
    renderPage(FORM_STATE, INVITED_ONLY);

    expect(await screen.findByText("You've been invited to apply.")).toBeInTheDocument();
    expect(screen.getByText("This invitation is open until 20 January 2027.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Social profile" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Outfit photos" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Outfiqe profile" })).not.toBeInTheDocument();
  });

  it("offers every method to a member who is eligible and invited", async () => {
    renderPage(FORM_STATE, buildEligibility());

    expect(await screen.findByText("You've been invited to apply.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Outfiqe profile" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Social profile" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Outfit photos" })).toBeInTheDocument();
  });

  it("tells a member who is already a muse instead of showing the form", async () => {
    renderPage(FORM_STATE, buildEligibility({ isAlreadyMuse: true }));

    expect(await screen.findByText("You're already a muse")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tell us about yourself")).not.toBeInTheDocument();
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
    await screen.findByLabelText("Tell us about yourself");
    await fillSharedAnswers(user);
    await tickRequiredConsents(user);
    await clickReview(user);

    await user.click(await screen.findByRole("button", { name: "Submit application" }));

    expect(await screen.findByRole("heading", { name: "Your path to muse" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Tell us about yourself")).not.toBeInTheDocument();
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

    expect(await screen.findByLabelText("Tell us about yourself")).toBeInTheDocument();
  });
});
