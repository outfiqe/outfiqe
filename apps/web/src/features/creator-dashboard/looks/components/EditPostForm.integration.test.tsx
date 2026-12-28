import { HeicConversionError } from "@outfiqe/components/heic-image";
import type * as DesignSystemModule from "@outfiqe/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";

import type { CreatorLookEditDetail } from "../api/creatorLooksSchemas";
import { EditPostForm } from "./EditPostForm";

vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const mockViewerCreatorStatus = (creatorStatus: "APPROVED" | "NONE") =>
  vi.mocked(useAuth).mockReturnValue({
    state: { user: { id: "viewer-1", creatorStatus } },
  } as ReturnType<typeof useAuth>);

const getCroppedImageFile = vi.fn();
const isHeicImage = vi.fn<(file: File) => boolean>(() => false);
const toUploadableImage = vi.fn<(file: File) => Promise<File>>();

vi.mock("@outfiqe/components/heic-image", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    isHeicImage: (file: File) => isHeicImage(file),
    toUploadableImage: (file: File) => toUploadableImage(file),
  };
});

vi.mock("@outfiqe/design-system", async (importOriginal) => {
  const actual = await importOriginal<typeof DesignSystemModule>();
  return {
    ...actual,
    getCroppedImageFile: (...args: unknown[]) => getCroppedImageFile(...args),
    CropSurface: ({
      crop,
      onCropChange,
      zoom,
      onZoomChange,
      onCropComplete,
    }: {
      crop: { x: number; y: number };
      onCropChange: (crop: { x: number; y: number }) => void;
      zoom: number;
      onZoomChange: (zoom: number) => void;
      onCropComplete: (crop: { x: number; y: number; width: number; height: number }) => void;
    }) => (
      <div>
        Crop surface
        <button type="button" onClick={() => onCropChange({ x: crop.x + 1, y: crop.y })}>
          Adjust crop
        </button>
        <button type="button" onClick={() => onZoomChange(zoom + 1)}>
          Adjust zoom
        </button>
        <button
          type="button"
          onClick={() => onCropComplete({ x: 0, y: 0, width: 100, height: 125 })}
        >
          Finish crop
        </button>
      </div>
    ),
  };
});

const buildDetail = (overrides: Partial<CreatorLookEditDetail> = {}): CreatorLookEditDetail => ({
  id: "look-1",
  imageUrls: ["https://cdn.outfiqe.test/existing.jpg"],
  layout: "PORTRAIT",
  category: "OUTFIT",
  caption: "A great fit",
  taggedProducts: [
    {
      productId: "product-1",
      sizeWorn: "M",
      reviewStatus: "APPROVED",
      rejectionReason: null,
      rejectionNote: null,
      canReRequest: false,
      product: {
        id: "product-1",
        name: "Denim Jacket",
        brand: "Studio Nine",
        price: 4500,
        imageUrl: null,
      },
    },
  ],
  ...overrides,
});

const buildTaggedProduct = (
  overrides: Partial<CreatorLookEditDetail["taggedProducts"][number]> = {},
): CreatorLookEditDetail["taggedProducts"][number] => ({
  productId: "product-1",
  sizeWorn: "M",
  reviewStatus: "APPROVED",
  rejectionReason: null,
  rejectionNote: null,
  canReRequest: false,
  product: {
    id: "product-1",
    name: "Denim Jacket",
    brand: "Studio Nine",
    price: 4500,
    imageUrl: null,
  },
  ...overrides,
});

const buildImageFile = (name = "photo.jpg") =>
  new File(["fake-bytes"], name, { type: "image/jpeg" });

const searchAndSelectProduct = async (
  user: ReturnType<typeof userEvent.setup>,
  query: string,
  optionName: RegExp,
) => {
  await user.type(screen.getByPlaceholderText("Search products to tag…"), query);
  await user.click(await screen.findByRole("option", { name: optionName }));
};

const renderForm = (detail: CreatorLookEditDetail, onClose = vi.fn()) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    onClose,
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <EditPostForm lookId={detail.id} detail={detail} onClose={onClose} />
      </QueryClientProvider>,
    ),
  };
};

beforeEach(() => {
  mockViewerCreatorStatus("APPROVED");
  mswServer.use(
    http.get("/api/creator-looks/limits", () =>
      HttpResponse.json({ success: true, message: "Look limits.", data: { maxTaggedProducts: 7 } }),
    ),
  );
});

