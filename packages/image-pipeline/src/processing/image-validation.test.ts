import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { createCorruptImageBuffer, createTestImageBuffer } from "../testing/fixtures.js";
import { MAX_DECODED_PIXELS, MAX_INPUT_FILE_SIZE_BYTES } from "./image-processing.constants.js";
import {
  CorruptImageError,
  ImageDimensionsExceededError,
  ImageTooLargeError,
  UnsupportedImageFormatError,
} from "./image-validation.errors.js";
import { validateImageBuffer } from "./image-validation.js";

const PNG_SIGNATURE_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe("validateImageBuffer", () => {
  it("returns metadata for a valid image", async () => {
    const buffer = await createTestImageBuffer(640, 480, "jpeg");

    const metadata = await validateImageBuffer(buffer);

    expect(metadata).toEqual({
      width: 640,
      height: 480,
      format: "jpeg",
      bytes: buffer.byteLength,
    });
  });

  it("rejects a non-image buffer as an unsupported format", async () => {
    await expect(validateImageBuffer(createCorruptImageBuffer())).rejects.toBeInstanceOf(
      UnsupportedImageFormatError,
    );
  });

  it("rejects a buffer with a valid signature but a corrupt body", async () => {
    const corruptPng = Buffer.concat([
      Buffer.from(PNG_SIGNATURE_BYTES),
      createCorruptImageBuffer(),
    ]);

    await expect(validateImageBuffer(corruptPng)).rejects.toBeInstanceOf(CorruptImageError);
  });

  it.each(["gif", "avif"] as const)("accepts a %s image", async (format) => {
    const buffer = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .toFormat(format)
      .toBuffer();

    await expect(validateImageBuffer(buffer)).resolves.toMatchObject({ width: 8, height: 8 });
  });

  it("rejects a buffer larger than the max file size", async () => {
    const oversized = Buffer.alloc(MAX_INPUT_FILE_SIZE_BYTES + 1);
    await expect(validateImageBuffer(oversized)).rejects.toBeInstanceOf(ImageTooLargeError);
  });

  it("rejects an image whose decoded pixel count exceeds the cap (decompression bomb guard)", async () => {
    const edgeLengthJustPastPixelCap = Math.ceil(Math.sqrt(MAX_DECODED_PIXELS)) + 1;
    const overCapImage = await createTestImageBuffer(
      edgeLengthJustPastPixelCap,
      edgeLengthJustPastPixelCap,
      "png",
    );
    await expect(validateImageBuffer(overCapImage)).rejects.toBeInstanceOf(
      ImageDimensionsExceededError,
    );
  }, 15000);

  it("accepts a single-pixel image without throwing", async () => {
    const buffer = await createTestImageBuffer(1, 1, "png");
    await expect(validateImageBuffer(buffer)).resolves.toMatchObject({ width: 1, height: 1 });
  });
});
