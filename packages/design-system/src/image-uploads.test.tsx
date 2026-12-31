import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarUploader } from "./avatar-uploader";
import { BannerUploader } from "./banner-uploader";
import { getCroppedImageFile } from "./crop-image";
import { ImageUploader } from "./image-uploader";

type CropperStubProps = {
  onCropComplete: (area: unknown, areaPixels: unknown) => void;
  onMediaLoaded: (size: { width: number; height: number }) => void;
};

const CROPPED_AREA = { x: 0, y: 0, width: 100, height: 100 };

vi.mock("react-easy-crop", () => ({
  default: ({ onCropComplete, onMediaLoaded }: CropperStubProps) => (
    <>
      <button type="button" onClick={() => onCropComplete(CROPPED_AREA, CROPPED_AREA)}>
        Finish cropping
      </button>
      <button type="button" onClick={() => onMediaLoaded({ width: 100, height: 50 })}>
        Load photo
      </button>
    </>
  ),
}));

vi.mock("./crop-image", () => ({ getCroppedImageFile: vi.fn() }));

const photo = new File(["photo"], "photo.jpg", { type: "image/jpeg" });
const croppedPhoto = new File(["cropped"], "photo.jpg", { type: "image/jpeg" });

const choosePhotos = (container: HTMLElement, photos: File[]) => {
  const input = container.querySelector("input[type=file]");
  if (!input) throw new Error("The file input is missing");
  const files = Object.assign([...photos], { item: (index: number) => photos[index] ?? null });
  fireEvent.change(input, { target: { files } });
};

