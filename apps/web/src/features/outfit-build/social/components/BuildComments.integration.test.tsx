import { mswServer } from "@test/integration/msw/server";
import { createTranslatedQueryWrapper } from "@test/integration/translationsWrapper";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth";

import { RAM } from "../../testing/outfitFixtures";
import { BuildComments } from "./BuildComments";

vi.mock("@/features/auth", () => ({ useAuth: vi.fn() }));

const ok = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const COMMENT = {
  id: "comment-1",
  body: "Love this combination",
  author: RAM,
  parentCommentId: null,
  replyCount: 0,
  createdAt: "2026-12-01T10:00:00.000Z",
  isMine: false,
  isUnavailable: false,
};

const mockAuth = (isWorkAccount: boolean) =>
  vi
    .mocked(useAuth)
    .mockReturnValue({ isAuthenticated: true, isWorkAccount } as ReturnType<typeof useAuth>);

const renderComments = (canComment: boolean) => {
  mswServer.use(
    http.get("/api/outfits/outfit-1/comments", () => ok({ items: [COMMENT], nextCursor: null })),
  );
  const { Wrapper } = createTranslatedQueryWrapper();
  return render(<BuildComments outfitId="outfit-1" canComment={canComment} />, {
    wrapper: Wrapper,
  });
};

beforeEach(() => vi.mocked(useAuth).mockReset());

describe("BuildComments", () => {
  it("lets a shopper write, reply to and report comments", async () => {
    mockAuth(false);

    renderComments(true);

    expect(await screen.findByText(/Love this combination/)).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reply/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /report/i })).toBeInTheDocument();
  });

  it("shows comments but no composer, reply or report to a staff or rider account", async () => {
    mockAuth(true);

    renderComments(true);

    expect(await screen.findByText(/Love this combination/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reply/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /report/i })).not.toBeInTheDocument();
  });
});
