import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReopenAccountScreen } from "./ReopenAccountScreen";

const { searchParams } = vi.hoisted(() => ({ searchParams: new URLSearchParams() }));

vi.mock("next/navigation", () => ({ useSearchParams: () => searchParams }));

const renderScreen = () => render(<ReopenAccountScreen />, { wrapper: createQueryClientWrapper() });

const pressReopen = () =>
  userEvent.click(screen.getByRole("button", { name: "Reopen my account" }));

beforeEach(() => {
  searchParams.set("token", "reopen-token");
});

describe("ReopenAccountScreen", () => {
  it("reopens only when the person presses the button", async () => {
    const sentBodies: unknown[] = [];
    mswServer.use(
      http.post("/api/account/reopen", async ({ request }) => {
        sentBodies.push(await request.json());
        return HttpResponse.json({ success: true, message: "Done.", data: null });
      }),
    );
    renderScreen();

    expect(sentBodies).toEqual([]);
    await pressReopen();

    expect(await screen.findByText("Your account is open again")).toBeInTheDocument();
    expect(sentBodies).toEqual([{ token: "reopen-token" }]);
  });

  it("says when the link no longer works", async () => {
    mswServer.use(
      http.post("/api/account/reopen", () =>
        HttpResponse.json(
          {
            success: false,
            code: "REOPEN_LINK_INVALID",
            message: "This reopen link is invalid or has expired.",
          },
          { status: 400 },
        ),
      ),
    );
    renderScreen();

    await pressReopen();

    expect(await screen.findByText("This link no longer works")).toBeInTheDocument();
  });

  it("keeps the button for another try after a different failure", async () => {
    mswServer.use(
      http.post("/api/account/reopen", () =>
        HttpResponse.json(
          { success: false, code: "RATE_LIMITED", message: "Too many attempts." },
          { status: 429 },
        ),
      ),
    );
    renderScreen();

    await pressReopen();

    expect(await screen.findByText("Too many attempts.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reopen my account" })).toBeEnabled();
  });

  it("treats a missing token as a link that doesn't work", () => {
    searchParams.delete("token");
    renderScreen();

    expect(screen.getByText("This link no longer works")).toBeInTheDocument();
  });
});
