import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { computePerceptualHash } from "./image-processing.perceptual-hash.js";

const IMAGE_SIZE = 256;
const MAX_NEAR_DUPLICATE_DISTANCE = 6;
const MIN_DIFFERENT_IMAGE_DISTANCE = 16;
const SIGNED_BIGINT_MIN = -(2n ** 63n);
const SIGNED_BIGINT_MAX = 2n ** 63n - 1n;

const hammingDistance = (firstHash: bigint, secondHash: bigint): number => {
  let differingBits = BigInt.asUintN(64, firstHash ^ secondHash);
  let distance = 0;
  while (differingBits > 0n) {
    distance += Number(differingBits & 1n);
    differingBits >>= 1n;
  }
  return distance;
};

const buildGradientImage = (isReversed: boolean): Buffer => {
  const pixels = Buffer.alloc(IMAGE_SIZE * IMAGE_SIZE * 3);
  for (let row = 0; row < IMAGE_SIZE; row += 1) {
    for (let column = 0; column < IMAGE_SIZE; column += 1) {
      const wave = Math.abs(Math.sin((column / IMAGE_SIZE) * Math.PI * 5 + row / 40));
      const brightness = Math.round((isReversed ? 1 - wave : wave) * 255);
      const offset = (row * IMAGE_SIZE + column) * 3;
      pixels[offset] = brightness;
      pixels[offset + 1] = brightness;
      pixels[offset + 2] = brightness;
    }
  }
  return pixels;
};

const toJpeg = (pixels: Buffer, jpegQuality: number, outputSize = IMAGE_SIZE) =>
  sharp(pixels, { raw: { width: IMAGE_SIZE, height: IMAGE_SIZE, channels: 3 } })
    .resize(outputSize, outputSize)
    .jpeg({ quality: jpegQuality })
    .toBuffer();

describe("computePerceptualHash", () => {
  it("returns the same hash for an identical image", async () => {
    const original = await toJpeg(buildGradientImage(false), 90);

    expect(await computePerceptualHash(original)).toBe(await computePerceptualHash(original));
  });

  it("keeps a re-encoded and resized copy within the near-duplicate distance", async () => {
    const pixels = buildGradientImage(false);
    const original = await toJpeg(pixels, 95);
    const recompressedSmaller = await toJpeg(pixels, 40, IMAGE_SIZE / 2);

    const distance = hammingDistance(
      await computePerceptualHash(original),
      await computePerceptualHash(recompressedSmaller),
    );

    expect(distance).toBeLessThanOrEqual(MAX_NEAR_DUPLICATE_DISTANCE);
  });

  it("puts a different image far from the original", async () => {
    const original = await toJpeg(buildGradientImage(false), 90);
    const inverted = await toJpeg(buildGradientImage(true), 90);

    const distance = hammingDistance(
      await computePerceptualHash(original),
      await computePerceptualHash(inverted),
    );

    expect(distance).toBeGreaterThanOrEqual(MIN_DIFFERENT_IMAGE_DISTANCE);
  });

  it("returns a value that fits a signed 64-bit Postgres bigint", async () => {
    const hash = await computePerceptualHash(await toJpeg(buildGradientImage(false), 90));

    expect(hash).toBeGreaterThanOrEqual(SIGNED_BIGINT_MIN);
    expect(hash).toBeLessThanOrEqual(SIGNED_BIGINT_MAX);
  });
});
