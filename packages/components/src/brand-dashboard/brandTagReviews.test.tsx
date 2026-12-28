import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { buildTagReview, platformComponents } from "../testing/brandDashboardFixtures";
import type { BrandTagReviewCardReview } from "./brandDashboard.types";
import { BrandRejectTagModal } from "./BrandRejectTagModal";
import { BrandTagReviewCard } from "./BrandTagReviewCard";
import { BrandTagReviewFilters } from "./BrandTagReviewFilters";

const renderCard = (tagReview: BrandTagReviewCardReview) => {
  const approveTag = vi.fn();
  const rejectTag = vi.fn();
  render(
    <BrandTagReviewCard
      {...platformComponents}
      tagReview={tagReview}
      creatorHref="/creator/asha"
      lookHref="/creator/asha?look=l-1"
      isBusy={false}
      onApprove={approveTag}
      onReject={rejectTag}
    />,
  );
  return { approveTag, rejectTag };
};

describe("BrandTagReviewCard", () => {
  it("shows who tagged what and lets the brand decide", async () => {
    const { approveTag, rejectTag } = renderCard(buildTagReview({ isTrustedCreator: true }));

    expect(screen.getByRole("link", { name: "Asha" })).toHaveAttribute("href", "/creator/asha");
    expect(screen.getByRole("link", { name: "Look by Asha" })).toHaveAttribute(
      "href",
      "/creator/asha?look=l-1",
    );
    for (const badge of ["Member", "Bought this on Outfiqe", "Trusted muse"]) {
      expect(screen.getByText(badge)).toBeInTheDocument();
    }
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve & trust" }));
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(approveTag.mock.calls).toEqual([[false], [true]]);
    expect(rejectTag).toHaveBeenCalledOnce();
  });

  it("explains why a tag is live and lets it be removed", async () => {
    const { rejectTag } = renderCard(
      buildTagReview({ reviewStatus: "APPROVED", approvalSource: "SLA", taggedAs: "MUSE" }),
    );

    expect(
      screen.getByText("Approved automatically: not reviewed within 7 days"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove tag" }));
    expect(rejectTag).toHaveBeenCalledOnce();
  });

  it("shows the brand's own note on a declined tag", () => {
    renderCard(buildTagReview({ reviewStatus: "REJECTED", rejectionNote: "Wrong colour" }));

    expect(screen.getByText(/Wrong colour/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("BrandTagReviewFilters", () => {
  it("switches status and narrows to members or muses from the small menu", async () => {
    const changeStatus = vi.fn();
    const changeAuthorFilter = vi.fn();
    const noteStatusIntent = vi.fn();
    render(
      <BrandTagReviewFilters
        status="PENDING"
        authorFilter="ALL"
        pendingTotal={5}
        pendingByAuthor={{ MEMBER: 2, MUSE: 3 }}
        onStatusChange={changeStatus}
        onAuthorFilterChange={changeAuthorFilter}
        onStatusIntent={noteStatusIntent}
      />,
    );

    expect(screen.getByRole("tab", { name: "Waiting (5)" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Declined" }));
    expect(changeStatus).toHaveBeenCalledWith("REJECTED");
    expect(noteStatusIntent).toHaveBeenCalledWith("REJECTED");

    await userEvent.click(screen.getByRole("button", { name: /Tagged by/ }));
    await userEvent.click(await screen.findByText("Members (2)"));
    expect(changeAuthorFilter).toHaveBeenCalledWith("MEMBER");
  });
});

describe("BrandRejectTagModal", () => {
  it("needs a note for the other reason and sends it trimmed", async () => {
    const submitRejection = vi.fn();
    render(
      <BrandRejectTagModal
        tagReview={buildTagReview()}
        isPending={false}
        errorMessage="Try again."
        onSubmit={submitRejection}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Decline this tag?" })).toBeInTheDocument();
    expect(screen.getByText("Try again.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Reason"), "OTHER");
    expect(screen.getByRole("button", { name: "Decline tag" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Note to Asha (required)"), "Wrong item ");
    await userEvent.click(screen.getByRole("button", { name: "Decline tag" }));

    expect(submitRejection).toHaveBeenCalledWith({ reason: "OTHER", note: "Wrong item" });
  });

  it("speaks of removing when the tag is already live", () => {
    render(
      <BrandRejectTagModal
        tagReview={buildTagReview({ reviewStatus: "APPROVED" })}
        isPending={false}
        errorMessage={null}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "Remove this tag?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove tag" })).toBeEnabled();
  });
});
