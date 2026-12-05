import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { AccountClosureSection } from "./AccountClosureSection";

vi.mock("@/features/auth", () => ({
  useAuth: () => ({ state: { user: { id: "user-1" } }, isAuthenticated: true }),
}));

const pendingRequest = {
  id: "request-1",
  status: "PENDING",
  source: "SELF_SERVICE",
  reason: null,
  confirmationCode: "code-123",
  requestedAt: "2026-01-02T00:00:00.000Z",
  resolvedAt: null,
};

const envelope = (data: unknown) => HttpResponse.json({ success: true, message: "Done.", data });

describe("AccountClosureSection", () => {
  it("sends a closure request after confirmation and shows its code", async () => {
    let currentRequest: typeof pendingRequest | null = null;
    mswServer.use(
      http.get("/api/account/closure-request", () => envelope(currentRequest)),
      http.post("/api/account/closure-request", () => {
        currentRequest = pendingRequest;
        return envelope(currentRequest);
      }),
    );
    render(<AccountClosureSection />, { wrapper: createQueryClientWrapper() });

    await userEvent.click(await screen.findByRole("button", { name: "Request account closure" }));
    await userEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await screen.findByText("code-123")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel my request" })).toBeInTheDocument();
  });

  it("offers a retry when the request cannot be loaded", async () => {
    mswServer.use(
      http.get("/api/account/closure-request", () => new HttpResponse(null, { status: 500 })),
    );
    render(<AccountClosureSection />, { wrapper: createQueryClientWrapper() });

    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
