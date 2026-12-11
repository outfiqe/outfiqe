import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";
import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CLOSURE_EXPLANATION_COPY } from "../constants/closureExplanation";
import { ClosureExplanation } from "./ClosureExplanation";

const { downloadJsonFileMock } = vi.hoisted(() => ({ downloadJsonFileMock: vi.fn() }));

vi.mock("../utils/downloadJsonFile", () => ({ downloadJsonFile: downloadJsonFileMock }));

const renderExplanation = (isMoneyOwed: boolean) =>
  render(<ClosureExplanation isMoneyOwed={isMoneyOwed} />, {
    wrapper: createQueryClientWrapper(),
  });

beforeEach(() => downloadJsonFileMock.mockReset());

describe("ClosureExplanation", () => {
  it("explains what is hidden, deleted and kept under a logical heading hierarchy", () => {
    renderExplanation(false);

    expect(
      screen.getByRole("heading", { level: 3, name: /before you close/i }),
    ).toBeInTheDocument();
    const subHeadings = screen.getAllByRole("heading", { level: 4 });
    expect(subHeadings.map((heading) => heading.textContent)).toEqual([
      CLOSURE_EXPLANATION_COPY.hiddenHeading,
      CLOSURE_EXPLANATION_COPY.deletedHeading,
      CLOSURE_EXPLANATION_COPY.keptHeading,
      CLOSURE_EXPLANATION_COPY.reopenHeading,
      CLOSURE_EXPLANATION_COPY.downloadHeading,
    ]);
    expect(screen.getAllByRole("list")).toHaveLength(3);
    expect(screen.getByText(CLOSURE_EXPLANATION_COPY.keptItems[0] as string)).toBeInTheDocument();
  });

  it("states the reopen window from the shared constant", () => {
    renderExplanation(false);

    expect(
      screen.getByText(new RegExp(`within ${ACCOUNT_REOPEN_WINDOW_DAYS} days`)),
    ).toBeInTheDocument();
    expect(screen.getByText(/reminder/)).toBeInTheDocument();
  });

  it("explains the payout only when money is owed", () => {
    const { unmount } = renderExplanation(false);
    expect(screen.queryByText(CLOSURE_EXPLANATION_COPY.moneyOwedText)).not.toBeInTheDocument();
    unmount();

    renderExplanation(true);
    expect(screen.getByText(CLOSURE_EXPLANATION_COPY.moneyOwedText)).toBeInTheDocument();
  });

  it("downloads the person's data through the existing export", async () => {
    const exportedData = { profile: { id: "user-1" } };
    mswServer.use(
      http.get("/api/account/data-export", () =>
        HttpResponse.json({ success: true, message: "Done.", data: exportedData }),
      ),
    );
    renderExplanation(false);

    await userEvent.click(
      within(
        screen.getByRole("heading", { name: "Your data" }).parentElement as HTMLElement,
      ).getByRole("button", { name: "Download my data" }),
    );

    await waitFor(() =>
      expect(downloadJsonFileMock).toHaveBeenCalledWith(exportedData, "outfiqe-my-data.json"),
    );
    expect(await screen.findByText("Your file has downloaded.")).toBeInTheDocument();
  });

  it("shows an error when the download fails", async () => {
    mswServer.use(
      http.get("/api/account/data-export", () => new HttpResponse(null, { status: 500 })),
    );
    renderExplanation(false);

    await userEvent.click(screen.getByRole("button", { name: "Download my data" }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(downloadJsonFileMock).not.toHaveBeenCalled();
  });
});
