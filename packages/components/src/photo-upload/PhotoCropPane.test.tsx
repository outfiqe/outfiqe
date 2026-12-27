import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PendingPhotoThumbnailRail } from "./PendingPhotoThumbnailRail";
import { PhotoCropPane } from "./PhotoCropPane";
import { PRODUCT_CROP_BOX_STYLE, PRODUCT_PHOTO_ASPECT } from "./photoUpload.constants";
import { usePendingPhotos } from "./usePendingPhotos";

vi.mock("@outfiqe/design-system", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  CropSurface: ({ overlay }: { overlay: React.ReactNode }) => <div>{overlay}</div>,
}));

const MAX_PHOTOS = 2;

const PhotoPicker = ({ initialUrls }: { initialUrls?: string[] }) => {
  const pending = usePendingPhotos(MAX_PHOTOS, initialUrls);
  return (
    <>
      <PhotoCropPane
        pending={pending}
        maxPhotos={MAX_PHOTOS}
        aspect={PRODUCT_PHOTO_ASPECT}
        cropAreaStyle={PRODUCT_CROP_BOX_STYLE}
      />
      <PendingPhotoThumbnailRail
        photos={pending.photos}
        activePhotoId={pending.activePhoto?.id}
        onSelect={pending.setActiveId}
        onRemove={pending.removePhoto}
      />
    </>
  );
};

const chooseFile = (container: HTMLElement, name: string) =>
  fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
    target: {
      files: Object.assign([new File(["x"], name, { type: "image/jpeg" })], {
        item: () => new File(["x"], name, { type: "image/jpeg" }),
      }),
    },
  });

beforeEach(() => {
  let createdCount = 0;
  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL: vi.fn(() => `blob:${(createdCount += 1)}`),
    revokeObjectURL: vi.fn(),
  });
});

describe("PhotoCropPane", () => {
  it("adds photos up to the limit and counts them", async () => {
    const { container } = render(<PhotoPicker />);
    expect(screen.getByText("0/2 photos")).toBeInTheDocument();

    chooseFile(container, "one.jpg");
    expect(await screen.findByText("1/2 photos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add another photo" })).toBeInTheDocument();

    chooseFile(container, "two.jpg");
    expect(await screen.findByText("2/2 photos")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add another photo" })).not.toBeInTheDocument();
  });

  it("lets every thumbnail be selected and removed without hovering", async () => {
    render(<PhotoPicker initialUrls={["https://cdn/a.jpg", "https://cdn/b.jpg"]} />);

    const [firstThumbnail, secondThumbnail] = screen.getAllByRole("button", {
      name: "Select photo",
    });
    expect(firstThumbnail).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(secondThumbnail as HTMLElement);
    expect(secondThumbnail).toHaveAttribute("aria-pressed", "true");

    const removeButtons = screen.getAllByRole("button", { name: "Remove photo" });
    removeButtons.forEach((button) => expect(button).not.toHaveClass("opacity-0"));
    await userEvent.click(removeButtons.at(-1) as HTMLElement);

    await waitFor(() => expect(screen.getByText("1/2 photos")).toBeInTheDocument());
  });
});
