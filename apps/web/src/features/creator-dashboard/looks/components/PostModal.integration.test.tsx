import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { type PendingPhoto, usePendingPhotos } from "@/shared/hooks/usePendingPhotos";
import { ApiClientError } from "@/shared/lib/apiClient";

import { PostModal } from "./PostModal";

vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const resolvePendingPhotoAssets = vi.fn();
const removePhoto = vi.fn();
const reset = vi.fn();
const setActiveId = vi.fn();
const importFile = vi.fn();

vi.mock("@/shared/hooks/usePendingPhotos", () => ({
  usePendingPhotos: vi.fn(),
  resolvePendingPhotoAssets: (...args: unknown[]) => resolvePendingPhotoAssets(...args),
}));

const buildExistingPhoto = (id: string): PendingPhoto => ({
  id,
  url: `blob:${id}`,
  file: null,
  crop: { x: 0, y: 0 },
  zoom: 1,
  croppedAreaPixels: null,
});

const mockPending = (photos: PendingPhoto[]) => {
  vi.mocked(usePendingPhotos).mockReturnValue({
    photos,
    activePhoto: photos[0] ?? null,
    hasUnresolvedCrop: photos.some(
      (photo) => photo.file !== null && photo.croppedAreaPixels === null,
    ),
    setActiveId,
    inputRef: { current: null },
    handleFileSelect: vi.fn(),
    importFile,
    isImportingFile: false,
    importError: null,
    removePhoto,
    updateActivePhoto: vi.fn(),
    reset,
  });
};

const onClose = vi.fn();

const searchAndSelectProduct = async (
  user: ReturnType<typeof userEvent.setup>,
  query: string,
  optionName: RegExp,
) => {
  await user.type(screen.getByPlaceholderText("Search products to tag…"), query);
  await user.click(await screen.findByRole("option", { name: optionName }));
};

const dropLookWithCategory = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.selectOptions(screen.getByLabelText("Category"), "Outfit");
  await user.click(screen.getByRole("button", { name: "Drop look" }));
};

const renderModal = (initialPhotoFile?: File | null) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PostModal open onClose={onClose} initialPhotoFile={initialPhotoFile} />
    </QueryClientProvider>,
  );
  return {
    ...view,
    queryClient,
    rerenderWith: (photoFile?: File | null) =>
      view.rerender(
        <QueryClientProvider client={queryClient}>
          <PostModal open onClose={onClose} initialPhotoFile={photoFile} />
        </QueryClientProvider>,
      ),
  };
};

beforeEach(() => {
  onClose.mockClear();
  reset.mockClear();
  importFile.mockClear();
  resolvePendingPhotoAssets.mockReset();
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: true,
    isShopper: true,
    state: { user: { id: "creator-1", name: "Ava Martinez", creatorStatus: "APPROVED" } },
  } as ReturnType<typeof useAuth>);
  mockPending([]);
  mswServer.use(
    http.get("/api/policies/me/status", () =>
      HttpResponse.json({ success: true, message: "Status.", data: { pendingDocuments: [] } }),
    ),
    http.get("/api/creator-looks/limits", () =>
      HttpResponse.json({ success: true, message: "Look limits.", data: { maxTaggedProducts: 3 } }),
    ),
  );
});

