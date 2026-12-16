import type { PublicPolicyVersion } from "@outfiqe/types";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CurrentPolicyResult } from "../api/policiesServer";

const { getCurrentPolicyServerMock, connectionMock } = vi.hoisted(() => ({
  getCurrentPolicyServerMock: vi.fn<() => Promise<CurrentPolicyResult>>(),
  connectionMock: vi.fn(async () => undefined),
}));

vi.mock("../api/policiesServer", () => ({
  getCurrentPolicyServer: getCurrentPolicyServerMock,
  getPolicyHistoryServer: vi.fn(async () => []),
}));

vi.mock("next/server", () => ({ connection: connectionMock }));

vi.mock("@/features/marketing", () => ({
  MarketingShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("./PublishedPolicyDocument", () => ({
  PublishedPolicyDocument: ({ version }: { version: PublicPolicyVersion }) => (
    <article>Published version {version.versionNumber}</article>
  ),
}));
vi.mock("./PolicyVersionHistory", () => ({
  PolicyVersionHistory: () => <section>History</section>,
}));

const { PolicyPage } = await import("./PolicyPage");

const publishedTerms: PublicPolicyVersion = {
  id: "version-1",
  documentType: "TERMS_OF_SERVICE",
  versionNumber: 4,
  title: "Terms of service",
  effectiveAt: "2026-12-01T00:00:00.000Z",
  changeSummary: null,
  requiresReacceptance: false,
  publishedAt: "2026-11-20T00:00:00.000Z",
  body: "Body",
};

const renderPolicyPage = async () =>
  render(
    await PolicyPage({
      documentType: "TERMS_OF_SERVICE",
      breadcrumbs: [],
      children: <p>Built-in terms text</p>,
    }),
  );

describe("PolicyPage", () => {
  beforeEach(() => {
    getCurrentPolicyServerMock.mockReset();
    connectionMock.mockClear();
  });

  it("shows the published version and no notice when one is current", async () => {
    getCurrentPolicyServerMock.mockResolvedValue({ status: "current", policy: publishedTerms });

    await renderPolicyPage();

    expect(screen.getByText("Published version 4")).toBeInTheDocument();
    expect(screen.queryByText("Built-in terms text")).not.toBeInTheDocument();
    expect(screen.queryByText(/may not be the latest version/)).not.toBeInTheDocument();
    expect(connectionMock).not.toHaveBeenCalled();
  });

  it("shows the built-in text without a notice when nothing is published", async () => {
    getCurrentPolicyServerMock.mockResolvedValue({ status: "none" });

    await renderPolicyPage();

    expect(screen.getByText("Built-in terms text")).toBeInTheDocument();
    expect(screen.queryByText(/may not be the latest version/)).not.toBeInTheDocument();
    expect(connectionMock).not.toHaveBeenCalled();
  });

  it("shows the built-in text with a retry notice when the API is unavailable", async () => {
    getCurrentPolicyServerMock.mockResolvedValue({ status: "unavailable" });

    await renderPolicyPage();

    expect(screen.getByText("Built-in terms text")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This may not be the latest version.");
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute("href", "/legal/terms");
    expect(connectionMock).toHaveBeenCalledOnce();
  });
});
