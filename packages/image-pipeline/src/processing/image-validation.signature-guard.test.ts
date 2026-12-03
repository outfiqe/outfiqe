import { describe, expect, it, vi } from "vitest";

import { UnsupportedImageFormatError } from "./image-validation.errors.js";
import { validateImageBuffer } from "./image-validation.js";

const { decodeWithSharp } = vi.hoisted(() => ({ decodeWithSharp: vi.fn() }));

vi.mock("sharp", () => ({ default: decodeWithSharp }));

describe("validateImageBuffer signature guard", () => {
  it.each([
    ["an SVG", "<svg xmlns='http://www.w3.org/2000/svg'></svg>"],
    ["a TIFF", "II*\u0000\u0008\u0000\u0000\u0000"],
    ["a PDF", "%PDF-1.7"],
    ["unknown bytes", "this is not a real image file"],
    ["an empty file", ""],
  ])("rejects %s without handing it to the decoder", async (_description, contents) => {
    await expect(validateImageBuffer(Buffer.from(contents, "latin1"))).rejects.toBeInstanceOf(
      UnsupportedImageFormatError,
    );
    expect(decodeWithSharp).not.toHaveBeenCalled();
  });
});
