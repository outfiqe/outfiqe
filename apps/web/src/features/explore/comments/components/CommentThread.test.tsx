import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CommentThread } from "./CommentThread";

vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: () => ({ state: { user: { id: "viewer-1" } }, isAuthenticated: true }),
}));

const unavailableComment = {
  id: "comment-1",
  userId: null,
  userName: "Deactivated account",
  userHandle: null,
  userAvatarUrl: null,
  body: "This chime is unavailable.",
  createdAt: "2026-01-02T00:00:00.000Z",
  replyCount: 0,
  previewReplies: [],
};

describe("CommentThread", () => {
  it("keeps the place of an unavailable chime without a handle or actions", () => {
    render(<CommentThread lookId="look-1" comment={unavailableComment} isAuthenticated />, {
      wrapper: createQueryClientWrapper(),
    });

    expect(screen.getByText("Deactivated account")).toBeInTheDocument();
    expect(screen.getByText("This chime is unavailable.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reply" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Report" })).not.toBeInTheDocument();
  });
});
