import { Toaster } from "@outfiqe/design-system";
import { MUSE_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { MuseApplicationDetailPage } from "./MuseApplicationDetailPage";

const APPLICATION_URL = "http://localhost:3000/api/muse-applications/app-1";
const MS_PER_DAY = 86_400_000;
const VALID_MESSAGE = "Please add a clearer photo of your full outfit.";

const okJson = (data: unknown, status = 200) =>
  HttpResponse.json({ success: true, message: "ok", data }, { status });

const conflictJson = (code: string) =>
  HttpResponse.json({ success: false, message: "Conflict.", code }, { status: 409 });

const STAFF = { id: "staff-1", name: "Rina Staff" };

const detail = (overrides: Record<string, unknown> = {}) => ({
  id: "app-1",
  status: "PENDING_REVIEW",
  method: "SOCIAL_PROFILE",
  applicant: {
    id: "user-1",
    name: "Sita Rai",
    handle: "sita",
    avatarUrl: null,
    email: "sita@outfiqe.test",
    createdAt: "2026-10-01T10:00:00.000Z",
    emailVerified: true,
  },
  introduction: "I style thrifted looks around Kathmandu.",
  whyMuse: "I want to show real outfits to real people.",
  styleInterests: ["streetwear", "thrift-vintage"],
  contentExperience: "Two years on Instagram.",
  preferredChannel: null,
  socialProfile: {
    platform: "INSTAGRAM",
    handle: "sita.styles",
    profileUrl: "https://www.instagram.com/sita.styles/",
  },
  images: [],
  consents: {
    termsVersion: "2026-12-04",
    termsAcceptedAt: "2026-12-01T10:00:00.000Z",
    consentAccuracyAt: "2026-12-01T10:00:00.000Z",
    consentContentRightsAt: "2026-12-01T10:00:00.000Z",
    consentReviewProcessingAt: "2026-12-01T10:00:00.000Z",
    marketingOptIn: true,
    marketingOptInAt: "2026-12-01T10:00:00.000Z",
  },
  submittedAt: "2026-12-01T10:00:00.000Z",
  decidedAt: null,
  decidedBy: null,
  decisionReason: null,
  moreInfoRequest: null,
  reapplyAllowedAt: null,
  events: [
    {
      id: "event-1",
      fromStatus: null,
      toStatus: "PENDING_REVIEW",
      note: null,
      createdAt: "2026-12-01T10:00:00.000Z",
      actor: null,
    },
  ],
  notes: [],
  previousApplications: [],
  reusedPhotos: [],
  ...overrides,
});

const photoDetail = (overrides: Record<string, unknown> = {}) =>
  detail({
    method: "OUTFIT_PHOTOS",
    socialProfile: null,
    images: [
      { id: "image-1", url: "https://cdn.outfiqe.test/1.jpg", sortOrder: 0 },
      { id: "image-2", url: "https://cdn.outfiqe.test/2.jpg", sortOrder: 1 },
      { id: "image-3", url: "https://cdn.outfiqe.test/3.jpg", sortOrder: 2 },
    ],
    ...overrides,
  });

const daysAgoIso = (days: number): string => new Date(Date.now() - days * MS_PER_DAY).toISOString();

const serveDetail = (application: Record<string, unknown>) =>
  mswServer.use(http.get(APPLICATION_URL, () => okJson(application)));

const renderPage = () =>
  renderWithRouter(
    <>
      <MuseApplicationDetailPage applicationId="app-1" />
      <Toaster />
    </>,
    { path: "/creators/app-1" },
  );

describe("MuseApplicationDetailPage", () => {
  it("shows the applicant, their answers, consents and history", async () => {
    serveDetail(
      detail({
        previousApplications: [
          {
            id: "app-0",
            status: "REJECTED",
            submittedAt: "2026-09-01T10:00:00.000Z",
            decidedAt: "2026-09-05T10:00:00.000Z",
          },
        ],
        notes: [
          {
            id: "note-1",
            body: "Looks genuine.",
            createdAt: "2026-12-02T10:00:00.000Z",
            author: STAFF,
          },
        ],
        events: [
          {
            id: "event-1",
            fromStatus: null,
            toStatus: "PENDING_REVIEW",
            note: null,
            createdAt: "2026-12-01T10:00:00.000Z",
            actor: null,
          },
          {
            id: "event-2",
            fromStatus: "PENDING_REVIEW",
            toStatus: "UNDER_REVIEW",
            note: null,
            createdAt: "2026-12-02T10:00:00.000Z",
            actor: STAFF,
          },
        ],
      }),
    );
    renderPage();

    expect(await screen.findByRole("heading", { name: "Sita Rai" })).toBeInTheDocument();
    expect(screen.getByText(/sita@outfiqe\.test/)).toBeInTheDocument();
    expect(screen.getByText("Email verified")).toBeInTheDocument();
    expect(screen.getByText("I style thrifted looks around Kathmandu.")).toBeInTheDocument();
    expect(screen.getByText("I want to show real outfits to real people.")).toBeInTheDocument();
    expect(screen.getByText("Streetwear")).toBeInTheDocument();
    expect(screen.getByText("Thrift and vintage")).toBeInTheDocument();
    expect(screen.getByText("Two years on Instagram.")).toBeInTheDocument();
    expect(screen.getByText("2026-12-04")).toBeInTheDocument();
    expect(screen.getByText(/Yes, /)).toBeInTheDocument();
    expect(screen.getByText("Only staff can see notes.")).toBeInTheDocument();
    expect(screen.getByText("Looks genuine.")).toBeInTheDocument();
    expect(screen.getByText(/Pending review → Under review/)).toBeInTheDocument();
    expect(screen.getByText(/· Applicant ·/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Rejected · submitted/ })).toHaveAttribute(
      "href",
      "/creators/app-0",
    );
  });

  it("shows the social profile with a safe external link", async () => {
    serveDetail(detail());
    renderPage();

    expect(await screen.findByText("https://www.instagram.com/sita.styles/")).toBeInTheDocument();
    const profileLink = screen.getByRole("link", { name: "Open profile" });
    expect(profileLink).toHaveAttribute("href", "https://www.instagram.com/sita.styles/");
    expect(profileLink).toHaveAttribute("target", "_blank");
    expect(profileLink).toHaveAttribute("rel", "noopener noreferrer nofollow");
  });

  it("does not link a profile that is not https", async () => {
    serveDetail(
      detail({
        socialProfile: {
          platform: "OTHER",
          handle: "sita",
          profileUrl: "javascript:alert(1)",
        },
      }),
    );
    renderPage();

    expect(await screen.findByText("javascript:alert(1)")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open profile" })).not.toBeInTheDocument();
  });

  it("shows photos, enlarges one and warns about a reused photo", async () => {
    serveDetail(
      photoDetail({
        reusedPhotos: [
          {
            imageId: "image-2",
            otherApplications: [{ id: "app-9", applicantName: "Maya Tamang", status: "APPROVED" }],
          },
        ],
      }),
    );
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findAllByRole("img", { name: /^Photo \d from Sita Rai$/ })).toHaveLength(3);
    expect(screen.queryByRole("link", { name: "Open profile" })).not.toBeInTheDocument();
    expect(screen.getByText("Also used in")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Maya Tamang/ })).toHaveAttribute(
      "href",
      "/creators/app-9",
    );

    await user.click(screen.getByRole("button", { name: "Enlarge Photo 1 from Sita Rai" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("img", { name: /enlarged/ })).toHaveAttribute(
      "src",
      "https://cdn.outfiqe.test/1.jpg",
    );
  });

  it("shows the decision details when there are some", async () => {
    serveDetail(
      detail({
        status: "REJECTED",
        decidedAt: daysAgoIso(30),
        decidedBy: STAFF,
        decisionReason: "Profile has no fashion content.",
        reapplyAllowedAt: "2027-01-05T10:00:00.000Z",
      }),
    );
    renderPage();

    expect(await screen.findByText("Profile has no fashion content.")).toBeInTheDocument();
    expect(screen.getByText(/by Rina Staff/)).toBeInTheDocument();
    expect(screen.getByText("Can apply again from")).toBeInTheDocument();
  });

  it("offers start review, approve, reject and request info on a pending application", async () => {
    serveDetail(detail());
    renderPage();

    for (const name of ["Start review", "Approve", "Reject", "Request more info"]) {
      expect(await screen.findByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "Reopen application" })).not.toBeInTheDocument();
  });

  it("starts the review and shows the new status", async () => {
    serveDetail(detail());
    mswServer.use(
      http.post(`${APPLICATION_URL}/start-review`, () =>
        okJson(detail({ status: "UNDER_REVIEW" })),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Start review" }));

    expect(await screen.findByText("Review started.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Start review" })).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Under review", { selector: "span" })).toBeInTheDocument();
  });

  it("asks before approving and approves on confirm", async () => {
    let approveCalls = 0;
    serveDetail(detail({ status: "UNDER_REVIEW" }));
    mswServer.use(
      http.post(`${APPLICATION_URL}/approve`, () => {
        approveCalls += 1;
        return okJson(detail({ status: "APPROVED", decidedAt: new Date().toISOString() }));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        "Approve Sita Rai as a muse? They'll get an email and can start posting.",
      ),
    ).toBeInTheDocument();
    expect(approveCalls).toBe(0);
    await user.click(within(dialog).getByRole("button", { name: "Approve" }));

    expect(await screen.findByText("Muse approved.")).toBeInTheDocument();
    expect(approveCalls).toBe(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  });

  it("requires a long enough reason to reject and sends it", async () => {
    let rejectBody: unknown;
    serveDetail(detail());
    mswServer.use(
      http.post(`${APPLICATION_URL}/reject`, async ({ request }) => {
        rejectBody = await request.json();
        return okJson(detail({ status: "REJECTED", decidedAt: new Date().toISOString() }));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Reject" }));
    const dialog = await screen.findByRole("dialog", { name: "Reject this application" });
    expect(
      within(dialog).getByText(
        "The applicant sees this reason. They can apply again after 30 days.",
      ),
    ).toBeInTheDocument();

    await user.type(within(dialog).getByRole("textbox"), "too short");
    await user.click(within(dialog).getByRole("button", { name: "Reject application" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Write at least 10 characters.",
    );
    expect(rejectBody).toBeUndefined();
    expect(within(dialog).getByText("9/500")).toBeInTheDocument();

    await user.clear(within(dialog).getByRole("textbox"));
    await user.type(within(dialog).getByRole("textbox"), "Profile has no fashion content.");
    await user.click(within(dialog).getByRole("button", { name: "Reject application" }));

    await waitFor(() => expect(rejectBody).toEqual({ reason: "Profile has no fashion content." }));
    expect(await screen.findByText("Application rejected.")).toBeInTheDocument();
  });

  it("requires a message to request more information and sends it", async () => {
    let requestBody: unknown;
    serveDetail(detail());
    mswServer.use(
      http.post(`${APPLICATION_URL}/request-info`, async ({ request }) => {
        requestBody = await request.json();
        return okJson(detail({ status: "MORE_INFO_REQUIRED", moreInfoRequest: VALID_MESSAGE }));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Request more info" }));
    const dialog = await screen.findByRole("dialog", { name: "Request more information" });
    expect(
      within(dialog).getByText("The applicant sees this message and can update their application."),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Send request" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
    expect(requestBody).toBeUndefined();

    await user.type(within(dialog).getByRole("textbox"), VALID_MESSAGE);
    await user.click(within(dialog).getByRole("button", { name: "Send request" }));

    await waitFor(() => expect(requestBody).toEqual({ message: VALID_MESSAGE }));
    expect(
      await screen.findByText("Asked the applicant for more information."),
    ).toBeInTheDocument();
    expect(await screen.findByText(VALID_MESSAGE)).toBeInTheDocument();
  });

  it("only lets staff reject while waiting on the applicant", async () => {
    serveDetail(detail({ status: "MORE_INFO_REQUIRED", moreInfoRequest: VALID_MESSAGE }));
    renderPage();

    expect(await screen.findByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Request more info" })).not.toBeInTheDocument();
  });

  it("offers no actions on approved or withdrawn applications", async () => {
    serveDetail(detail({ status: "APPROVED", decidedAt: daysAgoIso(1) }));
    renderPage();

    expect(await screen.findByRole("heading", { name: "Sita Rai" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reopen application" })).not.toBeInTheDocument();
  });

  it("reopens a recent rejection after confirming", async () => {
    let reopenCalls = 0;
    serveDetail(detail({ status: "REJECTED", decidedAt: daysAgoIso(1) }));
    mswServer.use(
      http.post(`${APPLICATION_URL}/reopen`, () => {
        reopenCalls += 1;
        return okJson(detail({ status: "PENDING_REVIEW" }));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Reopen application" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/undoes a rejection made by mistake/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Reopen" }));

    expect(await screen.findByText("Application reopened.")).toBeInTheDocument();
    expect(reopenCalls).toBe(1);
  });

  it("hides reopen once the reopen window has passed", async () => {
    serveDetail(detail({ status: "REJECTED", decidedAt: daysAgoIso(MUSE_REOPEN_WINDOW_DAYS + 1) }));
    renderPage();

    expect(await screen.findByRole("heading", { name: "Sita Rai" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reopen application" })).not.toBeInTheDocument();
  });

  it("tells staff someone else got there first and refreshes the application", async () => {
    let fetchCount = 0;
    mswServer.use(
      http.get(APPLICATION_URL, () => {
        fetchCount += 1;
        return okJson(
          fetchCount === 1
            ? detail({ status: "UNDER_REVIEW" })
            : detail({ status: "APPROVED", decidedAt: new Date().toISOString() }),
        );
      }),
      http.post(`${APPLICATION_URL}/approve`, () => conflictJson("APPLICATION_ALREADY_DECIDED")),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Approve" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Approve" }));

    expect(
      await screen.findByText("Someone else already updated this application."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument(),
    );
    expect(fetchCount).toBe(2);
  });

  it("shows the server message for other failures", async () => {
    serveDetail(detail({ status: "REJECTED", decidedAt: daysAgoIso(1) }));
    mswServer.use(
      http.post(`${APPLICATION_URL}/reopen`, () =>
        HttpResponse.json(
          {
            success: false,
            message: "A rejection can only be reopened shortly after.",
            code: "REOPEN_WINDOW_CLOSED",
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Reopen application" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Reopen" }),
    );

    expect(
      await screen.findByText("A rejection can only be reopened shortly after."),
    ).toBeInTheDocument();
  });

  it("adds an internal note", async () => {
    let noteBody: unknown;
    serveDetail(detail());
    mswServer.use(
      http.post(`${APPLICATION_URL}/notes`, async ({ request }) => {
        noteBody = await request.json();
        return okJson(
          {
            id: "note-9",
            body: "Checked the profile.",
            createdAt: new Date().toISOString(),
            author: STAFF,
          },
          201,
        );
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Add note" }));
    expect(await screen.findByText("Write a note before adding it.")).toBeInTheDocument();
    expect(noteBody).toBeUndefined();

    await user.type(screen.getByRole("textbox", { name: "Add a note" }), "Checked the profile.");
    await user.click(screen.getByRole("button", { name: "Add note" }));

    await waitFor(() => expect(noteBody).toEqual({ body: "Checked the profile." }));
    expect(await screen.findByText("Note added.")).toBeInTheDocument();
    expect(screen.getByText("Checked the profile.", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Add a note" })).toHaveValue("");
  });

  it("lets read-only staff read everything but not act or add notes", async () => {
    grantOnlyPlatformPermissions("platform:creators:read");
    serveDetail(detail());
    renderPage();

    expect(await screen.findByRole("heading", { name: "Sita Rai" })).toBeInTheDocument();
    expect(screen.getByText("Only staff can see notes.")).toBeInTheDocument();
    for (const name of ["Start review", "Approve", "Reject", "Request more info", "Add note"]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("shows an error with a retry when the application can't load", async () => {
    let shouldFail = true;
    mswServer.use(
      http.get(APPLICATION_URL, () =>
        shouldFail
          ? HttpResponse.json(
              {
                success: false,
                message: "Muse application not found.",
                code: "APPLICATION_NOT_FOUND",
              },
              { status: 404 },
            )
          : okJson(detail()),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    const retryButton = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByText("Muse application not found.")).toBeInTheDocument();
    shouldFail = false;
    await user.click(retryButton);

    expect(await screen.findByRole("heading", { name: "Sita Rai" })).toBeInTheDocument();
  });

  describe("eligibility at submission", () => {
    const criteria = (overrides: Record<string, unknown> = {}) => ({
      followers: { current: 12, required: 10, met: true },
      qualifiedViews: { current: 40, required: 100, windowDays: 30, met: false },
      accountAge: { currentDays: 90, requiredDays: 14, met: true },
      activeWeeks: { current: 3, required: 2, windowWeeks: 4, met: true },
      cleanRecord: { met: true, restrictedUntil: null, lastViolationAt: null },
      ...overrides,
    });

    const snapshot = (invite: Record<string, unknown> | null = null) => ({
      capturedAt: "2026-12-01T10:00:00.000Z",
      eligibility: { isEligible: false, isInvited: invite !== null, criteria: criteria() },
      signals: {
        totalLooks: 7,
        looksHeldForReview: 1,
        looksSuppressed: 2,
        openReports: 3,
        upheldReports: 4,
        duplicateImageReports: 5,
        accountCreatedAt: "2026-09-01T10:00:00.000Z",
        invite,
      },
    });

    it("shows each criterion with a Met or Not met badge and the reviewer signals", async () => {
      serveDetail(detail({ eligibilitySnapshot: snapshot() }));
      renderPage();

      const section = (
        await screen.findByRole("heading", { name: "Eligibility at submission" })
      ).closest("section")!;
      const viewsRow = within(section).getByRole("row", { name: /Qualified views/ });
      expect(within(viewsRow).getByText("40")).toBeInTheDocument();
      expect(within(viewsRow).getByText("100")).toBeInTheDocument();
      expect(within(viewsRow).getByText("Not met")).toBeInTheDocument();
      const followersRow = within(section).getByRole("row", { name: /Followers/ });
      expect(within(followersRow).getByText("Met")).toBeInTheDocument();
      expect(within(section).getByText("Looks posted").nextSibling).toHaveTextContent("7");
      expect(within(section).getByText("Duplicate-photo reports").nextSibling).toHaveTextContent(
        "5",
      );
      expect(within(section).getByText("Invited by").nextSibling).toHaveTextContent("Not invited");
    });

    it("names who invited the applicant and shows the invite note", async () => {
      serveDetail(
        detail({
          eligibilitySnapshot: snapshot({
            invitedBy: STAFF,
            note: "Great street style.",
            invitedAt: "2026-11-20T10:00:00.000Z",
          }),
        }),
      );
      renderPage();

      expect(await screen.findByText(/Rina Staff on/)).toBeInTheDocument();
      expect(screen.getByText("Invite note: Great street style.")).toBeInTheDocument();
    });

    it("explains when the application has no snapshot", async () => {
      serveDetail(detail({ eligibilitySnapshot: null }));
      renderPage();

      expect(
        await screen.findByText("No eligibility snapshot (submitted before eligibility checks)."),
      ).toBeInTheDocument();
    });

    it("treats a malformed snapshot as missing instead of failing the page", async () => {
      serveDetail(detail({ eligibilitySnapshot: { capturedAt: 5 } }));
      renderPage();

      expect(
        await screen.findByText("No eligibility snapshot (submitted before eligibility checks)."),
      ).toBeInTheDocument();
    });
  });

  describe("on-platform application", () => {
    it("labels the method, links the Outfiqe profile and shows no photo section", async () => {
      serveDetail(detail({ method: "ON_PLATFORM", socialProfile: null }));
      renderPage();

      expect(await screen.findByRole("heading", { name: "Outfiqe profile" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /Open @sita/ })).toHaveAttribute(
        "href",
        `${import.meta.env.VITE_WEB_URL ?? "http://localhost:3000"}/creator/sita`,
      );
      expect(screen.queryByText(/photos/i)).not.toBeInTheDocument();
      expect(screen.queryByText("Social profile")).not.toBeInTheDocument();
    });

    it("shows only the optional note instead of the retired questions", async () => {
      serveDetail(
        detail({
          method: "ON_PLATFORM",
          socialProfile: null,
          introduction: "Happy to talk about my looks.",
          whyMuse: "",
          styleInterests: [],
        }),
      );
      renderPage();

      expect(await screen.findByText("Note from the applicant")).toBeInTheDocument();
      expect(screen.getByText("Happy to talk about my looks.")).toBeInTheDocument();
      expect(screen.queryByText("Why they want to be a muse")).not.toBeInTheDocument();
    });

    it("says so when the applicant left no note", async () => {
      serveDetail(
        detail({
          method: "ON_PLATFORM",
          socialProfile: null,
          introduction: "",
          whyMuse: "",
          styleInterests: [],
        }),
      );
      renderPage();

      expect(await screen.findByText("No note")).toBeInTheDocument();
    });
  });
});
