import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCroppedImageFile } from "./crop-image";

const CROP = { x: 10, y: 20, width: 300, height: 400 };

const stubImageLoading = (outcome: "load" | "error") =>
  vi.stubGlobal(
    "Image",
    class extends EventTarget {
      set src(_url: string) {
        queueMicrotask(() => this.dispatchEvent(new Event(outcome)));
      }
    },
  );

const stubCanvas = ({ hasContext = true, blob }: { hasContext?: boolean; blob: Blob | null }) => {
  const drawImage = vi.fn();
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => (hasContext ? { drawImage } : null),
    toBlob: (receiveBlob: (file: Blob | null) => void) => receiveBlob(blob),
  };
  vi.stubGlobal("document", { createElement: () => canvas });
  return { canvas, drawImage };
};

const cropPhoto = () => getCroppedImageFile("blob:photo", CROP, "photo.jpg", "image/jpeg");

describe("getCroppedImageFile", () => {
  beforeEach(() => stubImageLoading("load"));

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws only the chosen area", async () => {
    const { canvas, drawImage } = stubCanvas({ blob: new Blob(["cropped"]) });

    const file = await cropPhoto();

    expect(file).toMatchObject({ name: "photo.jpg", type: "image/jpeg" });
    expect(canvas).toMatchObject({ width: 300, height: 400 });
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 10, 20, 300, 400, 0, 0, 300, 400);
  });

  it("fails when the photo can't be loaded", async () => {
    stubImageLoading("error");

    await expect(cropPhoto()).rejects.toBeInstanceOf(Event);
  });

  it("fails when the browser has no canvas", async () => {
    stubCanvas({ hasContext: false, blob: null });

    await expect(cropPhoto()).rejects.toThrow("Canvas is not supported in this browser");
  });

  it("fails when the browser returns no file", async () => {
    stubCanvas({ blob: null });

    await expect(cropPhoto()).rejects.toThrow("Failed to crop image");
  });
});