describe("EditPostForm", () => {
  it("preselects the look's category and sends a changed one", async () => {
    let requestedCategory: string | undefined;
    mswServer.use(
      http.patch("/api/creator-looks/look-1", async ({ request }) => {
        requestedCategory = ((await request.json()) as { category?: string }).category;
        return HttpResponse.json({
          success: true,
          message: "Updated.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/existing.jpg",
            layout: "PORTRAIT",
            caption: "A great fit",
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );
    const user = userEvent.setup();
    const { onClose } = renderForm(buildDetail());

    expect(screen.getByLabelText("Category")).toHaveValue("OUTFIT");
    await user.selectOptions(screen.getByLabelText("Category"), "Trend talk");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(requestedCategory).toBe("TREND_TALK");
  });

  describe("for a member who is not a muse", () => {
    beforeEach(() => mockViewerCreatorStatus("NONE"));

    it("lets a member add products to a look and explains review and earning", async () => {
      const user = userEvent.setup();
      renderForm(buildDetail());

      await user.click(screen.getByRole("button", { name: "1 product tagged" }));

      expect(screen.getByPlaceholderText("Search products to tag…")).toBeInTheDocument();
      expect(screen.getByText(/Earning from tags is for muses/)).toBeInTheDocument();
    });

    it("offers a picker even when the look has no tags yet", () => {
      renderForm(buildDetail({ taggedProducts: [] }));

      expect(screen.getByRole("button", { name: "Tag a product" })).toBeInTheDocument();
    });
  });

  it("leaves the muse-earning note out for an approved muse", () => {
    renderForm(buildDetail());

    expect(screen.queryByText(/Earning from tags is for muses/)).not.toBeInTheDocument();
  });

  it("shows the existing photo count and caption", () => {
    renderForm(buildDetail());

    expect(screen.getByText("1/6 photos")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Write your caption here….")).toHaveValue("A great fit");
  });

  it("labels the caption field for assistive technology", () => {
    renderForm(buildDetail());

    expect(screen.getByLabelText("Caption")).toBe(
      screen.getByPlaceholderText("Write your caption here…."),
    );
  });

  it("shows the existing tagged product with its size", () => {
    renderForm(buildDetail());

    expect(screen.getByRole("button", { name: "1 product tagged" })).toBeInTheDocument();
  });

  it("updates the size worn for an already-tagged product", async () => {
    const user = userEvent.setup();
    renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "1 product tagged" }));
    const sizeInput = screen.getByPlaceholderText("Size (e.g. M)");
    await user.clear(sizeInput);
    await user.type(sizeInput, "L");

    expect(sizeInput).toHaveValue("L");
  });

  it("removes an already-tagged product via its own remove control", async () => {
    const user = userEvent.setup();
    renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "1 product tagged" }));
    await user.click(screen.getByRole("button", { name: "Remove Denim Jacket tag" }));

    expect(screen.getByRole("button", { name: "Tag a product" })).toBeInTheDocument();
  });

  it("tags an additional product found through search, then untags it by searching again", async () => {
    mswServer.use(
      http.get("/api/products", () =>
        HttpResponse.json({
          success: true,
          message: "Products.",
          data: {
            products: [
              {
                id: "product-2",
                brand: "Studio Nine",
                name: "Wool Scarf",
                price: 1200,
                effectivePrice: 1200,
                discountPercent: null,
                type: "outerwear",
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
        }),
      ),
    );

    const user = userEvent.setup();
    renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "1 product tagged" }));
    await searchAndSelectProduct(user, "scarf", /Wool Scarf/);

    expect(screen.getByRole("button", { name: "2 products tagged" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search products to tag…")).toHaveValue("");

    await searchAndSelectProduct(user, "scarf", /Wool Scarf/);

    expect(screen.getByRole("button", { name: "1 product tagged" })).toBeInTheDocument();
  });

  it("removes an existing photo when its remove control is clicked", async () => {
    const user = userEvent.setup();
    renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "Remove photo" }));

    expect(screen.getByText("0/6 photos")).toBeInTheDocument();
  });

  it("clicking Add triggers the hidden file input", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(fileInput, "click");

    await user.click(screen.getByRole("button", { name: "Add a photo" }));

    expect(clickSpy).toHaveBeenCalledOnce();
  });

  it("stages a newly added photo behind a crop confirmation step", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    await user.upload(fileInput, buildImageFile());

    expect(screen.getByText("Crop surface")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use photo" })).toBeInTheDocument();
  });

  it("keeps Use photo disabled until the crop tool reports a cropped area, so an unconfirmed crop can't be confirmed with the uncropped original", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());

    const usePhotoButton = screen.getByRole("button", { name: "Use photo" });
    expect(usePhotoButton).toBeDisabled();

    await user.click(usePhotoButton);
    expect(screen.getByText("Crop surface")).toBeInTheDocument();
    expect(screen.getByText("1/6 photos")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Finish crop" }));
    expect(usePhotoButton).toBeEnabled();
  });

  it("converts a HEIC photo before staging it", async () => {
    isHeicImage.mockReturnValueOnce(true);
    toUploadableImage.mockResolvedValueOnce(buildImageFile("converted.jpg"));
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    await user.upload(fileInput, buildImageFile("photo.heic"));

    expect(toUploadableImage).toHaveBeenCalled();
    expect(await screen.findByText("Crop surface")).toBeInTheDocument();
  });

  it("shows an error and stages nothing when HEIC conversion fails", async () => {
    isHeicImage.mockReturnValueOnce(true);
    toUploadableImage.mockRejectedValueOnce(new HeicConversionError("Could not read that image."));
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    await user.upload(fileInput, buildImageFile("photo.heic"));

    await waitFor(() => expect(toUploadableImage).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector("p.text-destructive")).toBeInTheDocument());
    expect(screen.queryByText("Crop surface")).not.toBeInTheDocument();
    expect(screen.getByText("1/6 photos")).toBeInTheDocument();
  });

  it("adds the staged photo to the count once confirmed", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());

    await user.click(screen.getByRole("button", { name: "Finish crop" }));
    await user.click(screen.getByRole("button", { name: "Use photo" }));

    expect(screen.getByText("2/6 photos")).toBeInTheDocument();
    expect(screen.queryByText("Crop surface")).not.toBeInTheDocument();
  });

  it("removes a newly added photo before saving", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());
    await user.click(screen.getByRole("button", { name: "Finish crop" }));
    await user.click(screen.getByRole("button", { name: "Use photo" }));
    expect(screen.getByText("2/6 photos")).toBeInTheDocument();

    const removeButtons = screen.getAllByRole("button", { name: "Remove photo" });
    await user.click(removeButtons[removeButtons.length - 1]!);

    expect(screen.getByText("1/6 photos")).toBeInTheDocument();
  });

  it("lets the crop position, zoom, and area be adjusted before confirming", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());

    await user.click(screen.getByRole("button", { name: "Adjust crop" }));
    await user.click(screen.getByRole("button", { name: "Adjust zoom" }));
    await user.click(screen.getByRole("button", { name: "Finish crop" }));
    await user.click(screen.getByRole("button", { name: "Use photo" }));

    expect(screen.getByText("2/6 photos")).toBeInTheDocument();
  });

  it("crops the confirmed photo through getCroppedImageFile before uploading on save", async () => {
    getCroppedImageFile.mockResolvedValue(buildImageFile("cropped.jpg"));
    mswServer.use(
      http.post("/api/uploads/pipeline", () =>
        HttpResponse.json({
          success: true,
          message: "Uploaded.",
          data: {
            files: [
              {
                url: "https://cdn.outfiqe.test/cropped.jpg",
                key: "cropped",
                assetId: "11111111-1111-1111-1111-111111111111",
              },
            ],
          },
        }),
      ),
      http.patch("/api/creator-looks/look-1", async ({ request }) => {
        const body = (await request.json()) as { imageUrls: string[] };
        expect(body.imageUrls).toContain("https://cdn.outfiqe.test/cropped.jpg");
        return HttpResponse.json({
          success: true,
          message: "Drop updated.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/existing.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    const { container, onClose } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());
    await user.click(screen.getByRole("button", { name: "Finish crop" }));
    await user.click(screen.getByRole("button", { name: "Use photo" }));

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(getCroppedImageFile).toHaveBeenCalledOnce();
  });

  it("discards the staged photo when crop is cancelled", async () => {
    const user = userEvent.setup();
    const { container } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());

    const [stagingCancel] = screen.getAllByRole("button", { name: "Cancel" });
    await user.click(stagingCancel!);

    expect(screen.getByText("1/6 photos")).toBeInTheDocument();
    expect(screen.queryByText("Crop surface")).not.toBeInTheDocument();
  });

  it("blocks saving with zero photos and shows a validation message", async () => {
    const user = userEvent.setup();
    renderForm(buildDetail());
    await user.click(screen.getByRole("button", { name: "Remove photo" }));

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Add at least one photo.")).toBeInTheDocument();
  });

  it("saves through the real update and upload APIs, then closes", async () => {
    mswServer.use(
      http.post("/api/uploads/pipeline", () =>
        HttpResponse.json({
          success: true,
          message: "Uploaded.",
          data: {
            files: [
              {
                url: "https://cdn.outfiqe.test/new.jpg",
                key: "new",
                assetId: "22222222-2222-2222-2222-222222222222",
              },
            ],
          },
        }),
      ),
      http.patch("/api/creator-looks/look-1", async ({ request }) => {
        const body = (await request.json()) as { imageUrls: string[]; caption?: string };
        expect(body.imageUrls).toEqual([
          "https://cdn.outfiqe.test/existing.jpg",
          "https://cdn.outfiqe.test/new.jpg",
        ]);
        return HttpResponse.json({
          success: true,
          message: "Drop updated.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/existing.jpg",
            layout: "PORTRAIT",
            caption: body.caption ?? null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    const { container, onClose } = renderForm(buildDetail());
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(fileInput, buildImageFile());
    await user.click(screen.getByRole("button", { name: "Finish crop" }));
    await user.click(screen.getByRole("button", { name: "Use photo" }));

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("shows a saving state while the update request is in flight", async () => {
    mswServer.use(
      http.patch("/api/creator-looks/look-1", async () => {
        await delay(200);
        return HttpResponse.json({
          success: true,
          message: "Drop updated.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/existing.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("button", { name: "Loading" })).toBeInTheDocument();
  });

  it("shows an error banner when the update request fails", async () => {
    mswServer.use(
      http.patch("/api/creator-looks/look-1", () =>
        HttpResponse.json(
          { success: false, message: "This drop no longer exists." },
          { status: 404 },
        ),
      ),
    );

    const user = userEvent.setup();
    const { onClose } = renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("This drop no longer exists.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls onClose when Cancel is clicked without saving", async () => {
    const user = userEvent.setup();
    const { onClose } = renderForm(buildDetail());

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("opens the tag list and explains the model when a tag is still in review", () => {
    renderForm(
      buildDetail({
        taggedProducts: [buildTaggedProduct({ reviewStatus: "PENDING" })],
      }),
    );

    expect(
      screen.getByText(/stay hidden on the drop until the brand approves/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText("In review").length).toBeGreaterThan(0);
    expect(
      screen.getByText(/hidden on your drop until the brand approves it/i),
    ).toBeInTheDocument();
  });

  it("shows the brand's reason and note on a declined tag and lets the muse request again", async () => {
    let patchBody: unknown;
    mswServer.use(
      http.patch("/api/creator-looks/look-1", async ({ request }) => {
        patchBody = await request.json();
        return HttpResponse.json({
          success: true,
          message: "Drop updated.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/existing.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    const { onClose } = renderForm(
      buildDetail({
        taggedProducts: [
          buildTaggedProduct({
            reviewStatus: "REJECTED",
            rejectionReason: "MISREPRESENTS_PRODUCT",
            rejectionNote: "Wrong colourway for this piece.",
            canReRequest: true,
          }),
        ],
      }),
    );

    expect(screen.getByText(/misrepresents the product/i)).toBeInTheDocument();
    expect(screen.getByText(/Wrong colourway for this piece\./)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Request again" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect((patchBody as { taggedProducts: { productId: string }[] }).taggedProducts).toEqual([
      { productId: "product-1", sizeWorn: "M" },
    ]);
  });

  it("disables Request again while the re-request is in flight, so it can't be double-submitted", async () => {
    mswServer.use(
      http.patch("/api/creator-looks/look-1", async () => {
        await delay(50);
        return HttpResponse.json({
          success: true,
          message: "Drop updated.",
          data: {
            id: "look-1",
            imageUrl: "https://cdn.outfiqe.test/existing.jpg",
            layout: "PORTRAIT",
            caption: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            taggedProducts: [],
          },
        });
      }),
    );

    const user = userEvent.setup();
    const { onClose } = renderForm(
      buildDetail({
        taggedProducts: [
          buildTaggedProduct({
            reviewStatus: "REJECTED",
            rejectionReason: "MISREPRESENTS_PRODUCT",
            canReRequest: true,
          }),
        ],
      }),
    );

    const reRequestButton = screen.getByRole("button", { name: "Request again" });
    await user.click(reRequestButton);

    expect(reRequestButton).toBeDisabled();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("locks re-request on a declined tag that hit the cap", () => {
    renderForm(
      buildDetail({
        taggedProducts: [
          buildTaggedProduct({
            reviewStatus: "REJECTED",
            rejectionReason: "NOT_OUR_PRODUCT",
            canReRequest: false,
          }),
        ],
      }),
    );

    expect(screen.queryByRole("button", { name: "Request again" })).not.toBeInTheDocument();
    expect(screen.getByText(/used all your re-requests/i)).toBeInTheDocument();
  });
});