const usePhoto = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Finish cropping" }));
  fireEvent.click(screen.getByRole("button", { name: "Use photo" }));
};

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(getCroppedImageFile).mockResolvedValue(croppedPhoto);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("AvatarUploader", () => {
  it("uploads the cropped photo", async () => {
    const changeAvatar = vi.fn();
    const upload = vi.fn(async () => ["/avatar.jpg"]);
    const { container } = render(
      <AvatarUploader value={null} onChange={changeAvatar} onUpload={upload} fallback="S" />,
    );
    expect(screen.getByText("S")).toBeInTheDocument();

    choosePhotos(container, [photo]);
    await usePhoto();

    await waitFor(() => expect(changeAvatar).toHaveBeenCalledWith("/avatar.jpg"));
    expect(upload).toHaveBeenCalledWith([croppedPhoto]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:photo");
  });

  it("passes on the asset id from the image pipeline", async () => {
    const changeAvatar = vi.fn();
    const changeAssetId = vi.fn();
    const { container } = render(
      <AvatarUploader
        value={null}
        onChange={changeAvatar}
        onUpload={vi.fn()}
        onUploadWithAsset={async () => [{ url: "/avatar.jpg", imageAssetId: "asset-1" }]}
        onAssetIdChange={changeAssetId}
        fallback="S"
      />,
    );

    choosePhotos(container, [photo]);
    await usePhoto();

    await waitFor(() => expect(changeAssetId).toHaveBeenCalledWith("asset-1"));
    expect(changeAvatar).toHaveBeenCalledWith("/avatar.jpg");
  });

  it("removes the photo", () => {
    const changeAvatar = vi.fn();
    const changeAssetId = vi.fn();
    render(
      <AvatarUploader
        value="/avatar.jpg"
        onChange={changeAvatar}
        onUpload={vi.fn()}
        onAssetIdChange={changeAssetId}
        fallback="S"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    expect(changeAvatar).toHaveBeenCalledWith(null);
    expect(changeAssetId).toHaveBeenCalledWith(null);
  });

  it("explains why an upload failed", async () => {
    const { container } = render(
      <AvatarUploader
        value={null}
        onChange={vi.fn()}
        onUpload={() => Promise.reject(new Error("too big"))}
        describeUploadError={() => "That photo is too big."}
        fallback="S"
      />,
    );

    choosePhotos(container, [photo]);
    await usePhoto();

    expect(await screen.findByText("That photo is too big.")).toBeInTheDocument();
  });

  it("closes the crop window without uploading", async () => {
    const upload = vi.fn();
    const { container } = render(
      <AvatarUploader value={null} onChange={vi.fn()} onUpload={upload} fallback="S" />,
    );

    choosePhotos(container, [photo]);
    fireEvent.click(await screen.findByRole("button", { name: "Load photo" }));
    fireEvent.change(screen.getByRole("slider", { name: "Zoom" }), { target: { value: "2" } });
    expect(screen.getByRole("slider", { name: "Zoom" })).toHaveValue("2");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Use photo" })).not.toBeInTheDocument(),
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it("keeps the crop window open when the photo can't be cropped", async () => {
    vi.mocked(getCroppedImageFile).mockRejectedValue(new Error("no canvas"));
    const { container } = render(
      <AvatarUploader value={null} onChange={vi.fn()} onUpload={vi.fn()} fallback="S" />,
    );

    choosePhotos(container, [photo]);
    await usePhoto();

    expect(await screen.findByText("Couldn't process that image. Try again.")).toBeInTheDocument();
  });
});

describe("BannerUploader", () => {
  it("converts the photo before cropping and uploads it", async () => {
    const changeBanner = vi.fn();
    const convertedPhoto = new File(["converted"], "photo.webp", { type: "image/webp" });
    const convert = vi.fn(async () => convertedPhoto);
    const { container } = render(
      <BannerUploader
        value={null}
        onChange={changeBanner}
        onUpload={async () => ["/banner.jpg"]}
        transformFile={convert}
      />,
    );
    expect(screen.getByText("Add a banner")).toBeInTheDocument();

    choosePhotos(container, [photo]);
    await usePhoto();

    await waitFor(() => expect(changeBanner).toHaveBeenCalledWith("/banner.jpg"));
    expect(convert).toHaveBeenCalledWith(photo);
    expect(URL.createObjectURL).toHaveBeenCalledWith(convertedPhoto);
  });

  it("says so when the photo can't be converted", async () => {
    const { container } = render(
      <BannerUploader
        value={null}
        onChange={vi.fn()}
        onUpload={vi.fn()}
        transformFile={() => Promise.reject(new Error("bad file"))}
      />,
    );

    choosePhotos(container, [photo]);

    expect(await screen.findByText("Upload failed. Try again.")).toBeInTheDocument();
  });

  it("removes the banner", () => {
    const changeBanner = vi.fn();
    render(<BannerUploader value="/banner.jpg" onChange={changeBanner} onUpload={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Remove banner" }));

    expect(changeBanner).toHaveBeenCalledWith(null);
  });
});

describe("ImageUploader", () => {
  it("adds photos up to the limit", async () => {
    const changePhotos = vi.fn();
    const upload = vi.fn(async (files: File[]) => files.map(({ name }) => `/${name}`));
    const { container } = render(
      <ImageUploader
        value={["/first.jpg"]}
        onChange={changePhotos}
        onUpload={upload}
        maxFiles={2}
      />,
    );
    expect(screen.getByText("1/2 photos")).toBeInTheDocument();

    choosePhotos(container, [photo, croppedPhoto]);

    await waitFor(() => expect(changePhotos).toHaveBeenCalledWith(["/first.jpg", "/photo.jpg"]));
    expect(upload).toHaveBeenCalledWith([photo]);
  });

  it("keeps the asset ids in step with the photos", async () => {
    const changeAssetIds = vi.fn();
    const { container } = render(
      <ImageUploader
        value={["/first.jpg"]}
        assetIds={["asset-1"]}
        onChange={vi.fn()}
        onAssetIdsChange={changeAssetIds}
        onUpload={vi.fn()}
        onUploadWithAsset={async () => [{ url: "/photo.jpg", imageAssetId: "asset-2" }]}
        transformFile={async (file) => file}
      />,
    );

    choosePhotos(container, [photo]);
    await waitFor(() => expect(changeAssetIds).toHaveBeenCalledWith(["asset-1", "asset-2"]));

    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    expect(changeAssetIds).toHaveBeenLastCalledWith([]);
  });

  it("hides the add button once the limit is reached", () => {
    render(
      <ImageUploader value={["/first.jpg"]} onChange={vi.fn()} onUpload={vi.fn()} maxFiles={1} />,
    );

    expect(screen.queryByRole("button", { name: "Add photos" })).not.toBeInTheDocument();
  });

  it("shows an error when the upload fails", async () => {
    const { container } = render(
      <ImageUploader
        value={[]}
        onChange={vi.fn()}
        onUpload={() => Promise.reject(new Error("offline"))}
      />,
    );

    choosePhotos(container, [photo]);

    expect(await screen.findByText("Upload failed. Try again.")).toBeInTheDocument();
  });
});
