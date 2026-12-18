import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { createTestImageBuffer } from "../testing/fixtures.js";
import { detectImageSignatureFormat, IMAGE_SIGNATURE_FORMAT } from "./image-signature.js";

const FTYP_HEADER_BYTES = 16;
const OVERSIZED_FTYP_BOX_BYTES = 8192;

type FtypBoxOptions = {
  majorBrand: string;
  compatibleBrands?: string[];
  declaredSize?: number;
};

const buildFtypBox = ({
  majorBrand,
  compatibleBrands = [],
  declaredSize,
}: FtypBoxOptions): Buffer => {
  const brandBytes = Buffer.from(compatibleBrands.join(""), "latin1");
  const header = Buffer.alloc(FTYP_HEADER_BYTES);
  header.writeUInt32BE(declaredSize ?? FTYP_HEADER_BYTES + brandBytes.length, 0);
  header.write("ftyp", 4, "latin1");
  header.write(majorBrand, 8, "latin1");
  return Buffer.concat([header, brandBytes]);
};

const createSharpImage = () =>
  sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 2, b: 3 } } });

describe("detectImageSignatureFormat", () => {
  it.each(["jpeg", "png", "webp"] as const)("recognises a real %s image", async (format) => {
    const imageBuffer = await createTestImageBuffer(8, 8, format);

    expect(detectImageSignatureFormat(imageBuffer)).toBe(format);
  });

  it("recognises a real GIF image", async () => {
    const gif = await createSharpImage().gif().toBuffer();

    expect(detectImageSignatureFormat(gif)).toBe(IMAGE_SIGNATURE_FORMAT.GIF);
  });

  it("recognises the older GIF87a header", () => {
    expect(detectImageSignatureFormat(Buffer.from("GIF87a", "latin1"))).toBe(
      IMAGE_SIGNATURE_FORMAT.GIF,
    );
  });

  it("recognises a real AVIF image", async () => {
    const avif = await createSharpImage().avif().toBuffer();

    expect(detectImageSignatureFormat(avif)).toBe(IMAGE_SIGNATURE_FORMAT.AVIF);
  });

  it("recognises a HEIC image by its major brand", () => {
    const heic = buildFtypBox({ majorBrand: "heic", compatibleBrands: ["mif1", "heic"] });

    expect(detectImageSignatureFormat(heic)).toBe(IMAGE_SIGNATURE_FORMAT.HEIF);
  });

  it("recognises an AVIF that names avif only in its compatible brands", () => {
    const avif = buildFtypBox({ majorBrand: "miaf", compatibleBrands: ["MA1B", "avif"] });

    expect(detectImageSignatureFormat(avif)).toBe(IMAGE_SIGNATURE_FORMAT.AVIF);
  });

  it("ignores brands that sit outside the declared box", () => {
    const trailingBrandOutsideBox = Buffer.concat([
      buildFtypBox({ majorBrand: "isom" }),
      Buffer.from("avif", "latin1"),
    ]);

    expect(detectImageSignatureFormat(trailingBrandOutsideBox)).toBeNull();
  });

  it("rejects an ISO media file with no image brand", () => {
    const video = buildFtypBox({ majorBrand: "isom", compatibleBrands: ["isom", "mp42"] });

    expect(detectImageSignatureFormat(video)).toBeNull();
  });

  it("rejects a box that declares more bytes than the file holds", () => {
    const truncated = buildFtypBox({ majorBrand: "heic", declaredSize: FTYP_HEADER_BYTES + 8 });

    expect(detectImageSignatureFormat(truncated)).toBeNull();
  });

  it("rejects a box smaller than its own header", () => {
    const undersized = buildFtypBox({ majorBrand: "heic", declaredSize: 8 });

    expect(detectImageSignatureFormat(undersized)).toBeNull();
  });

  it("rejects an implausibly large box", () => {
    const oversized = Buffer.concat([
      buildFtypBox({ majorBrand: "heic", declaredSize: OVERSIZED_FTYP_BOX_BYTES }),
      Buffer.alloc(OVERSIZED_FTYP_BOX_BYTES),
    ]);

    expect(detectImageSignatureFormat(oversized)).toBeNull();
  });

  it.each([
    ["an SVG", "<svg xmlns='http://www.w3.org/2000/svg'></svg>"],
    ["an XML-declared SVG", "<?xml version='1.0'?><svg></svg>"],
    ["text that places a brand where a box would be", "<!--ftypavif--><svg></svg>"],
    ["a little-endian TIFF", "II*\u0000\u0008\u0000\u0000\u0000"],
    ["a big-endian TIFF", "MM\u0000*\u0000\u0000\u0000\u0008"],
    ["a PDF", "%PDF-1.7"],
    ["a RIFF container that is not WebP", "RIFF$\u0000\u0000\u0000WAVE"],
    ["plain text", "this is not an image"],
    ["an empty file", ""],
  ])("rejects %s", (_description, contents) => {
    expect(detectImageSignatureFormat(Buffer.from(contents, "latin1"))).toBeNull();
  });

  it.each([
    ["JPEG", [0xff, 0xd8]],
    ["PNG", [0x89, 0x50, 0x4e, 0x47]],
    ["ISO media", [0x00, 0x00, 0x00, 0x18, 0x66, 0x74]],
  ])("rejects a truncated %s header", (_description, bytes) => {
    expect(detectImageSignatureFormat(Buffer.from(bytes))).toBeNull();
  });
});