describe("PostModal", () => {
  it("shows the tag limit the server allows", async () => {
    renderModal();

    await userEvent.setup().click(screen.getByRole("button", { name: "Tag a product" }));

    expect(await screen.findByText("0/3 selected")).toBeInTheDocument();
  });

  it("disables Drop look until at least one photo is staged", () => {
    mockPending([]);
    renderModal();

    expect(screen.getByRole("button", { name: "Drop look" })).toBeDisabled();
  });

  it("enables Drop look once a photo is staged", () => {
    mockPending([buildExistingPhoto("p1")]);
    renderModal();

    expect(screen.getByRole("button", { name: "Drop look" })).toBeEnabled();
  });

  it("drops the look through the real API and closes on success", async () => {
    resolvePendingPhotoAssets.mockResolvedValue({
      urls: ["https://cdn.outfiqe.test/p1.jpg"],
      imageAssetIds: [null],
    });
    mockPending([buildExistingPhoto("p1")]);
    mswServer.use(
      http.post("/api/creator-looks", async ({ request }) => {
        const body = (await request.json()) as { imageUrls: string[] };
        expect(body.imageUrls).toEqual(["https://cdn.outfiqe.test/p1.jpg"]);
        return HttpResponse.json({
          success: true,
          message: "Look dropped.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/p1.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    renderModal();

    await dropLookWithCategory(user);

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(reset).toHaveBeenCalledOnce();
  });

  it("invalidates the explore feed and saved drops caches too, not just the muse's own looks", async () => {
    resolvePendingPhotoAssets.mockResolvedValue({
      urls: ["https://cdn.outfiqe.test/p1.jpg"],
      imageAssetIds: [null],
    });
    mockPending([buildExistingPhoto("p1")]);
    mswServer.use(
      http.post("/api/creator-looks", () =>
        HttpResponse.json({
          success: true,
          message: "Look dropped.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/p1.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        }),
      ),
    );

    const user = userEvent.setup();
    const { queryClient } = renderModal();
    const invalidateQueries = vi.spyOn(queryClient, "invalidateQueries");

    await dropLookWithCategory(user);

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["creator-looks"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["explore-feed"] });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["saved-posts"] });
  });

  it("labels the caption field for assistive technology", () => {
    mockPending([buildExistingPhoto("p1")]);
    renderModal();

    expect(screen.getByLabelText("Caption")).toBe(
      screen.getByPlaceholderText("Write your caption here…."),
    );
  });

  it("surfaces the upload error message and doesn't submit when resolving photos fails", async () => {
    resolvePendingPhotoAssets.mockRejectedValue(
      new ApiClientError("Each image must be 5 MB or smaller.", "INVALID_FILE"),
    );
    mockPending([buildExistingPhoto("p1")]);

    const user = userEvent.setup();
    renderModal();

    await dropLookWithCategory(user);

    expect(await screen.findByText("Each image must be 5 MB or smaller.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows the API error banner when the create request fails", async () => {
    resolvePendingPhotoAssets.mockResolvedValue({
      urls: ["https://cdn.outfiqe.test/p1.jpg"],
      imageAssetIds: [null],
    });
    mockPending([buildExistingPhoto("p1")]);
    mswServer.use(
      http.post("/api/creator-looks", () =>
        HttpResponse.json(
          { success: false, message: "Something went wrong on our side." },
          { status: 403 },
        ),
      ),
    );

    const user = userEvent.setup();
    renderModal();

    await dropLookWithCategory(user);

    expect(await screen.findByText("Something went wrong on our side.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("imports a shared photo into the pending list as soon as it opens", async () => {
    mockPending([]);
    const sharedPhoto = new File(["bytes"], "shared-photo", { type: "image/jpeg" });

    renderModal(sharedPhoto);

    await waitFor(() => expect(importFile).toHaveBeenCalledWith(sharedPhoto));
  });

  it("never imports a shared photo more than once while the modal stays open", async () => {
    mockPending([]);
    const sharedPhoto = new File(["bytes"], "shared-photo", { type: "image/jpeg" });

    const { rerenderWith } = renderModal(sharedPhoto);
    await waitFor(() => expect(importFile).toHaveBeenCalledTimes(1));

    rerenderWith(sharedPhoto);

    expect(importFile).toHaveBeenCalledTimes(1);
  });

  it("resets local state and calls onClose when Cancel is clicked", async () => {
    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });

  it("tags a product found through the real product search", async () => {
    mswServer.use(
      http.get("/api/products", ({ request }) => {
        expect(new URL(request.url).searchParams.get("q")).toBe("denim");
        return HttpResponse.json({
          success: true,
          message: "Products.",
          data: {
            products: [
              {
                id: "product-1",
                brand: "Studio Nine",
                name: "Denim Jacket",
                price: 4500,
                effectivePrice: 4500,
                discountPercent: null,
                type: "tops",
                categorySlugs: [],
                imageUrl: null,
                lowStock: false,
                isNew: false,
                isThrift: false,
                thriftConditionRating: null,
                thriftConditionNotes: null,
                isSoldOut: false,
                creatorBuyerCount: 0,
                unitsSold: 0,
                avgRating: null,
                reviewCount: 0,
                isSaved: false,
              },
            ],
            nextCursor: null,
            total: 1,
            brandCount: 1,
          },
        });
      }),
    );

    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Tag a product" }));
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);

    expect(screen.getByRole("button", { name: "1 product tagged" })).toBeInTheDocument();
  });

  const denimProduct = {
    id: "product-1",
    brand: "Studio Nine",
    name: "Denim Jacket",
    price: 4500,
    effectivePrice: 4500,
    discountPercent: null,
    type: "tops",
    categorySlugs: [],
    imageUrl: null,
    lowStock: false,
    isNew: false,
    isThrift: false,
    thriftConditionRating: null,
    thriftConditionNotes: null,
    isSoldOut: false,
    creatorBuyerCount: 0,
    unitsSold: 0,
    avgRating: null,
    reviewCount: 0,
    isSaved: false,
  };

  it("asks for the worn size before uploading any photo", async () => {
    mswServer.use(
      http.get("/api/products", () =>
        HttpResponse.json({
          success: true,
          message: "Products.",
          data: { products: [denimProduct], nextCursor: null, total: 1, brandCount: 1 },
        }),
      ),
    );
    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Tag a product" }));
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);
    await dropLookWithCategory(user);

    expect(await screen.findByText(/size you.re wearing/i)).toBeInTheDocument();
    expect(resolvePendingPhotoAssets).not.toHaveBeenCalled();
  });

  it("closes the results and clears the search after tagging a product", async () => {
    mswServer.use(
      http.get("/api/products", () =>
        HttpResponse.json({
          success: true,
          message: "Products.",
          data: { products: [denimProduct], nextCursor: null, total: 1, brandCount: 1 },
        }),
      ),
    );

    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Tag a product" }));
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);

    expect(screen.getByRole("button", { name: "1 product tagged" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search products to tag…")).toHaveValue("");
    expect(screen.queryByRole("option", { name: /Denim Jacket/ })).not.toBeInTheDocument();
  });

  it("untags a product by searching for it again and reselecting it", async () => {
    mswServer.use(
      http.get("/api/products", () =>
        HttpResponse.json({
          success: true,
          message: "Products.",
          data: { products: [denimProduct], nextCursor: null, total: 1, brandCount: 1 },
        }),
      ),
    );

    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Tag a product" }));
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);

    expect(screen.getByRole("button", { name: "Tag a product" })).toBeInTheDocument();
  });

  it("updates the size worn for a tagged product", async () => {
    mswServer.use(
      http.get("/api/products", () =>
        HttpResponse.json({
          success: true,
          message: "Products.",
          data: { products: [denimProduct], nextCursor: null, total: 1, brandCount: 1 },
        }),
      ),
    );

    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Tag a product" }));
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);
    await user.type(screen.getByPlaceholderText("Size (e.g. M)"), "L");

    expect(screen.getByPlaceholderText("Size (e.g. M)")).toHaveValue("L");
  });

  it("removes a tagged product via its own remove control", async () => {
    mswServer.use(
      http.get("/api/products", () =>
        HttpResponse.json({
          success: true,
          message: "Products.",
          data: { products: [denimProduct], nextCursor: null, total: 1, brandCount: 1 },
        }),
      ),
    );

    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Tag a product" }));
    await searchAndSelectProduct(user, "denim", /Denim Jacket/);
    await user.click(screen.getByRole("button", { name: "Remove Denim Jacket tag" }));

    expect(screen.getByRole("button", { name: "Tag a product" })).toBeInTheDocument();
  });

  it("shows a dropping state while the create request is in flight", async () => {
    resolvePendingPhotoAssets.mockResolvedValue({
      urls: ["https://cdn.outfiqe.test/p1.jpg"],
      imageAssetIds: [null],
    });
    mockPending([buildExistingPhoto("p1")]);
    mswServer.use(
      http.post("/api/creator-looks", async () => {
        await delay(200);
        return HttpResponse.json({
          success: true,
          message: "Look dropped.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/p1.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    renderModal();

    await dropLookWithCategory(user);

    expect(await screen.findByRole("button", { name: "Loading" })).toBeInTheDocument();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("shows a processing state while photos are being resolved", async () => {
    resolvePendingPhotoAssets.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve({ urls: ["https://cdn.outfiqe.test/p1.jpg"], imageAssetIds: [null] }),
            200,
          ),
        ),
    );
    mockPending([buildExistingPhoto("p1")]);
    mswServer.use(
      http.post("/api/creator-looks", () =>
        HttpResponse.json({
          success: true,
          message: "Look dropped.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/p1.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        }),
      ),
    );

    const user = userEvent.setup();
    renderModal();

    await dropLookWithCategory(user);

    expect(await screen.findByRole("button", { name: "Loading" })).toBeInTheDocument();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("defaults to Portrait and lets the muse switch layout before adding a photo", async () => {
    mockPending([]);
    const user = userEvent.setup();
    renderModal();

    expect(screen.getByRole("button", { name: "Portrait" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Square" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Square" }));

    expect(screen.getByRole("button", { name: "Square" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Portrait" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("locks the layout picker once a photo has been staged", () => {
    mockPending([buildExistingPhoto("p1")]);
    renderModal();

    expect(screen.getByRole("button", { name: "Portrait" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Square" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tall" })).toBeDisabled();
  });

  it("submits the chosen layout along with the rest of the drop", async () => {
    resolvePendingPhotoAssets.mockResolvedValue({
      urls: ["https://cdn.outfiqe.test/p1.jpg"],
      imageAssetIds: [null],
    });
    mockPending([]);
    let requestedLayout: string | undefined;
    mswServer.use(
      http.post("/api/creator-looks", async ({ request }) => {
        const body = (await request.json()) as { layout?: string };
        requestedLayout = body.layout;
        return HttpResponse.json({
          success: true,
          message: "Look dropped.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/p1.jpg",
            layout: "TALL",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    const { rerenderWith } = renderModal();

    await user.click(screen.getByRole("button", { name: "Tall" }));

    mockPending([buildExistingPhoto("p1")]);
    rerenderWith();
    await dropLookWithCategory(user);

    await waitFor(() => expect(requestedLayout).toBe("TALL"));
  });

  it("asks for a category before uploading any photo", async () => {
    mockPending([buildExistingPhoto("p1")]);
    const user = userEvent.setup();
    renderModal();

    await user.click(screen.getByRole("button", { name: "Drop look" }));

    expect(await screen.findAllByText("Choose a category")).not.toHaveLength(0);
    expect(resolvePendingPhotoAssets).not.toHaveBeenCalled();
  });

  it("sends the chosen category with the look", async () => {
    resolvePendingPhotoAssets.mockResolvedValue({
      urls: ["https://cdn.outfiqe.test/p1.jpg"],
      imageAssetIds: [null],
    });
    mockPending([buildExistingPhoto("p1")]);
    let requestedCategory: string | undefined;
    mswServer.use(
      http.post("/api/creator-looks", async ({ request }) => {
        const body = (await request.json()) as { category?: string };
        requestedCategory = body.category;
        return HttpResponse.json({
          success: true,
          message: "Look dropped.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/p1.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );
    const user = userEvent.setup();
    renderModal();

    await user.selectOptions(screen.getByLabelText("Category"), "Review");
    await user.click(screen.getByRole("button", { name: "Drop look" }));

    await waitFor(() => expect(requestedCategory).toBe("REVIEW"));
  });

  describe("for a member who is not a muse", () => {
    beforeEach(() => {
      vi.mocked(useAuth).mockReturnValue({
        isAuthenticated: true,
        isShopper: true,
        state: { user: { id: "member-1", name: "Mina Rai", creatorStatus: "NONE" } },
      } as ReturnType<typeof useAuth>);
    });

    it("offers the product tag picker with a note on review and earning", () => {
      renderModal();

      expect(screen.getByRole("button", { name: "Tag a product" })).toBeInTheDocument();
      expect(
        screen.getByText(
          /Tags help people shop your look\. Some brands review tags first\. Earning from tags is for muses\./,
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "See your path to muse" })).toHaveAttribute(
        "href",
        "/muse/apply",
      );
    });
  });

  describe("community guidelines", () => {
    const guidelines = {
      documentType: "COMMUNITY_GUIDELINES",
      audience: "COMMUNITY",
      versionId: "version-1",
      versionNumber: 1,
      title: "Community Guidelines",
      effectiveAt: "2026-12-01T00:00:00.000Z",
    };

    const waitForGuidelinesStatus = (queryClient: QueryClient) =>
      waitFor(() =>
        expect(
          queryClient.getQueryState(["policies", "community-agreement-status", "creator-1"])
            ?.status,
        ).toBe("success"),
      );

    const mockPendingGuidelines = () =>
      mswServer.use(
        http.get("/api/policies/me/status", ({ request }) => {
          expect(new URL(request.url).searchParams.get("audience")).toBe("COMMUNITY");
          return HttpResponse.json({
            success: true,
            message: "Status.",
            data: { pendingDocuments: [guidelines] },
          });
        }),
      );

    it("asks for acceptance before the first publish, then publishes", async () => {
      mockPendingGuidelines();
      resolvePendingPhotoAssets.mockResolvedValue({
        urls: ["https://cdn.outfiqe.test/p1.jpg"],
        imageAssetIds: [null],
      });
      mockPending([buildExistingPhoto("p1")]);
      let acceptedVersionIds: string[] = [];
      mswServer.use(
        http.post("/api/policies/me/acceptances", async ({ request }) => {
          acceptedVersionIds = ((await request.json()) as { versionIds: string[] }).versionIds;
          return HttpResponse.json({
            success: true,
            message: "Accepted.",
            data: { pendingDocuments: [] },
          });
        }),
        http.post("/api/creator-looks", () =>
          HttpResponse.json({
            success: true,
            message: "Look dropped.",
            data: {
              id: "look-1",
              imageUrl: "https://cdn.outfiqe.test/p1.jpg",
              layout: "PORTRAIT",
              caption: null,
              createdAt: "2026-01-01T00:00:00.000Z",
              taggedProducts: [],
            },
          }),
        ),
      );
      const user = userEvent.setup();
      const { queryClient } = renderModal();
      await waitForGuidelinesStatus(queryClient);

      await user.selectOptions(screen.getByLabelText("Category"), "Outfit");
      await user.click(screen.getByRole("button", { name: "Drop look" }));

      expect(await screen.findByText("Before you post")).toBeInTheDocument();
      expect(resolvePendingPhotoAssets).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Accept and continue" })).toBeDisabled();

      await user.click(screen.getByRole("checkbox"));
      await user.click(screen.getByRole("button", { name: "Accept and continue" }));

      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect(acceptedVersionIds).toEqual(["version-1"]);
    });

    it("keeps the post unpublished when the member says not now", async () => {
      mockPendingGuidelines();
      mockPending([buildExistingPhoto("p1")]);
      const user = userEvent.setup();
      const { queryClient } = renderModal();
      await waitForGuidelinesStatus(queryClient);
      await user.selectOptions(screen.getByLabelText("Category"), "Outfit");
      await user.click(screen.getByRole("button", { name: "Drop look" }));

      await user.click(await screen.findByRole("button", { name: "Not now" }));

      expect(screen.queryByText("Before you post")).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  describe("publish errors", () => {
    const failCreateWith = (status: number, code: string, message: string, details?: unknown) => {
      resolvePendingPhotoAssets.mockResolvedValue({
        urls: ["https://cdn.outfiqe.test/p1.jpg"],
        imageAssetIds: [null],
      });
      mockPending([buildExistingPhoto("p1")]);
      mswServer.use(
        http.post("/api/creator-looks", () =>
          HttpResponse.json({ success: false, message, code, details }, { status }),
        ),
      );
    };

    it("tells a restricted member when they can post again", async () => {
      failCreateWith(403, "POSTING_RESTRICTED", "Posting is paused.", {
        restrictedUntil: "2026-12-30T10:00:00.000Z",
      });
      const user = userEvent.setup();
      renderModal();

      await dropLookWithCategory(user);

      expect(await screen.findByText("You can post again on 30 December 2026.")).toBeVisible();
    });

    it("tells a member who hit the daily limit", async () => {
      failCreateWith(429, "POSTING_QUOTA_REACHED", "Limit.");
      const user = userEvent.setup();
      renderModal();

      await dropLookWithCategory(user);

      expect(await screen.findByText(/You've reached today's posting limit/)).toBeVisible();
    });

    it("asks an unverified member to verify their email", async () => {
      failCreateWith(403, "EMAIL_NOT_VERIFIED", "Verify.");
      const user = userEvent.setup();
      renderModal();

      await dropLookWithCategory(user);

      expect(await screen.findByText(/Please verify your email address/)).toBeVisible();
    });

    it("names the products a muses-only brand won't let a member tag", async () => {
      failCreateWith(
        403,
        "TAGGING_BRAND_MUSES_ONLY",
        "Only muses can tag Linen Shirt. Remove it from your tags to continue.",
      );
      const user = userEvent.setup();
      renderModal();

      await dropLookWithCategory(user);

      expect(await screen.findByText(/Only muses can tag Linen Shirt/)).toBeVisible();
    });

    it("explains an account that cannot post", async () => {
      failCreateWith(403, "ACCOUNT_NOT_ACTIVE", "Inactive.");
      const user = userEvent.setup();
      renderModal();

      await dropLookWithCategory(user);

      expect(await screen.findByText(/Your account can't post right now/)).toBeVisible();
    });

    it("asks the member to accept the guidelines when the API still requires them", async () => {
      failCreateWith(403, "AGREEMENT_REQUIRED", "Accept first.", { pendingDocuments: [] });
      const user = userEvent.setup();
      renderModal();

      await dropLookWithCategory(user);

      expect(await screen.findByText(/accept the community guidelines/)).toBeVisible();
    });
  });
});
