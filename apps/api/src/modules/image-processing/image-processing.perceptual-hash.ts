import sharp from "sharp";

const HASH_GRID_WIDTH = 9;
const HASH_GRID_HEIGHT = 8;
const SIGNED_BIGINT_BITS = 64;
const DARKEST_PIXEL = 0;

export const computePerceptualHash = async (imageBuffer: Buffer): Promise<bigint> => {
  const grayscalePixels = await sharp(imageBuffer)
    .rotate()
    .grayscale()
    .resize(HASH_GRID_WIDTH, HASH_GRID_HEIGHT, { fit: "fill" })
    .raw()
    .toBuffer();

  let unsignedHash = 0n;
  for (let row = 0; row < HASH_GRID_HEIGHT; row += 1) {
    for (let column = 0; column < HASH_GRID_WIDTH - 1; column += 1) {
      const rowOffset = row * HASH_GRID_WIDTH;
      const leftPixel = grayscalePixels[rowOffset + column] ?? DARKEST_PIXEL;
      const rightPixel = grayscalePixels[rowOffset + column + 1] ?? DARKEST_PIXEL;
      const isBrighterThanRightNeighbour = leftPixel > rightPixel;
      unsignedHash = (unsignedHash << 1n) | (isBrighterThanRightNeighbour ? 1n : 0n);
    }
  }
  return BigInt.asIntN(SIGNED_BIGINT_BITS, unsignedHash);
};
