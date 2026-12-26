import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CreatorLookEditDetail } from "../api/creatorLooksSchemas";
import { EditPostModal } from "./EditPostModal";

vi.mock("./EditPostForm", () => ({
  EditPostForm: ({ lookId, detail }: { lookId: string; detail: CreatorLookEditDetail }) => (
    <div>
      Editing {lookId} with {detail.imageUrls.length} photo(s)
    </div>
  ),
}));

const renderModal = (lookId: string | null, onClose = vi.fn()) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <EditPostModal lookId={lookId} onClose={onClose} />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  mswServer.use(
    http.get("/api/creator-looks/limits", () =>
      HttpResponse.json({ success: true, message: "Look limits.", data: { maxTaggedProducts: 7 } }),
    ),
  );
});

describe("EditPostModal", () => {
  it("renders nothing when lookId is null", () => {
    const { container } = renderModal(null);

    expect(container.querySelector('[role="dialog"]')).not.toBeInTheDocument();
  });

  it("shows a loading skeleton before the look detail arrives", async () => {
    mswServer.use(
      http.get("/api/creator-looks/look-1", async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return HttpResponse.json({
          success: true,
          message: "Drop detail.",
          data: {
            id: "look-1",
            imageUrls: [],
            layout: "PORTRAIT",
            category: "OUTFIT",
            caption: null,
            taggedProducts: [],
          },
        });
      }),
    );

    renderModal("look-1");

    expect(screen.getByRole("dialog", { name: "Edit drop" })).toBeInTheDocument();
    expect(screen.queryByText(/Editing look-1/)).not.toBeInTheDocument();

    expect(await screen.findByText(/Editing look-1/)).toBeInTheDocument();
  });

  it("mounts the edit form once the look detail has loaded", async () => {
    mswServer.use(
      http.get("/api/creator-looks/look-1", () =>
        HttpResponse.json({
          success: true,
          message: "Drop detail.",
          data: {
            id: "look-1",
            imageUrls: ["https://cdn.outfiqe.test/a.jpg"],
            layout: "PORTRAIT",
            category: "OUTFIT",
            caption: "Nice fit",
            taggedProducts: [],
          },
        }),
      ),
    );

    renderModal("look-1");

    expect(await screen.findByText("Editing look-1 with 1 photo(s)")).toBeInTheDocument();
  });

  it("shows a couldn't-load message when the fetch fails", async () => {
    mswServer.use(
      http.get("/api/creator-looks/look-1", () =>
        HttpResponse.json({ success: false, message: "Drop not found." }, { status: 404 }),
      ),
    );

    renderModal("look-1");

    expect(await screen.findByText("Couldn't load this drop.")).toBeInTheDocument();
  });
});
