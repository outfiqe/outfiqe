import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandTagReviewsPage } from "./BrandTagReviewsPage";

const TAG_REVIEWS_URL = `${API_BASE}/tag-reviews`;
const PERMISSION_KEYS = ["tag_reviews:manage"];

const tagReview = (overrides: Record<string, unknown> = {}) => ({
  id: "t-1",
  lookId: "l-1",
  lookImageUrl: "https://cdn.example/look.jpg",
  submittedAt: "2026-12-01T00:00:00.000Z",
  reviewedAt: null,
  reviewStatus: "PENDING",
  approvalSource: null,
  rejectionReason: null,
  rejectionNote: null,
  taggedAs: "MUSE",
  sizeWorn: "M",
  isVerifiedBuyer: true,
  isTrustedCreator: false,
  creator: { id: "c-1", name: "Asha", handle: "asha" },
  product: { id: "p-1", name: "Linen shirt" },
  ...overrides,
});

const pendingCounts = (pendingCount: number) => ({
  pendingCount,
  pendingByTaggedAs: { MEMBER: 0, MUSE: pendingCount },
});

const serveQueue = (items: unknown[], nextCursor: string | null = null) =>
  mswServer.use(
    http.get(TAG_REVIEWS_URL, () => respondWithData({ items, nextCursor })),
    http.get(`${TAG_REVIEWS_URL}/pending-count`, () =>
      respondWithData(pendingCounts(items.length)),
    ),
  );

const renderTagReviews = () =>
  renderWithRouter(<BrandTagReviewsPage />, { path: "/brand/tag-reviews" });

describe("BrandTagReviewsPage", () => {
  it("lists the tags waiting for review", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview()]);
    renderTagReviews();

    expect(await screen.findByText("Linen shirt")).toBeInTheDocument();
    expect(screen.getByText(/· size M/)).toBeInTheDocument();
    expect(screen.getByText("Bought this on Outfiqe")).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "Waiting (1)" })).toBeInTheDocument();
  });

  it("shows a loading state while the queue loads", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(http.get(TAG_REVIEWS_URL, () => delay("infinite")));
    renderTagReviews();

    expect(await screen.findByRole("status", { name: "Loading tags" })).toBeInTheDocument();
  });

  it("shows an empty line when nothing is waiting", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([]);
    renderTagReviews();

    expect(await screen.findByText(/No tags waiting for review/)).toBeInTheDocument();
  });

  it("shows an error banner when the queue fails", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(TAG_REVIEWS_URL, () =>
        HttpResponse.json({ success: false, message: "Reviews are down." }, { status: 500 }),
      ),
      http.get(`${TAG_REVIEWS_URL}/pending-count`, () => respondWithData(pendingCounts(0))),
    );
    renderTagReviews();

    expect(await screen.findByText("Reviews are down.")).toBeInTheDocument();
  });

  it("asks for the other status when a tab is chosen", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    const requestedStatuses: (string | null)[] = [];
    mswServer.use(
      http.get(TAG_REVIEWS_URL, ({ request }) => {
        requestedStatuses.push(new URL(request.url).searchParams.get("status"));
        return respondWithData({ items: [], nextCursor: null });
      }),
      http.get(`${TAG_REVIEWS_URL}/pending-count`, () => respondWithData(pendingCounts(0))),
    );
    renderTagReviews();

    await userEvent.click(await screen.findByRole("tab", { name: "Declined" }));

    expect(await screen.findByText("You haven't declined any tags.")).toBeInTheDocument();
    expect(requestedStatuses).toEqual(["PENDING", "REJECTED"]);
  });

  it("narrows the queue to one kind of tag author and names it when empty", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    const requestedAuthors: (string | null)[] = [];
    mswServer.use(
      http.get(TAG_REVIEWS_URL, ({ request }) => {
        requestedAuthors.push(new URL(request.url).searchParams.get("taggedAs"));
        return respondWithData({ items: [], nextCursor: null });
      }),
      http.get(`${TAG_REVIEWS_URL}/pending-count`, () => respondWithData(pendingCounts(3))),
    );
    renderTagReviews();

    await userEvent.click(await screen.findByRole("button", { name: /Tagged by/ }));
    await userEvent.click(await screen.findByRole("radio", { name: "Members (0)" }));

    expect(await screen.findByText("No member tags waiting for review.")).toBeInTheDocument();
    expect(requestedAuthors).toEqual([null, "MEMBER"]);
  });

  it("opens the creator and the look on the main site", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview()]);
    renderTagReviews();

    expect(await screen.findByRole("link", { name: "Asha" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/creator\/asha$/),
    );
    expect(screen.getByRole("link", { name: "Look by Asha" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/creator\/asha\?look=l-1$/),
    );
  });

  it("approves a tag and can trust the muse", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview()]);
    const approvals: unknown[] = [];
    mswServer.use(
      http.post(`${TAG_REVIEWS_URL}/t-1/approve`, async ({ request }) => {
        approvals.push(await request.json());
        return respondWithData(null);
      }),
    );
    renderTagReviews();

    await userEvent.click(await screen.findByRole("button", { name: "Approve & trust" }));

    await waitFor(() => expect(approvals).toEqual([{ trustCreator: true }]));
  });

  it("says plainly that a person can't review their own tag", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview()]);
    mswServer.use(
      http.post(`${TAG_REVIEWS_URL}/t-1/approve`, () =>
        respondWithError("BRAND_SELF_DEALING", "You can't act on your own tag."),
      ),
    );
    renderTagReviews();

    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));

    expect(await screen.findByText("You can't handle your own order.")).toBeInTheDocument();
  });

  it("declines a tag with a reason", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview()]);
    const rejections: unknown[] = [];
    mswServer.use(
      http.post(`${TAG_REVIEWS_URL}/t-1/reject`, async ({ request }) => {
        rejections.push(await request.json());
        return respondWithData(null);
      }),
    );
    renderTagReviews();

    await userEvent.click(await screen.findByRole("button", { name: "Decline" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.selectOptions(within(dialog).getByLabelText("Reason"), "COUNTERFEIT_SUSPECTED");
    await userEvent.click(within(dialog).getByRole("button", { name: "Decline tag" }));

    await waitFor(() => expect(rejections).toEqual([{ reason: "COUNTERFEIT_SUSPECTED" }]));
  });

  it("needs a note before declining for another reason", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview()]);
    renderTagReviews();

    await userEvent.click(await screen.findByRole("button", { name: "Decline" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.selectOptions(within(dialog).getByLabelText("Reason"), "OTHER");

    expect(within(dialog).getByRole("button", { name: "Decline tag" })).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText("Note to Asha (required)"), "Wrong item");

    expect(within(dialog).getByRole("button", { name: "Decline tag" })).toBeEnabled();
  });

  it("lets a live tag be removed", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveQueue([tagReview({ reviewStatus: "APPROVED", approvalSource: "SLA" })]);
    renderTagReviews();

    expect(
      await screen.findByText("Approved automatically: not reviewed within 7 days"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove tag" }));

    expect(await screen.findByRole("heading", { name: "Remove this tag?" })).toBeInTheDocument();
  });

  it("loads more tags", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(TAG_REVIEWS_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? {
                items: [tagReview({ id: "t-2", product: { id: "p-2", name: "Wool coat" } })],
                nextCursor: null,
              }
            : { items: [tagReview()], nextCursor: "c-1" },
        );
      }),
      http.get(`${TAG_REVIEWS_URL}/pending-count`, () => respondWithData(pendingCounts(2))),
    );
    renderTagReviews();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool coat")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });

  it("says so when the role cannot review tags", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderTagReviews();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
